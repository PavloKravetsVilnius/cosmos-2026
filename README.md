# COSMOS — NASA astronomy explorer

A responsive, client-side astronomy website built with semantic HTML, CSS, and vanilla JavaScript modules. The Today view reads NASA's Astronomy Picture of the Day (APOD) feed. The Explorer searches NASA's Image and Video Library and can show still images and videos.

## Features

- **NASA APOD:** loads recent image and supported video/iframe entries and lets visitors look up an APOD by date.
- **Space Object Explorer:** searches NASA's image and video archive by keyword, object type, year, and media type.
- **Images and videos:** results are labelled by media type. Image details show a large image; video details use a native HTML `<video>` player for direct files or a supported YouTube/Vimeo embed when NASA supplies one.
- **Pagination:** loads additional search results without replacing the current results.
- **Similar items:** starts a related metadata search using the selected asset's keywords or title. It is not AI image recognition.
- **Personal collection:** save and remove images/videos; the collection is persisted in this browser using `localStorage`.
- **Shareable links:** copy a direct URL or use the device's native Share menu. Shared URLs can reopen a NASA asset or APOD date.
- **Downloads:** open the original media file or convert a CORS-accessible still image into PNG, JPEG, or WebP. Conversion is not offered for video.
- **Eight visual themes:** Cosmic Night, Daylight, Summer, Autumn, Winter, Spring, Halloween, and Christmas. The selected theme is remembered locally.
- **Form validation:** JavaScript checks search terms with a Unicode-aware regular expression; the date input uses native date validation and a valid-calendar-date check.
- **Responsive and accessible UI:** semantic landmarks, labels, keyboard focus indicators, skip link, status announcements, dialog, reduced-motion support, and distinct controls for each task.
- **Resilient behaviour:** request timeouts, cancellation of stale searches, visible error states, and the six teacher-template images as APOD fallback content.

## Run in Visual Studio Code

No Node.js, npm packages, Vue, Nuxt, or build step are needed to run the website.

1. Open Visual Studio Code.
2. Choose **File → Open Folder…** and select the `cosmos-project` folder.
3. Install the **Live Server** extension by Ritwick Dey if it is not installed.
4. Open `index.html` and click **Go Live** in the status bar.
5. The included `.vscode/settings.json` sets Live Server's port to `3000`; the page should open at `http://localhost:3000`.

Use a local server rather than opening `index.html` with `file://`, because the project uses JavaScript ES modules and browser APIs.

### Optional automated tests

The website itself still needs no Node.js or npm. If Node.js is already installed, you can run the zero-dependency unit tests from the project folder with:

```bash
npm test
```

These tests cover date validation, search validation, APOD single-date lookups, APOD image/video response normalization, image/video result normalization, and NASA video asset lookup. They do not replace browser, accessibility, or cross-browser testing.

## Project structure

```text
cosmos-project/
├── index.html
├── style.css
├── README.md
├── COURSE-REQUIREMENTS.md
├── TESTING-CHECKLIST.md
├── AI-IMPLEMENTATION-NOTES.md
├── package.json              # optional zero-dependency test command
├── tests/
│   └── smoke.test.js
├── .gitignore
├── .vscode/
│   └── settings.json
└── js/
    ├── main.js
    ├── api.js
    ├── state.js
    ├── utils.js
    └── components/
        ├── details.js
        ├── gallery.js
        ├── search.js
        └── theme.js
```

### JavaScript modules

- `main.js` connects the application, manages views and browser history, loads APOD entries, handles date selection, and opens shareable links.
- `api.js` contains NASA requests, request timeouts, response normalization, image asset lookup, and video asset lookup.
- `state.js` stores application data and manages favourites and theme persistence.
- `utils.js` contains date conversion, regular-expression search validation, URL checks, text formatting, and toast messages.
- `components/gallery.js` creates safe DOM cards and renders saved items.
- `components/search.js` validates search input, handles media/object/year filters, cancels stale requests, and manages pagination.
- `components/details.js` handles the accessible detail dialog, video playback, copy/share actions, similar-item search, and image downloads/conversion.
- `components/theme.js` applies and persists the eight theme presets.

