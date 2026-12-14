// Shared voice command parser for VoiceCommand extension.

function normalizeTranscript(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[.,!?]+$/g, "")
    .replace(/\s+/g, " ");
}

function parseVoiceCommand(rawText, customCommands = [], mode = "command") {
  const trimmed = rawText.trim();
  const normalized = normalizeTranscript(trimmed);

  if (!normalized) {
    return null;
  }

  // Mode-switching & stop commands work in both modes.
  if (normalized === "stop listening" || normalized === "stop mic") {
    return { type: "meta_stop" };
  }
  if (normalized === "dictation mode" || normalized === "start dictation") {
    return { type: "meta_mode", mode: "dictation" };
  }
  if (normalized === "command mode" || normalized === "stop dictation") {
    return { type: "meta_mode", mode: "command" };
  }

  if (mode === "dictation") {
    return {
      type: "page_action",
      payload: { action: "dictate_text", text: trimmed }
    };
  }

  // 1. Check user-defined custom commands first.
  for (const cmd of customCommands) {
    const phrase = normalizeTranscript(cmd.phrase || "");
    if (!phrase) continue;
    if (normalized === phrase) {
      if (cmd.action === "open_url") {
        return { type: "open_url", url: cmd.value };
      }
      if (cmd.action === "search_web") {
        return { type: "search_web", query: cmd.value };
      }
      if (cmd.action === "dictate_text") {
        return { type: "page_action", payload: { action: "dictate_text", text: cmd.value } };
      }
    }
  }

  // 2. Built-in tab & browser navigation commands.
  const exactMap = {
    "new tab": { type: "new_tab" },
    "open tab": { type: "new_tab" },
    "open new tab": { type: "new_tab" },
    "close tab": { type: "close_tab" },
    "close this tab": { type: "close_tab" },
    "next tab": { type: "next_tab" },
    "switch tab": { type: "next_tab" },
    "previous tab": { type: "prev_tab" },
    "prev tab": { type: "prev_tab" },
    "duplicate tab": { type: "duplicate_tab" },
    "pin tab": { type: "pin_tab" },
    "unpin tab": { type: "pin_tab" },
    "mute tab": { type: "mute_tab" },
    "unmute tab": { type: "mute_tab" },
    "reload": { type: "reload_tab" },
    "reload page": { type: "reload_tab" },
    "refresh": { type: "reload_tab" },
    "refresh page": { type: "reload_tab" },
    "go back": { type: "go_back" },
    "back": { type: "go_back" },
    "go forward": { type: "go_forward" },
    "forward": { type: "go_forward" },
    "scroll down": { type: "page_action", payload: { action: "scroll_down" } },
    "scroll up": { type: "page_action", payload: { action: "scroll_up" } },
    "scroll to top": { type: "page_action", payload: { action: "scroll_top" } },
    "top of page": { type: "page_action", payload: { action: "scroll_top" } },
    "scroll to bottom": { type: "page_action", payload: { action: "scroll_bottom" } },
    "bottom of page": { type: "page_action", payload: { action: "scroll_bottom" } },
    "clear input": { type: "page_action", payload: { action: "clear_input" } },
    "clear field": { type: "page_action", payload: { action: "clear_input" } },
    "press enter": { type: "page_action", payload: { action: "press_enter" } },
    "submit": { type: "page_action", payload: { action: "press_enter" } }
  };

  if (exactMap[normalized]) {
    return exactMap[normalized];
  }

  // 3. Parameterized prefix commands.
  const prefixes = [
    { prefix: "type ", build: (arg) => ({ type: "page_action", payload: { action: "dictate_text", text: arg } }) },
    { prefix: "dictate ", build: (arg) => ({ type: "page_action", payload: { action: "dictate_text", text: arg } }) },
    { prefix: "click ", build: (arg) => ({ type: "page_action", payload: { action: "click_text", query: arg } }) },
    { prefix: "search for ", build: (arg) => ({ type: "search_web", query: arg }) },
    { prefix: "search ", build: (arg) => ({ type: "search_web", query: arg }) },
    { prefix: "google ", build: (arg) => ({ type: "search_web", query: arg }) },
    { prefix: "go to ", build: (arg) => ({ type: "open_url", url: arg }) },
    { prefix: "open ", build: (arg) => ({ type: "open_url", url: arg }) }
  ];

  for (const { prefix, build } of prefixes) {
    if (normalized.startsWith(prefix)) {
      const arg = trimmed.slice(prefix.length).trim();
      if (arg) {
        return build(arg);
      }
    }
  }

  return { type: "unrecognized", text: trimmed };
}

if (typeof globalThis !== "undefined") {
  globalThis.parseVoiceCommand = parseVoiceCommand;
}
