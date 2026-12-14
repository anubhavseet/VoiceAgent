const DEFAULT_SETTINGS = {
  language: "en-US",
  autoListen: true,
  continuousMode: true,
  speechEngine: "auto",
  whisperProvider: "groq",
  whisperApiKey: "",
  whisperEndpoint: "http://localhost:8080/inference",
  customCommands: [
    { phrase: "open github", action: "open_url", value: "https://github.com" },
    { phrase: "open gmail", action: "open_url", value: "https://mail.google.com" },
    { phrase: "open youtube", action: "open_url", value: "https://www.youtube.com" }
  ]
};

const LISTENER_URL = chrome.runtime.getURL("listener/listener.html");

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  const toSet = {};
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (existing[key] === undefined) {
      toSet[key] = value;
    }
  }
  if (Object.keys(toSet).length > 0) {
    await chrome.storage.sync.set(toSet);
  }
  await setListenerBadge(false);
});

async function setListenerBadge(active) {
  await chrome.action.setBadgeText({ text: active ? "ON" : "" });
  if (active) {
    await chrome.action.setBadgeBackgroundColor({ color: "#ef4444" });
  }
}

async function findListenerTab() {
  const tabs = await chrome.tabs.query({ url: LISTENER_URL });
  return tabs[0] || null;
}

async function startListener() {
  const existing = await findListenerTab();
  if (existing) {
    await setListenerBadge(true);
    return { ok: true, listening: true, message: "Background listener is already active" };
  }

  const previousTab = await getActiveTab();
  const created = await chrome.tabs.create({
    url: LISTENER_URL,
    pinned: true,
    active: true
  });

  // Return focus to the user's active tab once the listener tab initializes.
  if (previousTab?.id && previousTab.id !== created.id) {
    setTimeout(() => {
      chrome.tabs.update(previousTab.id, { active: true }).catch(() => {});
    }, 250);
  }

  await setListenerBadge(true);
  return { ok: true, listening: true, message: "Listening in the background" };
}

async function stopListener() {
  const existing = await findListenerTab();
  if (existing?.id) {
    await chrome.tabs.remove(existing.id).catch(() => {});
  }
  await chrome.storage.local.set({
    listenerState: {
      ...(await chrome.storage.local.get("listenerState")).listenerState,
      listening: false
    }
  });
  await setListenerBadge(false);
  return { ok: true, listening: false, message: "Stopped background listening" };
}

chrome.tabs.onRemoved.addListener(async () => {
  const remaining = await findListenerTab();
  if (!remaining) {
    await chrome.storage.local.set({
      listenerState: {
        ...(await chrome.storage.local.get("listenerState")).listenerState,
        listening: false
      }
    });
    await setListenerBadge(false);
  }
});

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

async function switchTab(direction) {
  const allTabs = await chrome.tabs.query({ currentWindow: true });
  const tabs = allTabs.filter((t) => t.url !== LISTENER_URL);
  if (tabs.length <= 1) return "Only one tab open";
  const activeIndex = tabs.findIndex((t) => t.active);
  const baseIndex = activeIndex === -1 ? 0 : activeIndex;
  const nextIndex = (baseIndex + direction + tabs.length) % tabs.length;
  await chrome.tabs.update(tabs[nextIndex].id, { active: true });
  return direction > 0 ? "Switched to next tab" : "Switched to previous tab";
}

async function sendToActiveTab(payload) {
  const tab = await getActiveTab();
  if (!tab || !tab.id) {
    return { ok: false, message: "No active tab found" };
  }
  if (tab.url && (tab.url.startsWith("chrome://") || tab.url.startsWith("edge://") || tab.url.startsWith("chrome-extension://"))) {
    return { ok: false, message: "Cannot run page actions on browser internal pages" };
  }

  try {
    return await chrome.tabs.sendMessage(tab.id, payload);
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content.js"]
      });
      return await chrome.tabs.sendMessage(tab.id, payload);
    } catch (err) {
      return { ok: false, message: `Page action failed: ${err.message}` };
    }
  }
}

