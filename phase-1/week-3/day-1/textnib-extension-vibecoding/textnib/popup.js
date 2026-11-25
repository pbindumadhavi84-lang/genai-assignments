(() => {
  const STORAGE_KEY = "textnibSnippets";

  const content = document.getElementById("snippet-content");
  const list = document.getElementById("snippet-list");
  const searchInput = document.getElementById("snippet-search");
  const loadingState = document.getElementById("loading-state");
  const emptyState = document.getElementById("empty-state");
  const noResultsState = document.getElementById("no-results-state");
  const status = document.getElementById("snippet-status");
  const deleteDialog = document.getElementById("delete-dialog");
  const cancelDeleteButton = document.getElementById("cancel-delete");
  const confirmDeleteButton = document.getElementById("confirm-delete");

  let snippets = [];
  let pendingDelete = null;

  function isValidSnippetList(value) {
    return Array.isArray(value) && value.every((snippet) => (
      snippet &&
      typeof snippet.text === "string" &&
      typeof snippet.title === "string" &&
      typeof snippet.url === "string" &&
      typeof snippet.timestamp === "string"
    ));
  }

  function setStatus(message, state) {
    status.textContent = message;
    status.dataset.state = state || "";
  }

  function formatTimestamp(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "Date unavailable";
    }

    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(date);
  }

  function makeButton(label, className, snippet) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `button ${className}`;
    button.textContent = label;
    button.setAttribute(
      "aria-label",
      `${label} snippet: ${snippet.text.slice(0, 60)}`
    );
    return button;
  }

  function addMetadata(details, label, value, timestamp) {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = `${label}: `;

    if (timestamp) {
      const time = document.createElement("time");
      const date = new Date(timestamp);
      time.textContent = value;
      if (!Number.isNaN(date.getTime())) {
        time.dateTime = date.toISOString();
      }
      description.appendChild(time);
    } else {
      description.textContent = value;
    }

    row.append(term, description);
    details.appendChild(row);
  }

  function getSafeSourceUrl(value) {
    try {
      const url = new URL(value);
      // Only open regular web pages; never treat stored values as executable URLs.
      if (url.protocol === "http:" || url.protocol === "https:") {
        return url.href;
      }
    } catch (error) {
      // Invalid or non-web URLs are shown as text but cannot be opened.
    }

    return null;
  }

  function sameSnippet(first, second) {
    return first &&
      second &&
      first.text === second.text &&
      first.title === second.title &&
      first.url === second.url &&
      first.timestamp === second.timestamp;
  }

  function showDeleteConfirmation(index, snippet) {
    pendingDelete = { index, snippet };
    deleteDialog.showModal();
    confirmDeleteButton.focus();
  }

  function makeSnippetCard(snippet, storageIndex) {
    const item = document.createElement("li");
    item.className = "snippet-card";

    const text = document.createElement("p");
    text.className = "snippet-text";
    text.textContent = snippet.text;

    const details = document.createElement("dl");
    details.className = "snippet-meta";
    addMetadata(details, "Page", snippet.title || "Untitled page");
    addMetadata(details, "URL", snippet.url || "No source URL");
    addMetadata(details, "Saved", formatTimestamp(snippet.timestamp), snippet.timestamp);

    const actions = document.createElement("div");
    actions.className = "snippet-actions";

    const copyButton = makeButton("Copy", "button-secondary", snippet);
    copyButton.addEventListener("click", () => copySnippet(snippet));

    const sourceButton = makeButton("Open source", "button-primary", snippet);
    const sourceUrl = getSafeSourceUrl(snippet.url);
    sourceButton.disabled = !sourceUrl;
    if (!sourceUrl) {
      sourceButton.title = "This snippet does not have a valid web address.";
    }
    sourceButton.addEventListener("click", () => {
      if (sourceUrl) {
        window.open(sourceUrl, "_blank", "noopener,noreferrer");
      }
    });

    const deleteButton = makeButton("Delete", "button-secondary", snippet);
    deleteButton.addEventListener("click", () => {
      showDeleteConfirmation(storageIndex, snippet);
    });

    actions.append(copyButton, sourceButton, deleteButton);
    item.append(text, details, actions);
    return item;
  }

  function renderSnippets() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    const sortedSnippets = snippets
      .map((snippet, index) => ({ snippet, index }))
      .sort((first, second) => {
        const firstDate = new Date(first.snippet.timestamp).getTime() || 0;
        const secondDate = new Date(second.snippet.timestamp).getTime() || 0;
        return secondDate - firstDate;
      });

    const matchingSnippets = sortedSnippets.filter(({ snippet }) => (
      `${snippet.text}\n${snippet.title}`.toLocaleLowerCase().includes(query)
    ));

    list.replaceChildren();
    loadingState.hidden = true;
    emptyState.hidden = snippets.length > 0;
    noResultsState.hidden = snippets.length === 0 || matchingSnippets.length > 0;

    if (snippets.length > 0 && matchingSnippets.length === 0) {
      noResultsState.hidden = false;
    }

    matchingSnippets.forEach(({ snippet, index }) => {
      list.appendChild(makeSnippetCard(snippet, index));
    });

    content.setAttribute("aria-busy", "false");
  }

  function copyWithFallback(text) {
    const activeElement = document.activeElement;
    const temporaryInput = document.createElement("textarea");
    temporaryInput.value = text;
    temporaryInput.setAttribute("readonly", "");
    temporaryInput.style.position = "fixed";
    temporaryInput.style.left = "-9999px";
    document.body.appendChild(temporaryInput);
    temporaryInput.select();

    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    } finally {
      temporaryInput.remove();
      if (activeElement && activeElement.isConnected) {
        activeElement.focus({ preventScroll: true });
      }
    }

    return copied;
  }

  function copySnippet(snippet) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(snippet.text).then(
        () => setStatus("Snippet copied to clipboard.", "success"),
        () => {
          if (copyWithFallback(snippet.text)) {
            setStatus("Snippet copied to clipboard.", "success");
          } else {
            setStatus("Could not copy this snippet.", "error");
          }
        }
      );
      return;
    }

    if (copyWithFallback(snippet.text)) {
      setStatus("Snippet copied to clipboard.", "success");
    } else {
      setStatus("Could not copy this snippet.", "error");
    }
  }

  function readStoredSnippets(onComplete) {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      if (chrome.runtime.lastError) {
        onComplete(chrome.runtime.lastError.message);
        return;
      }

      const stored = result[STORAGE_KEY];
      if (stored === undefined) {
        onComplete(null, []);
      } else if (isValidSnippetList(stored)) {
        onComplete(null, stored);
      } else {
        onComplete(
          Array.isArray(stored)
            ? "Some saved snippets have an invalid format."
            : "Saved snippets could not be read."
        );
      }
    });
  }

  function loadSnippets() {
    content.setAttribute("aria-busy", "true");
    readStoredSnippets((error, storedSnippets) => {
      if (error) {
        loadingState.textContent = "Could not load your saved snippets.";
        loadingState.hidden = false;
        list.replaceChildren();
        emptyState.hidden = true;
        noResultsState.hidden = true;
        content.setAttribute("aria-busy", "false");
        setStatus(error, "error");
        return;
      }

      snippets = storedSnippets;
      loadingState.textContent = "Loading your snippets…";
      setStatus("", "");
      renderSnippets();
    });
  }

  function deletePendingSnippet() {
    if (!pendingDelete) {
      return;
    }

    const target = pendingDelete;
    pendingDelete = null;
    deleteDialog.close();
    setStatus("Deleting snippet…", "");

    readStoredSnippets((error, storedSnippets) => {
      if (error) {
        setStatus(error, "error");
        return;
      }

      if (!sameSnippet(storedSnippets[target.index], target.snippet)) {
        snippets = storedSnippets;
        renderSnippets();
        setStatus("This snippet changed. Please try deleting it again.", "error");
        return;
      }

      // Re-read and verify the original item so a stale popup cannot delete a different snippet.
      const updatedSnippets = storedSnippets.slice();
      updatedSnippets.splice(target.index, 1);
      chrome.storage.local.set(
        { [STORAGE_KEY]: updatedSnippets },
        () => {
          if (chrome.runtime.lastError) {
            setStatus("Could not delete this snippet.", "error");
            return;
          }

          snippets = updatedSnippets;
          renderSnippets();
          setStatus("Snippet deleted.", "success");
        }
      );
    });
  }

  searchInput.addEventListener("input", renderSnippets);
  cancelDeleteButton.addEventListener("click", () => deleteDialog.close());
  confirmDeleteButton.addEventListener("click", deletePendingSnippet);
  deleteDialog.addEventListener("close", () => {
    pendingDelete = null;
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[STORAGE_KEY]) {
      return;
    }

    const newValue = changes[STORAGE_KEY].newValue;
    if (newValue === undefined) {
      snippets = [];
      setStatus("", "");
      renderSnippets();
    } else if (isValidSnippetList(newValue)) {
      snippets = newValue;
      setStatus("", "");
      renderSnippets();
    } else {
      setStatus(
        Array.isArray(newValue)
          ? "Some saved snippets have an invalid format."
          : "Saved snippets could not be read.",
        "error"
      );
    }
  });

  loadSnippets();
})();
