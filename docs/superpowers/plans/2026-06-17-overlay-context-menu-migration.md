# Overlay Context Menu Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the side-panel-first interaction with a context-menu-driven page overlay that opens on the active page and starts analysis immediately.

**Architecture:** Keep the existing extraction, AI, and result rendering logic, but move the primary entrypoint into the content script. The background worker registers a context menu item and dispatches a new runtime message, while a content-script overlay host mounts the React UI inside a shadow root and reuses the existing copilot store.

**Tech Stack:** pnpm, TypeScript, React 19, Vite, Chrome Extension Manifest V3, Zustand, Zod, Vitest

## Global Constraints

- Use `pnpm`, not `npm`.
- Keep analysis local with Chrome Built-in AI only.
- Preserve existing behavior for page extraction, history, theming, and markdown copy.
- Do not break the current loadable extension bundle while adding the overlay path.
- Use `contextMenus` as the primary trigger and start analysis automatically when the overlay opens.
- Keep page CSS isolated from the copilot UI.
- Respect existing uncommitted workspace changes and avoid reverting them.

---

### Task 1: Add the new extension entrypoints and protocol

**Files:**
- Modify: `src/extension/manifest.ts`
- Modify: `src/extension/manifest.test.ts`
- Modify: `src/shared/types/messages.ts`
- Modify: `src/extension/background/index.ts`
- Modify: `src/extension/background/index.test.ts`

**Interfaces:**
- Consumes: current MV3 manifest and background bootstrap
- Produces:
  - `OPEN_OVERLAY_AND_ANALYZE` runtime message
  - context menu registration for the new entrypoint
  - background dispatch from context menu click to content script

- [ ] Add failing tests for the new permission, context menu registration, and runtime message dispatch.
- [ ] Run the targeted tests and verify they fail for the expected missing behavior.
- [ ] Implement the manifest, message schema, and background wiring with the smallest change set that satisfies the tests.
- [ ] Re-run the targeted tests until they pass.

### Task 2: Mount and control the page overlay from the content script

**Files:**
- Modify: `src/extension/content/index.ts`
- Create: `src/extension/content/index.test.ts`
- Create: `src/extension/content/overlay-host.tsx`

**Interfaces:**
- Consumes:
  - `extractPageSnapshot(doc: Document, href: string): PageSnapshot`
  - `OPEN_OVERLAY_AND_ANALYZE` runtime message
- Produces:
  - singleton overlay host creation
  - overlay open and close controls
  - automatic snapshot extraction before analysis starts

- [ ] Add failing content-script tests for message handling, singleton overlay creation, and close behavior.
- [ ] Run the focused tests and confirm they fail.
- [ ] Implement the overlay host with a shadow root and render lifecycle that reuses a single root across repeated opens.
- [ ] Re-run the focused tests until they pass.

### Task 3: Reuse the copilot UI for both side panel and overlay

**Files:**
- Modify: `src/pages/side-panel/ui/side-panel-page.tsx`
- Modify: `src/pages/side-panel/ui/side-panel-page.test.tsx`
- Modify: `src/features/run-copilot-analysis/model/use-copilot-store.ts`
- Modify: `src/app/styles/index.css`

**Interfaces:**
- Consumes: existing copilot store and widgets
- Produces:
  - configurable screen props for `initialSnapshot`, `autoAnalyze`, `showAutoOpenToggle`, and `onClose`
  - overlay drawer layout with backdrop and close affordance

- [ ] Add failing UI tests for automatic analysis startup and overlay-specific controls.
- [ ] Run the UI tests and verify they fail for the missing props and behavior.
- [ ] Implement the shared screen behavior with the minimum refactor needed for overlay support.
- [ ] Re-run the UI tests until they pass.

### Task 4: Update user-facing docs and run regression verification

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: implemented overlay workflow
- Produces: user documentation aligned with Arc-compatible overlay usage

- [ ] Update README usage, requirements, and limitations to describe the context-menu-driven overlay.
- [ ] Run the focused Vitest suite for manifest, background, content script, and UI.
- [ ] Run the full project verification command before claiming completion.
