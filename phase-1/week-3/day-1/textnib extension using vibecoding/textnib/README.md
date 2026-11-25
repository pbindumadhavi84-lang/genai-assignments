# TextNib

TextNib is a Chrome extension that helps you act on selected webpage text and keep useful snippets in your browser.

## Features

- Shows a floating action menu when you select at least **3 words** on a webpage. It does not show for text selected in input or textarea fields.
- **Copy** copies the selected text.
- **Search** opens a Google search for the selected text.
- **Explain** opens a Google search for `explain simply: [selected text]`. It does **not** generate an AI explanation inside the extension.
- **Translate** opens Google Translate with English as the target language.
- **Save** stores the selected text, page title, page URL, and save time locally. Saving the same text from the same page again is prevented.
- The toolbar popup lists saved snippets. You can search by snippet text or page title, copy a snippet, open its source page, or delete it after confirmation.
- The floating menu closes on outside click, Escape, scrolling, or a new selection. Saving closes it and displays a short confirmation.
- The saved-snippets popup includes light and dark styling and an empty state for when there are no saved snippets.

## Technologies

- HTML, CSS, and JavaScript
- Chrome Extension Manifest V3
- `chrome.storage.local` for saving snippets on this device

TextNib requests the `storage` permission. It does not use external libraries or a backend service.

## Load TextNib locally in Chrome

1. Open Chrome and go to `chrome://extensions`.
2. Turn on **Developer mode**.
3. Select **Load unpacked**.
4. Choose the `textnib` project folder—the folder containing `manifest.json`.
5. TextNib should appear in your extensions list. Optionally, pin it from Chrome’s Extensions menu to open the saved-snippets popup easily.

After reloading the extension, refresh any webpages that were already open. An old page may have an invalidated content script; TextNib displays a refresh message and does not reload the page automatically.

## Use the floating selection menu

1. Open a regular webpage and select at least three words.
2. Use **Copy**, **Search**, **Explain**, **Translate**, or **Save** in the floating menu.
3. After saving, the menu closes. If the same text from the same page has already been saved, TextNib reports **Already saved** instead of adding another copy.

## Use the saved-snippets popup

1. Click the TextNib toolbar icon.
2. Search by text or page title using the search field.
3. Select **Copy** to copy a snippet, **Open source** to visit its page, or **Delete** and confirm to remove it.

Snippets remain in `chrome.storage.local` unless deleted or the extension’s stored data is cleared.

## Known limitations

- Explain is an explanation-focused Google search, not an AI feature inside TextNib.
- Search and Translate open Google websites and require an internet connection. Translate currently targets English.
- Snippets are stored locally in Chrome; they are not synced or exported by TextNib.
- Chrome restricts extensions from injecting content scripts into some pages, such as Chrome internal pages. The floating menu will not work on those pages.
- This version has no Settings page, configurable actions, or language selector.
- The registered background service worker is currently a starter placeholder; the implemented actions run in the content script and toolbar popup.
