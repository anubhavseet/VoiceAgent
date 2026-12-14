const requestMicBtn = document.getElementById("requestMicBtn");
const micPermStatus = document.getElementById("micPermStatus");
const languageSelect = document.getElementById("languageSelect");
const speechEngineSelect = document.getElementById("speechEngineSelect");
const whisperConfigBox = document.getElementById("whisperConfigBox");
const whisperProviderSelect = document.getElementById("whisperProviderSelect");
const whisperApiKeyField = document.getElementById("whisperApiKeyField");
const whisperApiKeyInput = document.getElementById("whisperApiKeyInput");
const whisperEndpointField = document.getElementById("whisperEndpointField");
const whisperEndpointInput = document.getElementById("whisperEndpointInput");
const autoListenCheck = document.getElementById("autoListenCheck");
const continuousCheck = document.getElementById("continuousCheck");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const saveStatus = document.getElementById("saveStatus");
const addCommandForm = document.getElementById("addCommandForm");
const cmdPhrase = document.getElementById("cmdPhrase");
const cmdAction = document.getElementById("cmdAction");
const cmdValue = document.getElementById("cmdValue");
const customCommandList = document.getElementById("customCommandList");

let customCommands = [];

async function refreshMicPermission() {
  if (!navigator.permissions?.query) {
    micPermStatus.textContent = "Click button to test";
    return;
  }
  try {
    const status = await navigator.permissions.query({ name: "microphone" });
    updateMicStatusUI(status.state);
    status.onchange = () => updateMicStatusUI(status.state);
  } catch {
    micPermStatus.textContent = "Click button to enable";
  }
}

function updateMicStatusUI(state) {
  micPermStatus.classList.remove("granted", "denied");
  if (state === "granted") {
    micPermStatus.textContent = "Microphone access granted";
    micPermStatus.classList.add("granted");
  } else if (state === "denied") {
    micPermStatus.textContent = "Blocked — allow mic in browser site settings";
    micPermStatus.classList.add("denied");
  } else {
    micPermStatus.textContent = "Not yet granted";
  }
}

requestMicBtn.addEventListener("click", async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    updateMicStatusUI("granted");
  } catch (err) {
    updateMicStatusUI("denied");
    micPermStatus.textContent = `Mic error: ${err.message}`;
  }
});

function renderCustomCommands() {
  customCommandList.innerHTML = "";
  if (customCommands.length === 0) {
    const empty = document.createElement("li");
    empty.className = "desc";
    empty.textContent = "No custom commands yet. Add one above.";
    customCommandList.appendChild(empty);
    return;
  }

  customCommands.forEach((cmd, index) => {
    const li = document.createElement("li");
    li.className = "command-item";

    const meta = document.createElement("div");
    meta.className = "command-meta";

    const phraseSpan = document.createElement("span");
    phraseSpan.className = "command-phrase";
    phraseSpan.textContent = `"${cmd.phrase}"`;

    const tagSpan = document.createElement("span");
    tagSpan.className = "command-tag";
    tagSpan.textContent = cmd.action;

    const valSpan = document.createElement("span");
    valSpan.className = "command-value";
    valSpan.textContent = cmd.value;

    meta.append(phraseSpan, tagSpan, valSpan);

    const delBtn = document.createElement("button");
    delBtn.className = "btn-delete";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", async () => {
      customCommands.splice(index, 1);
      await chrome.storage.sync.set({ customCommands });
      renderCustomCommands();
    });

    li.append(meta, delBtn);
    customCommandList.appendChild(li);
  });
}

function updateWhisperVisibility() {
  const showWhisper = speechEngineSelect.value !== "webspeech";
  whisperConfigBox.classList.toggle("hidden", !showWhisper);
  const isLocal = whisperProviderSelect.value === "local";
  whisperApiKeyField.classList.toggle("hidden", isLocal);
  whisperEndpointField.classList.toggle("hidden", !isLocal);
}

speechEngineSelect.addEventListener("change", updateWhisperVisibility);
whisperProviderSelect.addEventListener("change", updateWhisperVisibility);

saveSettingsBtn.addEventListener("click", async () => {
  await chrome.storage.sync.set({
    language: languageSelect.value,
    speechEngine: speechEngineSelect.value,
    whisperProvider: whisperProviderSelect.value,
    whisperApiKey: whisperApiKeyInput.value.trim(),
    whisperEndpoint: whisperEndpointInput.value.trim() || "http://localhost:8080/inference",
    autoListen: autoListenCheck.checked,
    continuousMode: continuousCheck.checked
  });
  saveStatus.textContent = "Saved!";
  setTimeout(() => {
    saveStatus.textContent = "";
  }, 2000);
});

addCommandForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const phrase = cmdPhrase.value.trim();
  const value = cmdValue.value.trim();
  if (!phrase || !value) return;

  customCommands.push({
    phrase,
    action: cmdAction.value,
    value
  });
  await chrome.storage.sync.set({ customCommands });
  cmdPhrase.value = "";
  cmdValue.value = "";
  renderCustomCommands();
});

(async function init() {
  const stored = await chrome.storage.sync.get([
    "language",
    "speechEngine",
    "whisperProvider",
    "whisperApiKey",
    "whisperEndpoint",
    "autoListen",
    "continuousMode",
    "customCommands"
  ]);
  languageSelect.value = stored.language || "en-US";
  speechEngineSelect.value = stored.speechEngine || "auto";
  whisperProviderSelect.value = stored.whisperProvider || "groq";
  whisperApiKeyInput.value = stored.whisperApiKey || "";
  whisperEndpointInput.value = stored.whisperEndpoint || "http://localhost:8080/inference";
  autoListenCheck.checked = stored.autoListen !== false;
  continuousCheck.checked = stored.continuousMode !== false;
  customCommands = Array.isArray(stored.customCommands) ? stored.customCommands : [];
  updateWhisperVisibility();
  renderCustomCommands();
  await refreshMicPermission();
})();
