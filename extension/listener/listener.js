const statusText = document.getElementById("statusText");
const transcriptBox = document.getElementById("transcriptBox");
const feedbackBox = document.getElementById("feedbackBox");
const stopBtn = document.getElementById("stopBtn");
const optionsBtn = document.getElementById("optionsBtn");

let recognition = null;
let manualStop = false;
let currentMode = "command";
let settings = {
  language: "en-US",
  speechEngine: "auto",
  whisperProvider: "groq",
  whisperApiKey: "",
  whisperEndpoint: "http://localhost:8080/inference",
  customCommands: []
};

// Whisper / Web Audio VAD state
let micStream = null;
let audioContext = null;
let processorNode = null;
let isTranscribing = false;

async function syncState(patch) {
  await chrome.storage.local.set({
    listenerState: {
      ...(await chrome.storage.local.get("listenerState")).listenerState,
      ...patch
    }
  });
}

function setStatus(text) {
  statusText.textContent = text;
}

function setFeedback(text, isError = false) {
  feedbackBox.textContent = text || "";
  feedbackBox.style.color = isError ? "#fca5a5" : "#a5b4fc";
}

async function isBraveBrowser() {
  try {
    return Boolean(navigator.brave && (await navigator.brave.isBrave()));
  } catch {
    return false;
  }
}

function isWhisperConfigured() {
  if (settings.whisperProvider === "local") {
    return Boolean((settings.whisperEndpoint || "").trim());
  }
  return Boolean((settings.whisperApiKey || "").trim());
}

async function resolveEngine() {
  if (settings.speechEngine === "whisper") return "whisper";
  if (settings.speechEngine === "webspeech") return "webspeech";
  return (await isBraveBrowser()) ? "whisper" : "webspeech";
}

async function handleTranscript(text) {
  const parsed = parseVoiceCommand(text, settings.customCommands, currentMode);
  if (!parsed) return;

  if (parsed.type === "meta_stop") {
    await stopAndClose("Stopped by voice command");
    return;
  }

  if (parsed.type === "meta_mode") {
    currentMode = parsed.mode;
    const msg =
      currentMode === "dictation"
        ? "Dictation mode: spoken text types into the active page input"
        : "Command mode: ready for browser & custom commands";
    setFeedback(msg);
    await syncState({ mode: currentMode, lastFeedback: msg, lastError: false });
    return;
  }

  if (parsed.type === "unrecognized") {
    const auth = await chrome.storage.local.get(["agentBackendUrl", "agentToken"]);
    if (auth.agentToken) {
      const base = (auth.agentBackendUrl || "http://localhost:4000").replace(/\/$/, "");
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.agentToken}`
      };

      // Voice Interrupt fast path
      if (/^stop all$/i.test(parsed.text)) {
        await fetch(`${base}/tasks/cancel-all`, { method: "POST", headers });
        const msg = "Voice interrupt: stopped all tasks";
        setFeedback(msg);
        await syncState({ lastFeedback: msg, lastError: false });
        return;
      }
      const cancelMatch = parsed.text.match(/^cancel task\s+(\d+)$/i);
      if (cancelMatch) {
        await fetch(`${base}/tasks/${cancelMatch[1]}/cancel`, { method: "POST", headers });
        const msg = `Voice interrupt: cancelled task #${cancelMatch[1]}`;
        setFeedback(msg);
        await syncState({ lastFeedback: msg, lastError: false });
        return;
      }

      const res = await fetch(`${base}/tasks`, {
        method: "POST",
        headers,
        body: JSON.stringify({ prompt: parsed.text })
      });
      if (res.ok) {
        const task = await res.json();
        const msg = `Queued AI task #${task.taskNumber}: "${parsed.text}"`;
        setFeedback(msg);
        await syncState({ lastFeedback: msg, lastError: false });
        return;
      }
    }

    const msg = `Unrecognized command: "${parsed.text}"`;
    setFeedback(msg, true);
    await syncState({ lastFeedback: msg, lastError: true });
    return;
  }

  const response = await chrome.runtime.sendMessage({
    target: "background",
    command: parsed
  });

  const msg = response?.message || (response?.ok ? "Done" : "Command failed");
  const isError = !response?.ok;
  setFeedback(msg, isError);
  await syncState({ lastFeedback: msg, lastError: isError });
}

