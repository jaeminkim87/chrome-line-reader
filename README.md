# Line Reader

[한국어](README.ko.md)

Line Reader is a Chrome extension that **highlights one sentence at a time** on a webpage. Use **↑ / ↓** to move between sentences, code blocks, and figures. Line Reader saves your place so you can pick up where you left off when you reopen the page.

![Line Reader highlights one sentence in a Korean sample article and dims the surrounding text.](docs/assets/line-reader-screenshot.png)

## Installation (developer mode)

Line Reader requires Chrome 111 or later. Clone this repository or select **Code → Download ZIP** on GitHub and extract it. You can load the extension directly from the project folder without building it or installing dependencies.

```sh
git clone git@github.com:jaeminkim87/chrome-line-reader.git
```

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** in the upper-right corner.
3. Click **Load unpacked** and select the project folder containing `manifest.json`.
4. Open a page you want to read. Click the toolbar icon and choose **Turn on for this tab**, or press `Alt+Shift+R`.

## How to use

| Action | Control |
| --- | --- |
| Toggle reading mode | `Alt+Shift+R` (`⌥⇧R` on Mac) or the toggle in the toolbar popup |
| Next sentence | `↓` |
| Previous sentence | `↑` |
| Jump to a sentence | Click it |
| Turn off reading mode | `Esc` |

- The popup shows whether Line Reader is on in the current tab. Switching away and back keeps the highlighted sentence. Turn Line Reader on separately in each tab you want to read. Reloading the page or loading a new page in the same tab starts with reading mode off.
- When you turn on reading mode, Line Reader highlights the **first visible sentence in the main content**, skipping site menus, sidebars, and fixed headers. If you selected text first, it starts at the selection.
- Line Reader scrolls when the current sentence leaves the band **40–60% down the viewport**. It moves the sentence toward the top of the band when you press ↓ and toward the bottom when you press ↑. Near the start or end of the page, scroll limits can leave the sentence outside the band. Clicking a sentence keeps the page at its current scroll position.
- If you scroll to another part of the page yourself, pressing ↑ or ↓ starts from the part now visible.
- **Code blocks** in `<pre>` tags are one stop. Line Reader outlines the whole block while preserving its syntax colors. Click anywhere in the block to jump to it, then press ↑ or ↓ to move to the previous or next stop. You can scroll long blocks to read the rest.
- **Figures** such as images, SVG diagrams, videos, and canvases are also stops when you press ↑ or ↓. Line Reader outlines the entire figure in the highlight color and leaves it clear while dimming the surroundings. You can click a figure to jump to it. Line Reader skips small visuals such as icons and emoji (a side shorter than 48 px or an area smaller than 96 × 96 px), figures in site headers or menus, and offscreen slides clipped by a slideshow. When you stop on a figure, Line Reader saves the preceding sentence as your place.
- Text fields and editors keep control of the arrow keys while focused.
- To change the keyboard shortcut, select **Change shortcut** at the bottom of the popup or open `chrome://extensions/shortcuts`.

## Resume reading

- Line Reader **automatically saves your place** when you move with ↑ or ↓ or click a sentence. Simply turning reading mode on and off leaves the reading list unchanged.
- Turning reading mode on again for the same page starts at the **saved sentence**. The status display shows a message such as `Resuming where you left off · 37%`, and the popup button shows `Resume reading · 37%`.
  - An active text selection takes priority. You can also click a different sentence or scroll elsewhere and press ↑ or ↓ to read from that point.
  - If you reached the last sentence, Line Reader starts from the visible part of the page next time.
  - Line Reader matches the **saved sentence text** after a reload. If the same sentence appears multiple times, it picks the match closest to the original position. If the page changed and no match is available, it starts from the visible part of the page.
- Line Reader treats URLs as the same page after removing tracking parameters such as `utm_*` and `fbclid` and ordinary URL fragments. It keeps routing fragments such as `#/…` and `#!…`.
- Open **Reading list** from the popup to view recent pages, progress, and saved sentences. Press `/` to search, filter by **All**, **Reading**, or **Finished**, and delete individual entries or multiple entries with the option to undo.
  - Selecting an entry opens the page in a new tab and shows a resume badge on the toolbar icon. Turn Line Reader on in that tab to resume. The `activeTab` permission gives the extension access when you activate it.
- Line Reader keeps up to 200 recent entries. Turning off **Resume reading** stops saving and restoring positions. Existing entries stay in the list.

## Settings

Open the toolbar popup to change these settings.

![Line Reader settings popup with a custom reading font, highlight controls, dimming, and resume reading.](docs/assets/line-reader-options.png)

### Reading font

1. In the popup, use **Reading font** to select **Sans serif**, **Serif**, or **Monospace**.
2. To use a specific font, choose **Custom** and enter its installed name, such as `Georgia`. The popup preview updates as you type. The extension falls back to a sans-serif font when the custom font or a glyph is unavailable.
3. Turn on reading mode to apply the font to the page's headings and paragraphs. If reading mode is already on, the change takes effect immediately.

