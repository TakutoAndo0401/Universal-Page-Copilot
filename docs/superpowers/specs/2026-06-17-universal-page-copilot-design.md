# Universal Page Copilot Design

Date: 2026-06-17

## 2026-06-17 Arc Overlay Update

This section supersedes side-panel-specific behavior described later in the document.

- The primary UI surface is a page overlay drawer injected by the content script, not the Chrome Side Panel.
- The primary trigger is a context menu action labeled `Analyze this page`.
- When the context menu action is invoked, the extension opens the overlay and starts analysis immediately.
- The overlay runs inside a shadow DOM host so page CSS does not leak into the copilot UI.
- Snapshot extraction and overlay rendering both run in the content script context for the target page.
- The background service worker owns context menu registration and sends `OPEN_OVERLAY_AND_ANALYZE` to the target tab.
- The side panel may remain as an optional fallback surface during migration, but it is no longer the main product path.
- Auto-open side panel behavior is removed from the primary scope.
- Manifest permissions must include `contextMenus` for the main interaction flow.

## Overview

Universal Page Copilot is a Chrome Extension Manifest V3 project that helps users quickly understand the current web page with on-device AI only. The extension targets article-like pages such as Zenn, Qiita, note, Medium, GitHub README pages, documentation sites, and general technical blogs.

The extension must never send page content to external services. It uses Chrome Built-in AI and Gemini Nano when available, degrades safely when those APIs are unavailable, and keeps the rest of the extension functional even in unsupported environments.

## Goals

- Extract the current page's main content safely without mutating the page DOM.
- Show analysis results in the Chrome Side Panel.
- Use Chrome Built-in AI or Gemini Nano only. No server, API key, or external AI API is allowed.
- Provide these outputs when full AI analysis is available:
  - 30-second understanding bullets
  - Key points
  - Intended readers
  - Skippable sections
  - Term explanations
  - TODO extraction
  - Technical cautions for technical articles
  - Reading value score from 1 to 5
- Keep page extraction, history, and UI alive even when AI is unavailable.
- Persist the latest 20 analysis history items in `chrome.storage.local`.

## Non-Goals

- Background or server-side processing.
- Syncing history across browsers or accounts.
- Full article archiving or offline caching of page content.
- Rich page editing, annotation, or in-page overlays.
- Attempting to emulate missing Built-in AI features with external APIs.

## Runtime Assumptions

- Primary target is Chrome with MV3 Side Panel support.
- Stable Chrome should load the extension and run non-AI features.
- Full analysis depends on availability of `LanguageModel` or equivalent Prompt API support.
- If only `Summarizer` is available, the extension enters limited mode and exposes only outputs that can be generated with acceptable confidence.
- If neither AI API is available, the extension shows availability guidance instead of failing.

## Product Decisions

- Analysis starts only when the user clicks `Analyze`.
- Page extraction still works when AI is unavailable.
- The panel does not auto-run analysis on every page open.
- Auto-open side panel is an opt-in setting, not default behavior.
- v1 includes the optional enhancements requested by the user:
  - Markdown copy
  - Reading time estimate
  - History search
  - Site-specific extraction for Zenn, Qiita, and GitHub
  - Dark mode
  - Keyboard shortcut support
  - Side panel auto-open option

## Architecture

The project uses a hybrid panel-driven architecture with four runtime responsibilities.

### Content Script

The content script is responsible only for page inspection and extraction.

- Reads the current DOM and produces a normalized page snapshot.
- Applies site-specific extraction preferences before falling back to generic selectors.
- Never calls AI APIs.
- Never mutates the original page DOM.

### Background Service Worker

The background service worker acts as an orchestrator for extension runtime concerns.

- Resolves the active tab for the side panel.
- Routes requests between side panel and content script.
- Validates incoming and outgoing message payloads.
- Owns side panel auto-open behavior and shortcut wiring.
- Does not own AI inference execution.

### Side Panel App

The side panel is the main application surface.

- Displays page metadata, status, actions, results, and history.
- Checks AI availability.
- Starts and tracks AI analysis.
- Handles limited mode and unavailable mode UX.
- Persists analysis history.
- Provides copy actions and history search.

### Shared Core

Shared code provides stable typed boundaries.

