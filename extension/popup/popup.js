const micBtn = document.getElementById("micBtn");
const micStatus = document.getElementById("micStatus");
const statusDot = document.getElementById("statusDot");
const transcriptText = document.getElementById("transcriptText");
const actionFeedback = document.getElementById("actionFeedback");
const micBanner = document.getElementById("micBanner");
const grantMicBtn = document.getElementById("grantMicBtn");
const openOptionsBtn = document.getElementById("openOptionsBtn");
const modeCommandBtn = document.getElementById("modeCommandBtn");
const modeDictationBtn = document.getElementById("modeDictationBtn");

let isListening = false;
let currentMode = "command";

function setFeedback(text, isError = false) {
  actionFeedback.textContent = text || "";
  actionFeedback.classList.toggle("error", isError);
}

function updateModeUI(mode) {
  currentMode = mode;
  modeCommandBtn.classList.toggle("active", mode === "command");
  modeDictationBtn.classList.toggle("active", mode === "dictation");
}

function updateListeningUI(active) {
  isListening = active;
  micBtn.classList.toggle("listening", active);
  micBtn.setAttribute("aria-pressed", String(active));
  statusDot.classList.toggle("listening", active);
  micStatus.textContent = active
    ? "Listening in background (you can close this popup)"
    : "Click the mic to start background listening";
}

function applyListenerState(state = {}) {
  if (typeof state.listening === "boolean") {
    updateListeningUI(state.listening);
  }
  if (state.mode) {
    updateModeUI(state.mode);
  }
  if (state.lastTranscript) {
    transcriptText.classList.remove("muted");
    transcriptText.textContent = state.lastTranscript;
  }
  if (state.lastFeedback !== undefined) {
    setFeedback(state.lastFeedback, Boolean(state.lastError));
  }
}

function openMicSetup() {
  chrome.tabs.create({ url: chrome.runtime.getURL("options/options.html?setup=mic") });
}

async function checkMicPermission() {
  if (!navigator.permissions?.query) return "prompt";
  try {
    const status = await navigator.permissions.query({ name: "microphone" });
    return status.state;
  } catch {
    return "prompt";
  }
}

async function startBackgroundListening() {
  const res = await chrome.runtime.sendMessage({ target: "background", action: "start_listener" });
  if (res?.ok) {
    updateListeningUI(true);
    setFeedback(res.message || "Listening in the background");
  } else {
    setFeedback(res?.message || "Failed to start background listener", true);
  }
}

async function stopBackgroundListening() {
  const res = await chrome.runtime.sendMessage({ target: "background", action: "stop_listener" });
  if (res?.ok) {
    updateListeningUI(false);
    setFeedback(res.message || "Stopped listening");
  }
}

async function setMode(mode) {
  updateModeUI(mode);
  const local = await chrome.storage.local.get("listenerState");
  await chrome.storage.local.set({
    listenerState: { ...local.listenerState, mode }
  });
  chrome.runtime.sendMessage({ target: "listener", action: "set_mode", mode }).catch(() => {});
  setFeedback(
    mode === "dictation"
      ? "Dictation mode: spoken text types into the active page input"
      : "Command mode: ready for browser & custom commands"
  );
}

micBtn.addEventListener("click", () => {
  if (isListening) {
    stopBackgroundListening();
  } else {
    startBackgroundListening();
  }
});

modeCommandBtn.addEventListener("click", () => setMode("command"));
modeDictationBtn.addEventListener("click", () => setMode("dictation"));
grantMicBtn.addEventListener("click", openMicSetup);
openOptionsBtn.addEventListener("click", () => chrome.runtime.openOptionsPage());

const openSidePanelBtn = document.getElementById("openSidePanelBtn");
if (openSidePanelBtn) {
  openSidePanelBtn.addEventListener("click", async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.windowId && chrome.sidePanel?.open) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
      window.close();
    }
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.listenerState?.newValue) {
    applyListenerState(changes.listenerState.newValue);
  }
});

(async function init() {
  const [syncSettings, localData, statusRes, micState] = await Promise.all([
    chrome.storage.sync.get(["autoListen"]),
    chrome.storage.local.get("listenerState"),
    chrome.runtime.sendMessage({ target: "background", action: "get_listener_status" }),
    checkMicPermission()
  ]);

  if (localData.listenerState) {
    applyListenerState(localData.listenerState);
  }

  const actuallyListening = Boolean(statusRes?.listening);
  updateListeningUI(actuallyListening);

  if (micState === "denied") {
    micBanner.classList.remove("hidden");
  } else if (!actuallyListening && syncSettings.autoListen !== false && micState === "granted") {
    await startBackgroundListening();
  }
})();