async function executeBrowserCommand(command) {
  const tab = await getActiveTab();

  switch (command.type) {
    case "new_tab":
      await chrome.tabs.create({});
      return { ok: true, message: "Opened new tab" };

    case "close_tab":
      if (!tab?.id) return { ok: false, message: "No active tab" };
      if (tab.url === LISTENER_URL) {
        return { ok: false, message: "Use Stop Listening to close the background listener" };
      }
      await chrome.tabs.remove(tab.id);
      return { ok: true, message: "Closed current tab" };

    case "next_tab":
      return { ok: true, message: await switchTab(1) };

    case "prev_tab":
      return { ok: true, message: await switchTab(-1) };

    case "duplicate_tab":
      if (!tab?.id) return { ok: false, message: "No active tab" };
      await chrome.tabs.duplicate(tab.id);
      return { ok: true, message: "Duplicated tab" };

    case "pin_tab":
      if (!tab?.id) return { ok: false, message: "No active tab" };
      await chrome.tabs.update(tab.id, { pinned: !tab.pinned });
      return { ok: true, message: tab.pinned ? "Unpinned tab" : "Pinned tab" };

    case "mute_tab": {
      if (!tab?.id) return { ok: false, message: "No active tab" };
      const muted = Boolean(tab.mutedInfo?.muted);
      await chrome.tabs.update(tab.id, { muted: !muted });
      return { ok: true, message: muted ? "Unmuted tab" : "Muted tab" };
    }

    case "reload_tab":
      if (!tab?.id) return { ok: false, message: "No active tab" };
      await chrome.tabs.reload(tab.id);
      return { ok: true, message: "Reloaded tab" };

    case "go_back":
      if (!tab?.id) return { ok: false, message: "No active tab" };
      await chrome.tabs.goBack(tab.id);
      return { ok: true, message: "Navigated back" };

    case "go_forward":
      if (!tab?.id) return { ok: false, message: "No active tab" };
      await chrome.tabs.goForward(tab.id);
      return { ok: true, message: "Navigated forward" };

    case "open_url": {
      let url = (command.url || "").trim();
      if (!url) return { ok: false, message: "No URL provided" };
      if (!/^https?:\/\//i.test(url)) {
        url = url.includes(".") ? `https://${url}` : `https://www.google.com/search?q=${encodeURIComponent(url)}`;
      }
      await chrome.tabs.create({ url });
      return { ok: true, message: `Opened ${url}` };
    }

    case "search_web": {
      const query = (command.query || "").trim();
      if (!query) return { ok: false, message: "Empty search query" };
      const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
      await chrome.tabs.create({ url });
      return { ok: true, message: `Searched for "${query}"` };
    }

    case "page_action":
      return await sendToActiveTab(command.payload);

    default:
      return { ok: false, message: `Unknown command: ${command.type}` };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.target !== "background") return false;

  if (message.action === "start_listener") {
    startListener().then(sendResponse).catch((err) => sendResponse({ ok: false, message: err.message }));
    return true;
  }

  if (message.action === "stop_listener") {
    stopListener().then(sendResponse).catch((err) => sendResponse({ ok: false, message: err.message }));
    return true;
  }

  if (message.action === "get_listener_status") {
    findListenerTab()
      .then((tab) => sendResponse({ ok: true, listening: Boolean(tab) }))
      .catch((err) => sendResponse({ ok: false, listening: false, message: err.message }));
    return true;
  }

  if (message.action === "allocate_task_tab") {
    allocateTaskTab()
      .then((tabId) => sendResponse({ ok: true, tabId }))
      .catch((err) => sendResponse({ ok: false, message: err.message }));
    return true;
  }

  if (message.action === "agent_snapshot") {
    getTabSnapshot(message.tabId)
      .then((snapshot) => sendResponse(snapshot))
      .catch(() => sendResponse(null));
    return true;
  }

  if (message.action === "agent_execute") {
    executeAgentInstruction(message.instruction)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, message: err.message }));
    return true;
  }

  if (message.command) {
    executeBrowserCommand(message.command)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, message: err.message }));
    return true;
  }

  return false;
});