- Zod schemas
- Message types
- Storage record types
- Analysis envelope types
- Site detection
- Text normalization
- Markdown formatting helpers
- Availability and error enums

## Frontend Structure

The codebase follows FSD-style separation.

- `src/app`
  - React entrypoints for side panel, background, and content script integration
  - Providers, global styles, theme initialization
- `src/pages/side-panel`
  - High-level composition of the side panel screen
- `src/widgets`
  - `page-snapshot-summary`
  - `availability-banner`
  - `analysis-result`
  - `history-list`
- `src/features`
  - `run-copilot-analysis`
  - `copy-markdown`
  - `search-history`
  - `toggle-theme`
  - `toggle-auto-open`
- `src/entities`
  - `page-snapshot`
  - `analysis-result`
  - `history-record`
  - `ai-availability`
- `src/shared`
  - `lib`
  - `api`
  - `config`
  - `types`
  - `ui`
  - `hooks`

The key design rule is that extraction logic, AI logic, and display logic stay independent enough to fail separately.

## Manifest and Extension Surfaces

The extension exposes three runtime entries.

- Background service worker
- Content script
- Side panel page

The manifest must include:

- `manifest_version: 3`
- `permissions`
  - `activeTab`
  - `scripting`
  - `storage`
  - `sidePanel`
  - `tabs`
- `host_permissions`
  - `<all_urls>`
- `side_panel.default_path`
- command registration for the optional shortcut

The manifest does not request any network permission beyond host access required for content scripts because the extension does not send page content anywhere.

## Page Snapshot Model

The normalized page snapshot contains:

- `url: string`
- `title: string`
- `metaDescription: string`
- `h1: string`
- `h2s: string[]`
- `siteType: "zenn" | "qiita" | "github-readme" | "github-pr" | "note" | "medium" | "generic"`
- `content: string`
- `contentLength: number`
- `estimatedReadingMinutes: number`
- `capturedAt: string`

`estimatedReadingMinutes` is calculated locally from normalized text length using a deterministic reading speed constant and rounded up to at least one minute for non-empty content.

## Page Extraction Strategy

Extraction occurs inside the content script using a read-only process.

### Site Detection

The extractor classifies pages before selecting the best content root.

- `zenn.dev` -> `zenn`
- `qiita.com` -> `qiita`
- GitHub repository README view -> `github-readme`
- GitHub pull request conversation view -> `github-pr`
- `note.com` -> `note`
- `medium.com` and custom Medium publications -> `medium`
- All others -> `generic`

### Preferred Roots

The extractor tries roots in this order unless a site-specific override moves a more precise selector earlier.

1. `article`
2. `main`
3. `[role="main"]`
4. `.markdown-body`
5. `.znc`
6. `.it-MdContent`
7. `body`

### Site-Specific Preferences

- Zenn prefers `.znc` and article-like containers before generic roots.
- Qiita prefers `.it-MdContent`.
- GitHub README prefers `.markdown-body`.
- GitHub PR prefers the main discussion body region first, then generic roots.
- note and Medium still prefer `article`, but long-form content blocks are favored when multiple candidates exist.

### Excluded Nodes

The extractor ignores these elements when building text:

- `script`
- `style`
- `nav`
- `header`
- `footer`
- `aside`
- `iframe`
- `noscript`

Implementation should clone the selected root into an off-DOM tree, remove excluded nodes there, and then read text from the clone.

### Text Normalization

- Normalize whitespace and blank lines.
- Preserve enough paragraph separation for summarization quality.
- Truncate to a maximum of `16000` characters.
- Never use `innerHTML` as display content.
- Never inject extracted page content back as HTML in the side panel.

## AI Processing Strategy

AI logic lives in `src/lib/ai.ts`.

### Public Functions

- `checkBuiltInAIAvailability()`
- `summarizePage()`
- `extractKeyPoints()`
- `explainTerms()`
- `extractTodos()`
- `reviewTechnicalClaims()`
- `runCopilotAnalysis()`

`runCopilotAnalysis()` returns an analysis envelope rather than only the raw schema payload. The envelope carries:

- `mode: "full" | "limited" | "unavailable"`
- `result: CopilotResult`
- `unavailableSections: string[]`
- `warning?: string`