## NASA data sources

1. **APOD Basic JSON:** `https://science.nasa.gov/wp-json/wp/v2/apod-basic`
   - Used for recent Astronomy Picture of the Day entries and single-date lookups.
   - The APOD feed guide documents pagination (`page`, `per_page`), date filters, and fields such as `date`, `title`, `media_type`, `explanation`, and `hdurl`.
2. **NASA Image and Video Library:** `https://images-api.nasa.gov/search`
   - Used for Explorer searches. Supports free text, keywords, media type, NASA ID, and year filters. The `/asset/{nasa_id}` endpoint returns the asset file list.

The NASA Image and Video Library does not require an API key. An internet connection is required for live NASA content.

**API maintenance note:** NASA's developer portal states that APOD moved to the APOD Basic WordPress endpoint and that the legacy APOD API was scheduled for retirement on December 1, 2026. This project uses the new endpoint.

## Design and framework decision

The page uses CSS custom properties, Flexbox, and CSS Grid without a CSS framework. This keeps the layout close to the course's HTML/CSS and client-side JavaScript learning goals. Bootstrap and other frameworks are study topics, not a required runtime dependency for this project. The project does not use Vue or Nuxt.

## Limitations to understand

- Favourites and theme selection are saved only in the current browser profile. There are no accounts or cloud synchronization.
- Similar items are found through NASA metadata (keywords/title); the project does not compare pixels or use AI embeddings.
- NASA Image Library search can return audio assets as well. This student interface filters and presents still images and videos only.
- Some video records may not expose a playable MP4/WebM file in the asset manifest. In that case the detail view explains that playback is unavailable.
- PNG/JPEG/WebP conversion requires the source host to allow browser cross-origin access (CORS). If the selected APOD mirror blocks access, the app tries an exact-title match in NASA's library. If neither source permits access, it shows an error rather than saving a JPEG under a different extension.
- JPEG uses `.jpg`; PNG uses `.png`; WebP uses `.webp`.
- APOD image entries render with `<img>`. Supported APOD video entries render with `<video>` or an iframe from an explicitly allowed YouTube/Vimeo host. Unrecognized or unsupported embeds are skipped instead of being rendered as arbitrary third-party frames.
- The six images from the lecturer's starter template appear as fallback content if the live APOD feed is unavailable.

## Before submission

1. Work through `COURSE-REQUIREMENTS.md` and `TESTING-CHECKLIST.md`.
2. Run with Live Server; inspect DevTools **Console** and **Network**.
3. Validate `index.html` using the W3C HTML Validator and check `style.css` with the W3C CSS Validator.
4. Test in at least two desktop browsers and one mobile browser/device where possible.
5. Run `npm test` if Node.js is available; this is optional and is not required to run the site.
6. Push regular weekly Git commits and tags as required by the lecturer.
7. Read the JavaScript modules and practise changing them without AI, because the lecturer may ask you to explain or modify the code during the defence.

## AI-use note

AI contributed materially to this implementation. Follow the lecturer's instructions for acknowledging AI help in commit messages. You remain responsible for understanding, testing, and defending every line submitted.

## References

- NASA Open APIs: https://api.nasa.gov/
- NASA APOD: https://apod.nasa.gov/apod/
- NASA APOD Basic feed guide: https://api.nasa.gov/assets/files/apod/APOD-APIs-and-RSS-info.pdf
- NASA Image and Video Library API documentation: https://images.nasa.gov/docs/images.nasa.gov_api_docs.pdf
- W3C HTML Validator: https://validator.w3.org/
- W3C CSS Validator: https://jigsaw.w3.org/css-validator/
- MDN Web Docs: https://developer.mozilla.org/