async function sendToTabId(tabId, payload) {
  if (!tabId) return await sendToActiveTab(payload);
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) return { ok: false, message: `Tab ${tabId} no longer exists` };
  if (tab.url && (tab.url.startsWith("chrome://") || tab.url.startsWith("brave://") || tab.url.startsWith("edge://") || tab.url.startsWith("chrome-extension://"))) {
    return { ok: false, message: "Cannot inspect internal browser pages" };
  }

  try {
    return await chrome.tabs.sendMessage(tabId, payload);
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
    return await chrome.tabs.sendMessage(tabId, payload);
  }
}

async function allocateTaskTab() {
  const tab = await chrome.tabs.create({ active: false, url: "about:blank" });
  try {
    const groups = await chrome.tabGroups.query({ title: "VoiceAgent" });
    if (groups.length > 0) {
      await chrome.tabs.group({ tabIds: tab.id, groupId: groups[0].id });
    } else {
      const groupId = await chrome.tabs.group({ tabIds: tab.id });
      await chrome.tabGroups.update(groupId, { title: "VoiceAgent", color: "indigo" });
    }
  } catch {
    // Fallback gracefully if tabGroups is unavailable in a window context.
  }
  return tab.id;
}

async function getTabSnapshot(tabId) {
  const targetTab = tabId ? await chrome.tabs.get(tabId).catch(() => null) : await getActiveTab();
  if (!targetTab?.id) return null;
  const res = await sendToTabId(targetTab.id, { action: "get_dom_snapshot" });
  if (!res || res.ok === false) return null;
  return { tabId: targetTab.id, ...res };
}

async function executeAgentInstruction(instruction) {
  if (!instruction) return { ok: false, message: "Missing instruction" };
  const targetTab = instruction.tabId
    ? await chrome.tabs.get(instruction.tabId).catch(() => null)
    : await getActiveTab();

  if (!targetTab?.id) return { ok: false, message: "No target tab found" };
  const tabId = targetTab.id;
  const params = instruction.params || {};

  switch (instruction.action) {
    case "navigate": {
      if (params.direction === "back") {
        await chrome.tabs.goBack(tabId);
        return { ok: true, message: "Navigated back" };
      }
      if (params.direction === "forward") {
        await chrome.tabs.goForward(tabId);
        return { ok: true, message: "Navigated forward" };
      }
      if (params.direction === "reload") {
        await chrome.tabs.reload(tabId);
        return { ok: true, message: "Reloaded tab" };
      }
      await chrome.tabs.update(tabId, { url: params.url });
      return { ok: true, message: `Navigated to ${params.url}` };
    }

    case "highlight_element":
      return sendToTabId(tabId, {
        action: "highlight_element",
        elementId: params.elementId,
        label: params.label,
        risk: params.risk
      });

    case "click":
      return sendToTabId(tabId, { action: "click_element_by_id", elementId: params.elementId });

    case "type":
      return sendToTabId(tabId, {
        action: "type_into_element_id",
        elementId: params.elementId,
        text: params.text,
        submitAfter: Boolean(params.submitAfter)
      });

    case "fill_form":
      return sendToTabId(tabId, { action: "fill_form_fields", fields: params.fields || [] });

    case "scroll":
      return sendToTabId(tabId, { action: `scroll_${params.direction || "down"}` });

    case "extract_data":
      return sendToTabId(tabId, { action: "extract_data", maxChars: params.maxChars });

    case "extract_links":
      return sendToTabId(tabId, { action: "extract_links", externalOnly: Boolean(params.externalOnly) });

    default:
      return { ok: false, message: `Unsupported agent action: ${instruction.action}` };
  }
}