Your selection is saved for the next time you turn on reading mode. To restore the page's original font, choose **Site default** while reading or press `Esc` to turn off reading mode.

### Highlighting and dimming

- **Highlight color** offers six presets (yellow, green, sky blue, pink, orange, and purple), a hue slider, and a hex color field (`#rrggbb`). Line Reader uses whichever text color, black or white, gives better contrast.
- **Highlight padding** controls the space between the text and its highlight from 0 to 12 px. The default is 6 px on each side and 5 px above and below. Padding shrinks when lines or adjacent text leave too little room.
- **Dim surroundings** softens the rest of the page, including text, images, and menus, by using the page background color. Select **Black** to darken the surroundings instead. Dimming is on at 60% by default and can be set from 20% to 90%. It pauses if you scroll the current sentence out of view.
- Settings are shared across tabs and saved in `chrome.storage.local`. Changes apply immediately to tabs with reading mode on and take effect in other tabs when you turn Line Reader on there.

## Privacy and permissions

Line Reader reads a page only in a tab where you turn it on. It uses `activeTab` and `scripting` to run in that tab, and `storage` to keep settings and reading positions in `chrome.storage.local`. Saved information stays in your browser. [Privacy policy](docs/privacy-policy.md)

## Testing during development

Load the extension and verify that `Alt+Shift+R`, `↑ / ↓`, and `Esc` work on a regular webpage. To test resuming, move to another sentence, reload the page, and turn reading mode back on. To test the reading font, change it while reading and check the popup preview and page text. Press `Esc` to check that the original font returns, then turn reading mode back on to verify the saved choice. After changing the source code, reload the extension at `chrome://extensions` and refresh the page you are testing.

To try sentence highlighting and navigation without installing the extension, start a local server from the project root.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/test/demo.html` in Chrome and press `Alt+Shift+R`. Load the extension itself to test the toolbar popup and reading list.

## Project structure

| File | Purpose |
| --- | --- |
| `manifest.json` | Manifest V3 configuration and the `activeTab`, `scripting`, and `storage` permissions. Scripts run in the tab where you activate Line Reader. |
| `background.js` | Handles shortcut and popup requests, injects and toggles the content script, updates toolbar badges, and opens entries from the reading list. |
| `settings.js` | Shares defaults, color presets, and text contrast calculation across the background script, popup, and content script. |
| `positions.js` | Normalizes URLs and stores, retrieves, lists, and removes entries under `pos:<URL>`. Keeps the 200 most recent entries. |
| `i18n.js` | Provides Korean and English UI text through `data-i18n` and `data-i18n-attr`. Uses Korean when Chrome's UI language is Korean and English otherwise. |
| `_locales/` | Translates the manifest description and shortcut name. The default locale is `en`. |
| `popup.html` / `popup.css` / `popup.js` | Toolbar popup for toggling reading mode and configuring fonts, highlights, dimming, and resuming. |
| `list.html` / `list.css` / `list.js` | Reading list with search, filters, deletion, and undo. |
| `content.js` | Indexes sentences with `Intl.Segmenter`, highlights them with the CSS Custom Highlight API, and handles keyboard input, scrolling, and styles. |
| `content.css` | Defines the highlight styles using `--line-reader-bg` and `--line-reader-fg` and styles the status display. |
| `reading-font.css` | Applies the selected font to readable content while reading mode is on. |
| `test/demo.html` | Local demo for testing sentence highlighting and navigation without the extension. |
| `docs/` | Contains the [Chrome Web Store submission guide (Korean)](docs/chrome-web-store.md) and [privacy policy](docs/privacy-policy.md). The extension package excludes these documents. |

Line Reader highlights existing page text with the CSS Custom Highlight API and applies the color variables through `document.adoptedStyleSheets`. Separate layers handle padding and dimming.

Because `::highlight()` has no padding, Line Reader uses a document-sized layer (`#__line-reader-pad`) to fill the space between each text box and its padded box. The layer keeps the text clear. Padding shrinks near neighboring text or tightly spaced lines. Lines obscured by a fixed header or similar element get no padding.

Dimming uses a translucent layer the size of the document (`#__line-reader-dim`, with `pointer-events: none`). It cuts out the current sentence's line boxes, including padding, with `clip-path: path(evenodd, …)`. The layer moves with the document as the window scrolls. Line Reader recalculates the cutout on the next frame after scrolling inside a container, resizing the window, or changing the DOM.

## Known limitations

- Chrome restrictions prevent Line Reader from running on `chrome://` pages, in the Chrome Web Store, and in the PDF viewer.
- Reading applies to the main document outside iframes and Shadow DOM.
- Pages that draw text on a canvas, such as Google Docs, are unsupported.
- Sentence boundaries follow Chrome's built-in rules. Abbreviations such as `Mr. Smith` can cause an unexpected split.
