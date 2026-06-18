# Universal Page Copilot

Universal Page Copilot is a Chrome Extension Manifest V3 project that extracts the current page, analyzes it with Chrome Built-in AI or Gemini Nano when available, and renders the result in a page overlay drawer opened from the browser context menu.

## Requirements

- A Chromium browser that supports Manifest V3 extensions
- A Chrome build that exposes Built-in AI APIs for full local analysis
- `pnpm` as the intended package manager for the project

## Built-in AI Setup

1. Use a Chrome build that supports Built-in AI experimentation.
2. Enable the relevant Built-in AI / Gemini Nano flags in `chrome://flags` when required by your Chrome version.
3. Restart Chrome after enabling the flags.
4. Open a supported page, right-click, and choose `Analyze this page`.

The first AI run may trigger a local model download. Universal Page Copilot reports that progress in the overlay when Chrome exposes it.

## Supported Pages

- Zenn
- Qiita
- note
- Medium
- GitHub README pages
- GitHub pull request discussion pages
- Generic blog and documentation pages with article-like structure

## Development

```bash
pnpm install
pnpm dev
```

## Build

```bash
pnpm build
```

The production extension bundle is emitted to `dist/`.

## Load as a Chrome Extension

1. Run `pnpm build`.
2. Open `chrome://extensions`.
3. Enable `Developer mode`.
4. Click `Load unpacked`.
5. Select the generated `dist` directory.
6. Open a supported page, right-click, and choose `Analyze this page`.

## Commands

- `pnpm dev`
- `pnpm build`
- `pnpm lint`
- `pnpm format`
- `pnpm check`

## Privacy

- No external AI API is used.
- No API key is required.
- No server is used.
- Extracted page content is not sent off-device.

## Known Limitations

- Full structured analysis depends on Chrome exposing `LanguageModel` or related Prompt API support.
- When only `Summarizer` is available, the extension enters limited mode and leaves low-confidence sections empty.
- Chrome internal pages and unsupported URLs cannot always be analyzed by content scripts.
- The main UI path is the page overlay opened from the context menu. The side panel remains a secondary fallback surface while migration is in progress.
- The initial local model download can take time depending on Chrome and device state.