This keeps the requested result schema stable while still letting limited mode explicitly mark unsupported sections.

### Availability Modes

The side panel recognizes three explicit modes.

1. `full`
   `LanguageModel` or Prompt-style structured generation is available.
2. `limited`
   Only `Summarizer` is available.
3. `unavailable`
   Neither API is available or the environment does not support Built-in AI.

### Full Mode

In full mode, `runCopilotAnalysis()` performs a single structured generation pass and validates it with Zod.

The expected result shape is:

```ts
const CopilotResultSchema = z.object({
  title: z.string(),
  summary30sec: z.array(z.string()),
  keyPoints: z.array(z.string()),
  targetReaders: z.array(z.string()),
  skippableSections: z.array(z.string()),
  terms: z.array(
    z.object({
      term: z.string(),
      explanation: z.string(),
    }),
  ),
  todos: z.array(z.string()),
  technicalCautions: z.array(z.string()),
  readingValueScore: z.number().min(1).max(5),
});
```

The prompt must explicitly require strict JSON output matching this schema and must instruct the model not to invent facts beyond the provided page content.

### Limited Mode

Limited mode is intentionally narrower.

- Use the summarizer for concise summary generation.
- Derive `summary30sec` and possibly `keyPoints` from summarizer output.
- Keep `CopilotResultSchema` valid by returning empty arrays for unsupported sections.
- Mark unsupported sections such as `technicalCautions`, `todos`, or `terms` in `unavailableSections` instead of fabricating low-confidence data.
- Show a visible limited mode label in the UI.

### Unavailable Mode

Unavailable mode returns a typed failure result with guidance.

- No analysis request should crash the panel.
- The snapshot section remains visible.
- The panel explains that Built-in AI is unavailable and points users to setup instructions in the README.

## Messaging Contract

All message payloads are validated with Zod at both boundaries where practical.

### Event Names

- `GET_PAGE_SNAPSHOT`
- `RUN_COPILOT_ANALYSIS`
- `AI_PROGRESS`
- `AI_RESULT`
- `AI_ERROR`

### Flow

1. Side panel requests the active tab from background.
2. Side panel asks background to send `GET_PAGE_SNAPSHOT`.
3. Background forwards the request to the content script.
4. Content script returns a validated page snapshot.
5. Side panel checks AI availability.
6. Side panel emits local progress state and, where needed, background-notified progress events for protocol consistency.
7. Side panel runs AI analysis and validates the result.
8. Side panel stores the result in history and renders it.

`RUN_COPILOT_ANALYSIS` remains part of the protocol to preserve the requested contract, but the actual AI execution authority stays in the side panel.

## State Management

Zustand is split into focused stores.

### `pageSnapshotStore`

- Current tab snapshot
- Extraction status
- Last fetch time

### `copilotAnalysisStore`

- Availability mode
- Model preparation state
- Progress state
- Result
- Error
- Limited mode reason

### `historyStore`

- Latest 20 records
- Search query
- Persisted load state

The stores should remain serializable except for temporary UI-only helpers.

## Storage Model

History is stored in `chrome.storage.local`.

Each record contains:

- `id`
- `url`
- `title`
- `summary`
- `createdAt`
- `readingValueScore`
- `siteType`

The storage layer trims older entries beyond 20 on every write. Search is in-memory over the stored history list after load.

## UI Design

The side panel favors fast scanning over decorative density.

### Main Sections

- Header
  - Extension name
  - Page title
  - URL
  - Site type
  - Estimated reading time
- Status banner
  - AI availability
  - Model preparation state
  - Setup guidance when unavailable
- Action row
  - `Analyze`
  - `Copy Markdown`
  - `Search History`
  - `Re-run`
- Result blocks
  - 30-second summary
  - Key points
  - Intended readers
  - Skippable sections
  - Term explanations
  - TODOs
  - Technical cautions
  - Reading value score
- Secondary blocks
  - Snapshot preview
  - History list
  - Limited mode note

### Visual Direction

- Simple, dense, and readable
- shadcn/ui primitives for layout consistency
- Tailwind CSS v4 for styling
- Clear light and dark themes
- No raw page HTML rendering
- Lucide icons only where they improve scanability

### Markdown Copy

