(() => {
  if (window.__voiceCommandLoaded) return;
  window.__voiceCommandLoaded = true;

  let lastFocusedEditable = null;

  function isEditableElement(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    if (tag === "TEXTAREA") return !el.disabled && !el.readOnly;
    if (tag === "INPUT") {
      const blockedTypes = new Set([
        "button", "submit", "reset", "checkbox", "radio", "file", "image", "hidden", "range", "color"
      ]);
      const type = (el.type || "text").toLowerCase();
      return !blockedTypes.has(type) && !el.disabled && !el.readOnly;
    }
    return false;
  }

  document.addEventListener("focusin", (event) => {
    if (isEditableElement(event.target)) {
      lastFocusedEditable = event.target;
    }
  }, true);

  function getTargetEditable() {
    if (isEditableElement(document.activeElement)) {
      return document.activeElement;
    }
    if (lastFocusedEditable && document.contains(lastFocusedEditable) && isEditableElement(lastFocusedEditable)) {
      return lastFocusedEditable;
    }
    return null;
  }

  function insertTextIntoEditable(el, text) {
    el.focus();
    if (el.isContentEditable) {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0 && el.contains(selection.anchorNode)) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const textNode = document.createTextNode(text);
        range.insertNode(textNode);
        range.setStartAfter(textNode);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      } else {
        el.textContent = (el.textContent ? `${el.textContent} ` : "") + text;
      }
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      return;
    }

    const start = typeof el.selectionStart === "number" ? el.selectionStart : el.value.length;
    const end = typeof el.selectionEnd === "number" ? el.selectionEnd : el.value.length;
    const prefix = el.value.slice(0, start);
    const suffix = el.value.slice(end);
    const needsSpace = prefix.length > 0 && !/\s$/.test(prefix) && !/^\s/.test(text);
    const inserted = (needsSpace ? " " : "") + text;
    const nextValue = prefix + inserted + suffix;

    // Use native value setter so React/Vue controlled inputs pick up the change.
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (nativeSetter) {
      nativeSetter.call(el, nextValue);
    } else {
      el.value = nextValue;
    }

    const cursor = start + inserted.length;
    el.setSelectionRange(cursor, cursor);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function clearEditable(el) {
    el.focus();
    if (el.isContentEditable) {
      el.textContent = "";
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
      return;
    }
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (nativeSetter) {
      nativeSetter.call(el, "");
    } else {
      el.value = "";
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function clickElementByText(query) {
    const target = query.trim().toLowerCase();
    if (!target) return { ok: false, message: "Specify what to click" };

    const candidates = Array.from(
      document.querySelectorAll("a, button, [role='button'], input[type='submit'], input[type='button']")
    );
    const match = candidates.find((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      const label = (el.innerText || el.value || el.getAttribute("aria-label") || "").trim().toLowerCase();
      return label === target || label.includes(target);
    });

    if (!match) {
      return { ok: false, message: `No clickable element matching "${query}"` };
    }
    match.click();
    return { ok: true, message: `Clicked "${query}"` };
  }

  function showToast(text) {
    let toast = document.getElementById("__voice-command-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "__voice-command-toast";
      Object.assign(toast.style, {
        position: "fixed",
        bottom: "20px",
        right: "20px",
        zIndex: "2147483647",
        background: "rgba(247, 244, 238, 0.96)",
        color: "#181615",
        padding: "9px 15px",
        borderRadius: "999px",
        fontSize: "12px",
        fontWeight: "600",
        fontFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
        boxShadow: "0 10px 28px rgba(24, 22, 21, 0.14)",
        border: "1px solid #E2DCD2",
        backdropFilter: "blur(8px)",
        pointerEvents: "none",
        transition: "opacity 0.2s ease"
      });
      document.documentElement.appendChild(toast);
    }
    toast.textContent = text;
    toast.style.opacity = "1";
    clearTimeout(toast.__hideTimer);
    toast.__hideTimer = setTimeout(() => {
      toast.style.opacity = "0";
    }, 2200);
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const action = message?.action;
    if (!action) return false;

    const scrollStep = Math.round(window.innerHeight * 0.75);

    switch (action) {
      case "scroll_down":
        window.scrollBy({ top: scrollStep, behavior: "smooth" });
        showToast("Scrolled down");
        sendResponse({ ok: true, message: "Scrolled down" });
        return false;

      case "scroll_up":
        window.scrollBy({ top: -scrollStep, behavior: "smooth" });
        showToast("Scrolled up");
        sendResponse({ ok: true, message: "Scrolled up" });
        return false;

      case "scroll_top":
        window.scrollTo({ top: 0, behavior: "smooth" });
        showToast("Scrolled to top");
        sendResponse({ ok: true, message: "Scrolled to top" });
        return false;

      case "scroll_bottom":
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
        showToast("Scrolled to bottom");
        sendResponse({ ok: true, message: "Scrolled to bottom" });
        return false;

      case "dictate_text": {
        const el = getTargetEditable();
        if (!el) {
          sendResponse({ ok: false, message: "No active text field on this page. Click an input first." });
          return false;
        }
        insertTextIntoEditable(el, message.text || "");
        showToast(`Typed: ${message.text}`);
        sendResponse({ ok: true, message: `Typed "${message.text}"` });
        return false;
      }

      case "clear_input": {
        const el = getTargetEditable();
        if (!el) {
          sendResponse({ ok: false, message: "No active text field to clear" });
          return false;
        }
        clearEditable(el);
        showToast("Cleared input");
        sendResponse({ ok: true, message: "Cleared input" });
        return false;
      }

      case "press_enter": {
        const el = getTargetEditable() || document.activeElement;
        if (!el) {
          sendResponse({ ok: false, message: "No focused element" });
          return false;
        }
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
        el.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
        if (el.form) {
          el.form.requestSubmit ? el.form.requestSubmit() : el.form.submit();
        }
        showToast("Pressed Enter");
        sendResponse({ ok: true, message: "Pressed Enter" });
        return false;
      }

      case "click_text": {
        const result = clickElementByText(message.query || "");
        if (result.ok) showToast(result.message);
        sendResponse(result);
        return false;
      }

      case "get_dom_snapshot": {
        sendResponse(collectDomSnapshot());
        return false;
      }

      case "highlight_element": {
        const ok = highlightElement(message.elementId, message.label || "", message.risk || "low");
        sendResponse({ ok, message: ok ? "Highlighted element" : "Element not found" });
        return false;
      }

      case "click_element_by_id": {
        const el = indexedElements.get(Number(message.elementId));
        if (!el || !document.contains(el)) {
          sendResponse({ ok: false, message: `Element #${message.elementId} not found` });
          return false;
        }
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        el.click();
        showToast(`Clicked #${message.elementId}`);
        sendResponse({ ok: true, message: `Clicked element #${message.elementId}` });
        return false;
      }

      case "type_into_element_id": {
        const el = indexedElements.get(Number(message.elementId));
        if (!el || !document.contains(el)) {
          sendResponse({ ok: false, message: `Input #${message.elementId} not found` });
          return false;
        }
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        insertTextIntoEditable(el, message.text || "");
        if (message.submitAfter && el.form) {
          el.form.requestSubmit ? el.form.requestSubmit() : el.form.submit();
        }
        showToast(`Typed into #${message.elementId}`);
        sendResponse({ ok: true, message: `Typed into #${message.elementId}` });
        return false;
      }

      case "fill_form_fields": {
        const fields = Array.isArray(message.fields) ? message.fields : [];
        let filled = 0;
        for (const f of fields) {
          const el = indexedElements.get(Number(f.elementId));
          if (el && document.contains(el) && isEditableElement(el)) {
            insertTextIntoEditable(el, f.value || "");
            filled += 1;
          }
        }
        showToast(`Filled ${filled} form field(s)`);
        sendResponse({ ok: filled > 0, message: `Filled ${filled} form field(s)` });
        return false;
      }

      case "extract_data": {
        const maxChars = Number(message.maxChars) || 6000;
        const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim().slice(0, maxChars);
        sendResponse({
          ok: true,
          message: `Extracted ${text.length} chars from ${document.title}`,
          data: { url: location.href, title: document.title, text }
        });
        return false;
      }

      case "extract_links": {
        const externalOnly = Boolean(message.externalOnly);
        const host = location.hostname;
        const links = Array.from(document.querySelectorAll("a[href]"))
          .map((a) => ({
            href: a.href,
            text: (a.innerText || a.getAttribute("aria-label") || "").trim().slice(0, 120),
            rel: a.getAttribute("rel") || "",
            external: (() => {
              try { return new URL(a.href).hostname !== host; } catch { return false; }
            })()
          }))
          .filter((l) => !externalOnly || l.external)
          .slice(0, 100);
        sendResponse({
          ok: true,
          message: `Found ${links.length} link(s)`,
          data: links
        });
        return false;
      }

      default:
        return false;
    }
  });

  const indexedElements = new Map();

  /**
   * Collects visible interactive elements for Tier 1 (JEV) classification
   * and assigns deterministic temporary IDs for the current snapshot.
   */
  function collectDomSnapshot() {
    indexedElements.clear();
    const selector = "a[href], button, input, textarea, select, [role='button'], [role='searchbox'], [contenteditable='true']";
    const nodes = Array.from(document.querySelectorAll(selector));
    const elements = [];
    let nextId = 1;

    for (const el of nodes) {
      if (elements.length >= 120) break;
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      const isVisible =
        rect.width > 0 &&
        rect.height > 0 &&
        style.visibility !== "hidden" &&
        style.display !== "none";
      if (!isVisible) continue;

      const id = nextId++;
      indexedElements.set(id, el);
      elements.push({
        id,
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute("role") || undefined,
        type: el.getAttribute("type") || undefined,
        name: el.getAttribute("name") || undefined,
        ariaLabel: el.getAttribute("aria-label") || undefined,
        placeholder: el.getAttribute("placeholder") || undefined,
        text: (el.innerText || el.value || "").trim().slice(0, 100) || undefined,
        href: el.tagName === "A" ? el.href : undefined,
        formContext: el.closest("form")?.getAttribute("aria-label") || el.closest("form")?.id || undefined,
        isVisible: true
      });
    }

    return {
      url: location.href,
      title: document.title,
      elements
    };
  }

  /**
   * Visual Element Highlighter: draws a colored bounding box and action label
   * over the target DOM node before executing or while awaiting HITL approval.
   */
  function highlightElement(elementId, label, risk) {
    const el = indexedElements.get(Number(elementId));
    if (!el || !document.contains(el)) return false;

    el.scrollIntoView({ block: "center", behavior: "smooth" });
    const rect = el.getBoundingClientRect();
    const colorMap = { high: "#C84B24", medium: "#C97A16", low: "#1F7A53" };
    const color = colorMap[risk] || "#1F7A53";

    let overlay = document.getElementById("__va-highlight-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "__va-highlight-overlay";
      Object.assign(overlay.style, {
        position: "fixed",
        zIndex: "2147483646",
        pointerEvents: "none",
        borderRadius: "6px",
        transition: "all 0.15s ease"
      });
      const badge = document.createElement("div");
      badge.id = "__va-highlight-badge";
      Object.assign(badge.style, {
        position: "absolute",
        top: "-24px",
        left: "0",
        padding: "2px 8px",
        borderRadius: "6px",
        fontSize: "11px",
        fontWeight: "600",
        color: "#fff",
        fontFamily: "system-ui, sans-serif",
        whiteSpace: "nowrap"
      });
      overlay.appendChild(badge);
      document.documentElement.appendChild(overlay);
    }

    const badge = document.getElementById("__va-highlight-badge");
    Object.assign(overlay.style, {
      display: "block",
      left: `${Math.max(0, rect.left - 3)}px`,
      top: `${Math.max(0, rect.top - 3)}px`,
      width: `${rect.width + 6}px`,
      height: `${rect.height + 6}px`,
      border: `2px solid ${color}`,
      boxShadow: `0 0 0 3px ${color}33`
    });
    if (badge) {
      badge.style.background = color;
      badge.textContent = label || `Element #${elementId}`;
    }

    clearTimeout(overlay.__hideTimer);
    overlay.__hideTimer = setTimeout(() => {
      overlay.style.display = "none";
    }, 3500);
    return true;
  }
})();
