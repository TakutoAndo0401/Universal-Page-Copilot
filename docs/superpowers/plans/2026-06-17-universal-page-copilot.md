# Universal Page Copilot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a loadable MV3 Chrome extension that extracts page content, analyzes it with Chrome Built-in AI when available, shows results in a side panel, and degrades safely when AI is unavailable.

**Architecture:** The extension uses a hybrid panel-driven architecture. A content script extracts normalized page snapshots, a background service worker handles tab and side panel orchestration, and the side panel React app owns AI availability checks, analysis execution, result rendering, and local history persistence.

**Tech Stack:** pnpm, TypeScript, React 19, Vite, Chrome Extension Manifest V3, Tailwind CSS v4, shadcn/ui, Zustand, Zod, lucide-react, react-markdown, oxc, Vitest

## Global Constraints

- Use `pnpm`, not `npm`.
- Use TypeScript with strict type checking.
- Use React 19 and Vite.
- Use Chrome Extension Manifest V3 with `activeTab`, `scripting`, `storage`, `sidePanel`, and `tabs` permissions.
- Use `<all_urls>` for `host_permissions`.
- Use Chrome Built-in AI or Gemini Nano only. No external AI API, API key, or server is allowed.
- Do not assume Summarizer API works in the service worker.
- Keep page extraction functional when AI is unavailable.
- Never inject extracted page HTML into the panel UI.
- Keep history limited to the latest 20 items in `chrome.storage.local`.
- The current workspace is not a Git repository, so commit steps are skipped unless the repository is initialized later.

---

### Task 1: Scaffold the extension app and toolchain

**Files:**
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Create: `tsconfig.json`
- Create: `tsconfig.node.json`
- Create: `vite.config.ts`
- Create: `oxlintrc.json`
- Create: `src/app/styles/index.css`
- Create: `public/.gitkeep`

**Interfaces:**
- Consumes: existing workspace root with `rulesync`
- Produces: installable dependency graph, Vite build configuration, strict TypeScript configuration, and global styling entrypoints

- [ ] **Step 1: Write the failing toolchain smoke test**

Create `src/shared/lib/smoke.test.ts` with:

```ts
import { describe, expect, it } from "vitest";

describe("workspace smoke test", () => {
  it("runs vitest in the extension workspace", () => {
    expect(true).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/shared/lib/smoke.test.ts`
Expected: FAIL with `expected true to be false`

- [ ] **Step 3: Add the project dependencies and baseline config**

Add runtime dependencies for React, Zustand, Zod, lucide-react, react-markdown, clsx, and tailwind-merge. Add dev dependencies for Vite, Vitest, TypeScript, `@types/chrome`, Tailwind CSS v4, PostCSS support if needed by the chosen Tailwind setup, and oxc tooling.

Create strict TypeScript config, Vite extension build config, and global CSS entrypoint.

- [ ] **Step 4: Make the smoke test pass**

Update the test to:

```ts
import { describe, expect, it } from "vitest";

describe("workspace smoke test", () => {
  it("runs vitest in the extension workspace", () => {
    expect(true).toBe(true);
  });
});
```

- [ ] **Step 5: Run the smoke test and install verification**

Run:
- `pnpm install`
- `pnpm vitest run src/shared/lib/smoke.test.ts`

Expected:
- install completes without npm usage
- Vitest reports `1 passed`

### Task 2: Implement shared types, schemas, and pure utilities

**Files:**
- Create: `src/shared/types/copilot.ts`
- Create: `src/shared/types/messages.ts`
- Create: `src/shared/lib/site-type.ts`
- Create: `src/shared/lib/text.ts`
- Create: `src/shared/lib/markdown.ts`
- Create: `src/shared/lib/time.ts`
- Create: `src/shared/lib/chrome.ts`
- Create: `src/shared/lib/site-type.test.ts`
- Create: `src/shared/lib/text.test.ts`
- Create: `src/shared/lib/markdown.test.ts`
- Create: `src/shared/lib/time.test.ts`

**Interfaces:**
- Consumes: Task 1 toolchain
- Produces:
  - `detectSiteType(url: string): SiteType`
  - `normalizePageText(input: string, maxLength?: number): string`
  - `estimateReadingMinutes(contentLength: number, charsPerMinute?: number): number`
  - `formatResultAsMarkdown(input: FormatMarkdownInput): string`
  - Zod schemas for page snapshots, messages, history, AI result envelope

- [ ] **Step 1: Write failing tests for site detection, text normalization, reading time, and markdown formatting**

Cover:
- Zenn, Qiita, GitHub README, GitHub PR, generic URL classification
- whitespace collapse and `16000` character truncation
- minimum 1 minute estimate for non-empty content
- markdown rendering omits unavailable sections in limited mode

- [ ] **Step 2: Run the focused tests to verify they fail**