The copy feature generates a markdown summary containing:

- Page title and URL
- Availability mode
- Summary sections that are present
- Reading value score
- Timestamp

Missing sections in limited mode are omitted rather than filled with placeholder text.

## Keyboard Shortcut and Auto-Open

The extension may register a keyboard shortcut for opening or focusing the panel. The exact default binding should be chosen to avoid collisions and documented in the README.

Auto-open is controlled by a user setting stored locally.

- Default is off.
- When enabled, background opens the side panel on tab activation or update only for normal web pages.
- Internal Chrome pages and unsupported URLs are ignored.

## Error Handling

Errors are explicit typed states, not generic strings.

- `PAGE_EXTRACTION_FAILED`
  - No suitable content root, empty content, or messaging failure
- `AI_UNAVAILABLE`
  - Built-in AI not supported or not enabled
- `MODEL_PREPARING`
  - Model download or preparation in progress
- `AI_ANALYSIS_FAILED`
  - AI invocation failure, invalid result, or schema validation failure

Each error state maps to a user-facing panel message with actionable language.

## Security and Privacy

- Never send page content off-device.
- Never request or store API keys.
- Never use remote inference.
- Never inject HTML from extracted content into the React tree.
- Render all analysis output as plain React text structures or markdown generated from local trusted data.
- Keep permissions limited to what MV3 and side panel behavior require.

## Tooling and Quality Gates

The project uses:

- `pnpm`
- `TypeScript` with `strict: true`
- `React 19`
- `Vite`
- `Tailwind CSS v4`
- `shadcn/ui`
- `Zod`
- `Zustand`
- `lucide-react`
- `react-markdown` or `markdown-to-jsx`
- `oxc`

Required scripts:

- `dev`
- `build`
- `lint`
- `format`
- `check`

`lint` uses `oxc` as the linting source of truth. `check` should run the main static validation path, including type checks and linting. The acceptance item that mentions Biome is treated as a formatting-quality requirement, not as a separate lint authority, unless implementation later chooses to add Biome explicitly.

## Validation Strategy

### Static Validation

- `pnpm build`
- TypeScript no-error build path
- `oxc` lint

### Automated Tests

Targeted tests should cover:

- Schema validation
- Site detection
- Text normalization
- Markdown formatter output
- History trimming behavior
- Limited mode result shaping

Tests should focus on pure functions and contracts rather than full browser automation for v1.

### Manual Validation

The extension must be manually checked on:

- A Zenn article page
- A Qiita article page
- A normal blog article
- A GitHub README page
- An environment where Built-in AI is unavailable

## Acceptance Criteria Mapping

1. `pnpm install`
   - Dependency graph is standard pnpm-only with no server requirement.
2. `pnpm build`
   - Vite-based build outputs a loadable extension bundle.
3. Chrome can load `dist`
   - Manifest, assets, side panel, background, and content script are bundled for MV3.
4. Zenn page works
   - Site-specific extraction for Zenn is present.
5. Qiita page works
   - Site-specific extraction for Qiita is present.
6. Generic blog works
   - Generic extractor fallback remains available.
7. GitHub README works
   - `.markdown-body` and README site type handling are present.
8. Unsupported AI environment does not crash
   - Unavailable mode is a first-class state.
9. Page content is not sent externally
   - No external AI usage exists in the design.
10. No TypeScript errors
   - Strict TypeScript and `check` path are required.
11. No lint errors
   - `oxc` lint is part of the required workflow.
12. `README.md` includes setup
   - README content requirements are part of implementation scope.

## Implementation Scope Boundaries

This design intentionally leaves out:

- Cross-device sync
- Highlight-to-explain interactions inside the page
- Multi-page history analytics
- Export to external note-taking services

Those can be added later without changing the core extraction and AI boundaries.

## Open Questions Resolved in This Spec

- Analysis trigger: manual only
- AI fallback: full -> limited -> unavailable
- Unsupported environment behavior: keep extraction and history working
- Optional features: included in v1
- Auto-open behavior: opt-in only

## Implementation Readiness

This project is ready for implementation planning as one scoped effort. The architecture, boundaries, fallback behavior, storage model, UI structure, and validation strategy are specific enough to plan without further decomposition.