const WHISPER_HALLUCINATIONS = new Set([
  "thank you",
  "thank you.",
  "thanks for watching",
  "thanks for watching.",
  "you",
  "bye",
  "bye.",
  "..."
]);

function downsampleTo16k(samples, inputRate) {
  if (inputRate === 16000) return samples;
  const ratio = inputRate / 16000;
  const newLength = Math.round(samples.length / ratio);
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += samples[j];
    result[i] = end > start ? sum / (end - start) : 0;
  }
  return result;
}

function encodeWavBlob(floatSamples, inputRate) {
  const samples = downsampleTo16k(floatSamples, inputRate);
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

async function transcribeWithWhisper(audioBlob) {
  const provider = settings.whisperProvider || "groq";
  const langCode = (settings.language || "en-US").split("-")[0];
  const formData = new FormData();
  formData.append("file", audioBlob, "command.wav");

  let endpoint = "";
  const headers = {};
  const promptHint =
    "Browser voice commands, URLs, form filling, GitHub, LinkedIn, Gmail, scroll down, open new tab, stop all.";

  if (provider === "groq") {
    endpoint = "https://api.groq.com/openai/v1/audio/transcriptions";
    headers["Authorization"] = `Bearer ${settings.whisperApiKey.trim()}`;
    formData.append("model", "whisper-large-v3-turbo");
    formData.append("language", langCode);
    formData.append("temperature", "0");
    formData.append("prompt", promptHint);
  } else if (provider === "openai") {
    endpoint = "https://api.openai.com/openai/v1/audio/transcriptions";
    headers["Authorization"] = `Bearer ${settings.whisperApiKey.trim()}`;
    formData.append("model", "whisper-1");
    formData.append("language", langCode);
    formData.append("temperature", "0");
    formData.append("prompt", promptHint);
  } else {
    endpoint = (settings.whisperEndpoint || "http://localhost:8080/inference").trim();
    formData.append("response_format", "json");
    formData.append("language", langCode);
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: formData
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Whisper ${res.status}: ${errText.slice(0, 140)}`);
  }

  const data = await res.json();
  const text = (data.text || "").trim();
  if (WHISPER_HALLUCINATIONS.has(text.toLowerCase())) {
    return "";
  }
  return text;
}

async function startWhisperListener() {
  if (!isWhisperConfigured()) {
    const msg =
      "Brave blocks Google's Web Speech API. Click Settings to add a free Groq API key, OpenAI key, or local Whisper server.";
    setStatus("Speech engine setup required for Brave.");
    setFeedback(msg, true);
    await syncState({ listening: false, lastFeedback: msg, lastError: true });
    return;
  }

  try {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1
      }
    });
  } catch (err) {
    const msg = `Microphone access denied: ${err.message}`;
    setFeedback(msg, true);
    await syncState({ listening: false, lastFeedback: msg, lastError: true });
    return;
  }

  audioContext = new AudioContext();
  const sampleRate = audioContext.sampleRate;
  const source = audioContext.createMediaStreamSource(micStream);
  processorNode = audioContext.createScriptProcessor(4096, 1, 1);

  const SPEECH_THRESHOLD = 0.018;
  const SILENCE_MS = 1450;
  const MAX_RECORD_MS = 15000;
  const MIN_ACTIVE_FRAMES = 2;
  const PRE_ROLL_CHUNKS = Math.max(2, Math.ceil((0.5 * sampleRate) / 4096));

  let preRoll = [];
  let activeChunks = [];
  let isRecording = false;
  let recordingStart = 0;
  let lastSpeechAt = 0;
  let activeFrames = 0;

  setStatus(`Listening with Whisper (${settings.whisperProvider}) across tabs. Speak naturally...`);
  setFeedback("Ready — pre-roll buffer active");
  await syncState({ listening: true, mode: currentMode, lastError: false, lastFeedback: "Listening with Whisper" });

  async function flushSegment(chunksToSend) {
    const totalLength = chunksToSend.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of chunksToSend) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const wavBlob = encodeWavBlob(merged, sampleRate);
    isTranscribing = true;
    setFeedback("Transcribing...");
    try {
      const text = await transcribeWithWhisper(wavBlob);
      if (text) {
        transcriptBox.textContent = text;
        await syncState({ lastTranscript: text });
        await handleTranscript(text);
      } else {
        setFeedback("No speech recognized");
      }
    } catch (err) {
      setFeedback(err.message, true);
      await syncState({ lastFeedback: err.message, lastError: true });
    } finally {
      isTranscribing = false;
    }
  }

  processorNode.onaudioprocess = (event) => {
    if (manualStop) return;
    const input = event.inputBuffer.getChannelData(0);
    const copy = new Float32Array(input);

    let sum = 0;
    for (let i = 0; i < copy.length; i++) sum += copy[i] * copy[i];
    const rms = Math.sqrt(sum / copy.length);
    const now = Date.now();

    if (!isRecording) {
      preRoll.push(copy);
      if (preRoll.length > PRE_ROLL_CHUNKS) preRoll.shift();

      if (rms > SPEECH_THRESHOLD && !isTranscribing) {
        isRecording = true;
        recordingStart = now;
        lastSpeechAt = now;
        activeFrames = 1;
        activeChunks = [...preRoll];
        preRoll = [];
        setFeedback("Hearing speech...");
      }
      return;
    }

    activeChunks.push(copy);
    if (rms > SPEECH_THRESHOLD) {
      lastSpeechAt = now;
      activeFrames += 1;
    }

    if (now - lastSpeechAt > SILENCE_MS || now - recordingStart > MAX_RECORD_MS) {
      const captured = activeChunks;
      const hadEnoughSpeech = activeFrames >= MIN_ACTIVE_FRAMES;
      isRecording = false;
      activeChunks = [];
      activeFrames = 0;

      if (hadEnoughSpeech && !isTranscribing) {
        void flushSegment(captured);
      }
    }
  };

  source.connect(processorNode);
  processorNode.connect(audioContext.destination);
}

function startWebSpeechListener() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    setStatus("Web Speech API is not supported in this browser.");
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = settings.language || "en-US";
  recognition.interimResults = true;
  recognition.continuous = true;
  recognition.maxAlternatives = 1;

  recognition.onstart = async () => {
    setStatus("Listening in the background across tabs. Keep this pinned tab open.");
    await syncState({ listening: true, mode: currentMode, lastError: false });
  };

  recognition.onresult = async (event) => {
    const interimParts = [];
    const finalParts = [];

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = (result[0]?.transcript || "").trim();
      if (!text) continue;
      if (result.isFinal) {
        finalParts.push(text);
      } else {
        interimParts.push(text);
      }
    }

    const interim = interimParts.join(" ").trim();
    if (interim) {
      transcriptBox.textContent = interim;
      await syncState({ lastTranscript: interim });
    }

    const cleaned = finalParts.join(" ").replace(/\s+/g, " ").trim();
    if (cleaned) {
      transcriptBox.textContent = cleaned;
      await syncState({ lastTranscript: cleaned });
      await handleTranscript(cleaned);
    }
  };

  recognition.onerror = async (event) => {
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      const msg = "Microphone or speech service blocked. Enable mic access in Settings.";
      setFeedback(msg, true);
      await syncState({ listening: false, lastFeedback: msg, lastError: true });
      manualStop = true;
    } else if (event.error === "network") {
      // Auto-fallback to Whisper when Web Speech is blocked (e.g. Brave / Chromium).
      manualStop = true;
      if (isWhisperConfigured()) {
        setFeedback("Web Speech blocked; switching to Whisper engine...");
        manualStop = false;
        await startWhisperListener();
        return;
      }
      const msg =
        "Speech network error (Brave/Chromium blocks Google Web Speech). Click Settings to enable Whisper (Groq, OpenAI, or Local).";
      setFeedback(msg, true);
      await syncState({ listening: false, lastFeedback: msg, lastError: true });
    } else if (event.error === "audio-capture") {
      const msg = "No microphone detected. Check your OS input device.";
      setFeedback(msg, true);
      await syncState({ listening: false, lastFeedback: msg, lastError: true });
      manualStop = true;
    } else if (event.error !== "no-speech" && event.error !== "aborted") {
      const msg = `Speech error: ${event.error}`;
      setFeedback(msg, true);
      await syncState({ lastFeedback: msg, lastError: true });
    }
  };

  recognition.onend = () => {
    if (!manualStop) {
      try {
        recognition.start();
        return;
      } catch {
        // Fall through if browser blocks immediate restart.
      }
    }
    syncState({ listening: false });
  };

  try {
    recognition.start();
  } catch (err) {
    setFeedback(`Unable to start listening: ${err.message}`, true);
  }
}

function cleanupAudioResources() {
  if (processorNode) {
    try {
      processorNode.disconnect();
    } catch {
      // Ignore.
    }
    processorNode.onaudioprocess = null;
    processorNode = null;
  }
  if (micStream) {
    micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
  }
  if (audioContext) {
    audioContext.close().catch(() => {});
    audioContext = null;
  }
}

async function stopAndClose(reason = "Stopped listening") {
  manualStop = true;
  if (recognition) {
    try {
      recognition.stop();
    } catch {
      // Ignore if already stopped.
    }
  }
  cleanupAudioResources();
  await syncState({ listening: false, lastFeedback: reason, lastError: false });
  chrome.runtime.sendMessage({ target: "background", action: "stop_listener" });
}

stopBtn.addEventListener("click", () => stopAndClose("Stopped listening"));
optionsBtn.addEventListener("click", () => chrome.runtime.openOptionsPage());

chrome.runtime.onMessage.addListener((message) => {
  if (message?.target === "listener" && message.action === "set_mode") {
    currentMode = message.mode;
    const msg =
      currentMode === "dictation"
        ? "Dictation mode: spoken text types into the active page input"
        : "Command mode: ready for browser & custom commands";
    setFeedback(msg);
    syncState({ mode: currentMode, lastFeedback: msg, lastError: false });
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync") return;
  if (changes.language) {
    settings.language = changes.language.newValue || "en-US";
    if (recognition) recognition.lang = settings.language;
  }
  if (changes.customCommands) {
    settings.customCommands = changes.customCommands.newValue || [];
  }
  if (changes.speechEngine) settings.speechEngine = changes.speechEngine.newValue;
  if (changes.whisperProvider) settings.whisperProvider = changes.whisperProvider.newValue;
  if (changes.whisperApiKey) settings.whisperApiKey = changes.whisperApiKey.newValue;
  if (changes.whisperEndpoint) settings.whisperEndpoint = changes.whisperEndpoint.newValue;
});

(async function init() {
  const stored = await chrome.storage.sync.get([
    "language",
    "speechEngine",
    "whisperProvider",
    "whisperApiKey",
    "whisperEndpoint",
    "customCommands"
  ]);
  settings = { ...settings, ...stored };
  const local = await chrome.storage.local.get("listenerState");
  if (local.listenerState?.mode) {
    currentMode = local.listenerState.mode;
  }

  const engine = await resolveEngine();
  if (engine === "whisper") {
    await startWhisperListener();
  } else {
    startWebSpeechListener();
  }
})();