Run:
- `pnpm vitest run src/shared/lib/site-type.test.ts`
- `pnpm vitest run src/shared/lib/text.test.ts`
- `pnpm vitest run src/shared/lib/time.test.ts`
- `pnpm vitest run src/shared/lib/markdown.test.ts`

Expected: FAIL because the utility modules do not exist yet

- [ ] **Step 3: Implement the shared schemas and utilities with minimal behavior**

Define:
- `CopilotResultSchema`
- `CopilotAnalysisEnvelopeSchema`
- `PageSnapshotSchema`
- message schemas for `GET_PAGE_SNAPSHOT`, `RUN_COPILOT_ANALYSIS`, `AI_PROGRESS`, `AI_RESULT`, `AI_ERROR`
- history record schema

Implement only the logic needed to satisfy the tests.

- [ ] **Step 4: Run the tests to verify they pass**

Run:
- `pnpm vitest run src/shared/lib/site-type.test.ts src/shared/lib/text.test.ts src/shared/lib/time.test.ts src/shared/lib/markdown.test.ts`

Expected: PASS

### Task 3: Build extractor logic and content script contract

**Files:**
- Create: `src/entities/page-snapshot/model/extractor.ts`
- Create: `src/entities/page-snapshot/model/extractor.test.ts`
- Create: `src/extension/content/index.ts`

**Interfaces:**
- Consumes:
  - `detectSiteType(url: string): SiteType`
  - `normalizePageText(input: string, maxLength?: number): string`
  - `estimateReadingMinutes(contentLength: number, charsPerMinute?: number): number`
  - message schemas from Task 2
- Produces:
  - `extractPageSnapshot(doc: Document, href: string): PageSnapshot`
  - content script listener that handles `GET_PAGE_SNAPSHOT`

- [ ] **Step 1: Write failing extractor tests with HTML fixtures**

Cover:
- selector priority
- excluded nodes removed from cloned subtree
- Zenn/Qiita/GitHub specific roots preferred
- fallback to body text

- [ ] **Step 2: Run extractor tests to verify they fail**

Run: `pnpm vitest run src/entities/page-snapshot/model/extractor.test.ts`
Expected: FAIL because extractor implementation does not exist yet

- [ ] **Step 3: Implement `extractPageSnapshot()` and the content script message handler**

Keep DOM access read-only and return Zod-validated snapshots.

- [ ] **Step 4: Re-run the extractor test**

Run: `pnpm vitest run src/entities/page-snapshot/model/extractor.test.ts`
Expected: PASS

### Task 4: Implement Built-in AI availability and analysis envelope

**Files:**
- Create: `src/shared/lib/ai.ts`
- Create: `src/shared/lib/ai.test.ts`

**Interfaces:**
- Consumes:
  - `CopilotResultSchema`
  - `CopilotAnalysisEnvelopeSchema`
  - `PageSnapshot`
- Produces:
  - `checkBuiltInAIAvailability(): Promise<AiAvailability>`
  - `runCopilotAnalysis(snapshot: PageSnapshot, onProgress?: ProgressHandler): Promise<CopilotAnalysisEnvelope>`
  - helper functions for summarizer and language model paths

- [ ] **Step 1: Write failing tests around unavailable, limited, and full modes**

Mock global `LanguageModel`, `Summarizer`, and `navigator.userActivation` states to verify:
- unavailable mode returns a warning and empty unavailable sections list only when nothing is supported
- limited mode returns empty arrays for unsupported sections and populates `unavailableSections`
- full mode validates generated JSON against Zod

- [ ] **Step 2: Run the AI tests to verify they fail**

Run: `pnpm vitest run src/shared/lib/ai.test.ts`
Expected: FAIL because `ai.ts` does not exist

- [ ] **Step 3: Implement AI helpers with user-activation-safe creation and download progress callbacks**

Use official Chrome patterns:
- `LanguageModel.availability()` then `LanguageModel.create({ monitor })`
- `Summarizer.availability()` then `Summarizer.create({ monitor })`

Return typed progress phases instead of raw browser events.

- [ ] **Step 4: Run the AI tests**

Run: `pnpm vitest run src/shared/lib/ai.test.ts`
Expected: PASS

### Task 5: Add storage, stores, and feature logic

**Files:**
- Create: `src/entities/history/model/history-storage.ts`
- Create: `src/entities/history/model/history-storage.test.ts`
- Create: `src/features/run-copilot-analysis/model/use-copilot-store.ts`
- Create: `src/features/search-history/model/use-history-search.ts`
- Create: `src/features/copy-markdown/model/copy-markdown.ts`

**Interfaces:**
- Consumes:
  - schemas and utilities from Tasks 2 and 4
- Produces:
  - `loadHistory(): Promise<HistoryRecord[]>`
  - `saveHistoryRecord(record: HistoryRecord): Promise<HistoryRecord[]>`
  - Zustand stores for snapshot and analysis state
  - `copyAnalysisMarkdown(...)`

