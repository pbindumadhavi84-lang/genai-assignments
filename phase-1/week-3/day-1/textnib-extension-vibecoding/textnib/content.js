(() => {
  const MINIMUM_WORDS = 3;
  const STORAGE_KEY = "textnibSnippets";
  const POPUP_ID = "textnib-floating-popup";
  const TOAST_ID = "textnib-save-toast";
  const RELOAD_MESSAGE = "TextNib was updated or reloaded. Please refresh this webpage.";
  const POSITION_GAP = 8;
  const VIEWPORT_PADDING = 8;

  let isActive = true;
  let hasShownReloadMessage = false;
  let popup = null;
  let selectedText = "";
  let selectedSignature = null;
  let dismissedSelection = null;
  let selectionTimer = null;
  let toastTimer = null;
  let isSaving = false;
  let selectionChangedWhileSaving = false;

  function handleContextInvalidation() {
    if (!isActive) {
      return;
    }

    isActive = false;
    isSaving = false;
    selectionChangedWhileSaving = false;
    window.clearTimeout(selectionTimer);
    setMenuSaving(false, popup);
    removePopup();

    if (!hasShownReloadMessage) {
      hasShownReloadMessage = true;
      showToast(RELOAD_MESSAGE, "error");
    }
  }

  function ensureExtensionContext() {
    if (!isActive) {
      return false;
    }

    try {
      // Reading runtime.id can itself throw after the extension is reloaded.
      if (
        typeof chrome !== "undefined" &&
        chrome.runtime &&
        chrome.runtime.id
      ) {
        return true;
      }
    } catch (error) {
      handleContextInvalidation();
      return false;
    }

    handleContextInvalidation();
    return false;
  }

  function isContextInvalidationError(error) {
    try {
      const message = error && error.message ? error.message : String(error);
      return /extension context invalidated/i.test(message);
    } catch (ignoredError) {
      return false;
    }
  }

  function getSelectionSignature(selection, text) {
    return {
      text: text.trim(),
      anchorNode: selection.anchorNode,
      anchorOffset: selection.anchorOffset,
      focusNode: selection.focusNode,
      focusOffset: selection.focusOffset
    };
  }

  function sameSelection(first, second) {
    return first &&
      second &&
      first.text === second.text &&
      first.anchorNode === second.anchorNode &&
      first.anchorOffset === second.anchorOffset &&
      first.focusNode === second.focusNode &&
      first.focusOffset === second.focusOffset;
  }

  function getSelectionDetails() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      return null;
    }

    const text = selection.toString();
    const trimmedText = text.trim();
    if (!trimmedText || trimmedText.split(/\s+/).length < MINIMUM_WORDS) {
      return null;
    }

    const anchor = selection.anchorNode;
    const anchorElement = anchor && (
      anchor.nodeType === Node.ELEMENT_NODE ? anchor : anchor.parentElement
    );
    const activeElement = document.activeElement;
    if (
      (anchorElement && anchorElement.closest("input, textarea")) ||
      (activeElement && activeElement.matches("input, textarea"))
    ) {
      return null;
    }

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) {
      return null;
    }

    return {
      text,
      rect,
      signature: getSelectionSignature(selection, text)
    };
  }

  function removePopup() {
    window.clearTimeout(selectionTimer);
    if (popup) {
      popup.remove();
      popup = null;
      selectedText = "";
      selectedSignature = null;
    }
  }

  function setStatus(message, state, targetPopup) {
    const target = targetPopup || popup;
    if (!target) {
      return;
    }

    const status = target.querySelector(".textnib-status");
    status.textContent = message;
    status.dataset.state = state || "";
  }

  function setMenuSaving(saving, targetPopup) {
    const target = targetPopup || popup;
    if (!target) {
      return;
    }

    target.querySelectorAll("button[data-action]").forEach((button) => {
      button.disabled = saving;
      if (button.dataset.action === "save") {
        button.textContent = saving ? "Saving..." : "Save";
      }
    });
  }

  function showToast(message, state) {
    const previousToast = document.getElementById(TOAST_ID);
    if (previousToast) {
      previousToast.remove();
    }
    window.clearTimeout(toastTimer);

    const toast = document.createElement("div");
    toast.id = TOAST_ID;
    toast.className = "textnib-toast";
    toast.dataset.state = state || "success";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.textContent = message;
    document.documentElement.appendChild(toast);
    toastTimer = window.setTimeout(() => toast.remove(), 2200);
  }

  function positionPopup(rect) {
    const bounds = popup.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;

    let left = rect.left + (rect.width - bounds.width) / 2;
    left = Math.max(
      VIEWPORT_PADDING,
      Math.min(left, viewportWidth - bounds.width - VIEWPORT_PADDING)
    );

    let top = rect.top - bounds.height - POSITION_GAP;
    if (top < VIEWPORT_PADDING) {
      top = rect.bottom + POSITION_GAP;
    }
    top = Math.max(
      VIEWPORT_PADDING,
      Math.min(top, viewportHeight - bounds.height - VIEWPORT_PADDING)
    );

    popup.style.setProperty("left", `${left}px`, "important");
    popup.style.setProperty("top", `${top}px`, "important");
  }

  function openSearch(url) {
    window.open(url, "_blank", "noopener,noreferrer");
    removePopup();
  }

  async function saveSnippet(text, signature) {
    if (!ensureExtensionContext() || isSaving) {
      return;
    }

    const textToSave = text;
    const pageUrl = window.location.href;
    const savePopup = popup;
    const snippet = {
      text: textToSave,
      title: document.title,
      url: pageUrl,
      timestamp: new Date().toISOString()
    };

    isSaving = true;
    selectionChangedWhileSaving = false;
    setMenuSaving(true, savePopup);
    setStatus("Saving snippet...", "", savePopup);

    try {
      if (!ensureExtensionContext()) {
        return;
      }
      const result = await chrome.storage.local.get(STORAGE_KEY);
      if (!ensureExtensionContext()) {
        return;
      }

      const snippets = result[STORAGE_KEY] === undefined
        ? []
        : result[STORAGE_KEY];
      if (!Array.isArray(snippets)) {
        throw new Error("Saved snippets could not be read.");
      }

      const isDuplicate = snippets.some((savedSnippet) => (
        savedSnippet &&
        typeof savedSnippet.text === "string" &&
        typeof savedSnippet.url === "string" &&
        savedSnippet.url === pageUrl &&
        savedSnippet.text.trim() === textToSave.trim()
      ));

      if (isDuplicate) {
        const hadSelectionChange = selectionChangedWhileSaving;
        selectionChangedWhileSaving = false;
        isSaving = false;
        setMenuSaving(false, savePopup);
        dismissedSelection = signature;
        removePopup();
        showToast("Already saved", "success");
        if (hadSelectionChange) {
          handleSelectionChange();
        }
        return;
      }

      if (!ensureExtensionContext()) {
        return;
      }
      await chrome.storage.local.set({
        [STORAGE_KEY]: [...snippets, snippet]
      });
      if (!ensureExtensionContext()) {
        return;
      }

      const hadSelectionChange = selectionChangedWhileSaving;
      selectionChangedWhileSaving = false;
      isSaving = false;
      setMenuSaving(false, savePopup);
      dismissedSelection = signature;
      removePopup();
      showToast("Snippet saved", "success");
      if (hadSelectionChange) {
        handleSelectionChange();
      }
    } catch (error) {
      if (
        isContextInvalidationError(error) ||
        !ensureExtensionContext()
      ) {
        handleContextInvalidation();
        return;
      }

      const hadSelectionChange = selectionChangedWhileSaving;
      selectionChangedWhileSaving = false;
      isSaving = false;
      setMenuSaving(false, savePopup);
      setStatus(
        "Could not save this snippet. Please try again.",
        "error",
        savePopup
      );
      if (hadSelectionChange) {
        showToast("Could not save this snippet. Please try again.", "error");
        handleSelectionChange();
      }
      console.error("TextNib failed to save a snippet.", error);
    }
  }

  function copySelection(text) {
    if (document.execCommand("copy")) {
      setStatus("Copied to clipboard.", "success");
      window.setTimeout(() => {
        if (ensureExtensionContext()) {
          removePopup();
        }
      }, 900);
      return;
    }

    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      setStatus("Could not copy this text.", "error");
      return;
    }

    navigator.clipboard.writeText(text).then(
      () => {
        if (!ensureExtensionContext()) {
          return;
        }
        setStatus("Copied to clipboard.", "success");
        window.setTimeout(() => {
          if (ensureExtensionContext()) {
            removePopup();
          }
        }, 900);
      },
      () => {
        if (ensureExtensionContext()) {
          setStatus("Could not copy this text.", "error");
        }
      }
    );
  }

  function handleAction(action) {
    if (!ensureExtensionContext() || isSaving) {
      return;
    }

    const text = selectedText;
    const signature = selectedSignature;
    if (action === "copy") {
      copySelection(text);
    } else if (action === "search") {
      openSearch(
        `https://www.google.com/search?q=${encodeURIComponent(text)}`
      );
    } else if (action === "explain") {
      openSearch(
        `https://www.google.com/search?q=${encodeURIComponent(
          `explain simply: ${text}`
        )}`
      );
    } else if (action === "translate") {
      openSearch(
        `https://translate.google.com/?sl=auto&tl=en&text=${encodeURIComponent(
          text
        )}&op=translate`
      );
    } else if (action === "save") {
      saveSnippet(text, signature);
    }
  }

  function createPopup(details) {
    removePopup();
    const element = document.createElement("div");
    element.id = POPUP_ID;
    element.setAttribute("role", "toolbar");
    element.setAttribute("aria-label", "TextNib text actions");
    element.innerHTML = `
      <div class="textnib-actions">
        <button type="button" data-action="copy">Copy</button>
        <button type="button" data-action="search">Search</button>
        <button type="button" data-action="explain">Explain</button>
        <button type="button" data-action="translate">Translate</button>
        <button type="button" data-action="save">Save</button>
      </div>
      <div class="textnib-status" aria-live="polite"></div>
    `;

    element.addEventListener("mousedown", (event) => {
      // Keep the page selection intact while a popup button receives a click.
      event.preventDefault();
    });
    element.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");
      if (button) {
        handleAction(button.dataset.action);
      }
    });

    document.documentElement.appendChild(element);
    popup = element;
    selectedText = details.text;
    selectedSignature = details.signature;
    positionPopup(details.rect);
  }

  function handleSelectionChange() {
    if (!ensureExtensionContext()) {
      return;
    }

    window.clearTimeout(selectionTimer);
    if (isSaving) {
      selectionChangedWhileSaving = true;
      return;
    }

    removePopup();

    selectionTimer = window.setTimeout(() => {
      if (!ensureExtensionContext()) {
        return;
      }

      const details = getSelectionDetails();
      if (!details) {
        dismissedSelection = null;
        return;
      }

      if (sameSelection(dismissedSelection, details.signature)) {
        return;
      }

      dismissedSelection = null;
      createPopup(details);
    }, 80);
  }

  document.addEventListener("selectionchange", handleSelectionChange);
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!isActive) {
        return;
      }

      if (popup && popup.contains(event.target)) {
        return;
      }

      dismissedSelection = null;
      if (popup && !isSaving) {
        removePopup();
      }
    },
    true
  );
  document.addEventListener("keydown", (event) => {
    if (!isActive) {
      return;
    }

    if (event.key === "Escape" && !isSaving) {
      window.clearTimeout(selectionTimer);
      removePopup();
    }
  });
  window.addEventListener("scroll", () => {
    if (isActive && !isSaving) {
      removePopup();
    }
  }, true);
})();