- [ ] **Step 1: Write failing tests for history trimming and markdown copy payload**

Cover:
- history trimmed to 20 records
- newest record retained first
- copy output includes title, URL, score, and visible sections only

- [ ] **Step 2: Run the tests to verify they fail**

Run:
- `pnpm vitest run src/entities/history/model/history-storage.test.ts`
- `pnpm vitest run src/shared/lib/markdown.test.ts`

Expected: FAIL for the new storage module

- [ ] **Step 3: Implement storage and feature-layer helpers**

Use `chrome.storage.local` when available and an in-memory fallback in tests.

- [ ] **Step 4: Re-run the tests**

Run: `pnpm vitest run src/entities/history/model/history-storage.test.ts src/shared/lib/markdown.test.ts`
Expected: PASS

### Task 6: Build the side panel UI and background wiring

**Files:**
- Create: `src/app/providers.tsx`
- Create: `src/app/side-panel.tsx`
- Create: `src/pages/side-panel/ui/side-panel-page.tsx`
- Create: `src/widgets/page-snapshot-summary/ui/page-snapshot-summary.tsx`
- Create: `src/widgets/availability-banner/ui/availability-banner.tsx`
- Create: `src/widgets/analysis-result/ui/analysis-result.tsx`
- Create: `src/widgets/history-list/ui/history-list.tsx`
- Create: `src/shared/ui/button.tsx`
- Create: `src/shared/ui/card.tsx`
- Create: `src/shared/ui/badge.tsx`
- Create: `src/shared/ui/input.tsx`
- Create: `src/shared/ui/scroll-area.tsx`
- Create: `src/extension/background/index.ts`
- Create: `src/extension/background/open-side-panel.ts`
- Create: `src/extension/side-panel/index.html`

**Interfaces:**
- Consumes:
  - extractor contract from Task 3
  - AI envelope and stores from Tasks 4 and 5
- Produces:
  - mountable side panel React app
  - background runtime listeners for tab routing, side panel behavior, and optional auto-open

- [ ] **Step 1: Write a failing component integration test for the panel shell**

Cover:
- unavailable mode banner renders setup guidance
- analyze button is shown
- history search input filters visible records

- [ ] **Step 2: Run the panel test to verify it fails**

Run: `pnpm vitest run src/pages/side-panel/ui/side-panel-page.test.tsx`
Expected: FAIL because the page and widgets do not exist yet

- [ ] **Step 3: Implement the React side panel and background listeners**

Include:
- action click side panel behavior
- command listener for keyboard shortcut open
- safe tab checks before `chrome.sidePanel.open()`
- background relay for `GET_PAGE_SNAPSHOT`

- [ ] **Step 4: Re-run the panel test**

Run: `pnpm vitest run src/pages/side-panel/ui/side-panel-page.test.tsx`
Expected: PASS

### Task 7: Finalize manifest, assets, scripts, and README

**Files:**
- Create: `manifest.config.ts`
- Create: `README.md`
- Modify: `package.json`
- Create: `src/extension/manifest.ts`

**Interfaces:**
- Consumes: all prior tasks
- Produces:
  - buildable MV3 manifest
  - documented setup and usage flow
  - `dev`, `build`, `lint`, `format`, `check` scripts

- [ ] **Step 1: Write a failing manifest test or build smoke assertion**

Create a build-focused test that checks the generated manifest includes:
- required permissions
- `<all_urls>`
- `side_panel.default_path`
- background service worker
- content script registration

- [ ] **Step 2: Run the build smoke assertion to verify it fails**

Run: `pnpm vitest run src/extension/manifest.test.ts`
Expected: FAIL because manifest generation is missing

- [ ] **Step 3: Implement manifest generation, scripts, and README**

README must include:
- required Chrome version
- how to enable Built-in AI / Gemini Nano
- initial model download note
- supported sites
- development flow
- build flow
- how to load the unpacked extension
- known limitations

- [ ] **Step 4: Run the manifest smoke test**

Run: `pnpm vitest run src/extension/manifest.test.ts`
Expected: PASS

### Task 8: Full verification

**Files:**
- Modify: any files needed to fix issues found during verification

**Interfaces:**
- Consumes: completed implementation
- Produces: verified build, lint, tests, and ready-to-load `dist`

- [ ] **Step 1: Run the full automated verification**

Run:
- `pnpm vitest run`
- `pnpm lint`
- `pnpm check`
- `pnpm build`

Expected:
- tests pass
- lint passes
- type checks pass
- build produces `dist`

- [ ] **Step 2: Perform manual extension verification**

Manually verify in Chrome:
- Zenn article
- Qiita article
- generic blog page
- GitHub README
- unsupported AI environment

Expected:
- extraction works
- panel renders
- AI failure is non-fatal
- history persists

- [ ] **Step 3: Document any remaining limitations**

If manual verification reveals environment-specific limits, add them to `README.md` under known limitations.
