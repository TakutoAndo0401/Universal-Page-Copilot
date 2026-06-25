import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";

import { Providers } from "../../app/providers";
import overlayStyles from "../../app/styles/index.css?inline";
import { useCopilotStore } from "../../features/run-copilot-analysis/model/use-copilot-store";
import { SidePanelPage } from "../../pages/side-panel/ui/side-panel-page";
import type { PageSnapshot } from "../../shared/types/copilot";

export const OVERLAY_HOST_ID = "universal-page-copilot-overlay-root";
const OVERLAY_APP_ID = "universal-page-copilot-overlay-app";
const OVERLAY_FRAME_ID = "universal-page-copilot-overlay-frame";
const OVERLAY_BACKDROP_ID = "universal-page-copilot-overlay-backdrop";

let overlayRoot: Root | null = null;
let overlayHost: HTMLElement | null = null;
let overlayThemeRoot: HTMLElement | null = null;

function getFrameDocument(frame: HTMLIFrameElement): Document | null {
	if (frame.contentDocument) {
		return frame.contentDocument;
	}

	const fallbackDocument =
		frame.ownerDocument.implementation.createHTMLDocument(
			"Universal Page Copilot",
		);
	try {
		Object.defineProperty(frame, "contentDocument", {
			configurable: true,
			value: fallbackDocument,
		});
	} catch {
		return null;
	}
	return fallbackDocument;
}

function closeOverlay() {
	overlayRoot?.unmount();
	overlayRoot = null;
	overlayThemeRoot = null;
	useCopilotStore.getState().setThemeTarget(null);
	overlayHost?.remove();
	overlayHost = null;
}

function ensureOverlayHost(doc: Document) {
	if (overlayHost?.isConnected) {
		const frame = overlayHost.shadowRoot?.getElementById(
			OVERLAY_FRAME_ID,
		) as HTMLIFrameElement | null;
		const appRoot = frame?.contentDocument?.getElementById(OVERLAY_APP_ID);
		if (appRoot) {
			return { host: overlayHost, appRoot };
		}
	}

	const existingHost =
		doc.getElementById(OVERLAY_HOST_ID) ?? doc.createElement("div");
	existingHost.id = OVERLAY_HOST_ID;
	if (!existingHost.isConnected) {
		doc.body.append(existingHost);
	}

	const shadowRoot =
		existingHost.shadowRoot ?? existingHost.attachShadow({ mode: "open" });

	let backdrop = shadowRoot.getElementById(
		OVERLAY_BACKDROP_ID,
	) as HTMLButtonElement | null;
	if (!backdrop) {
		backdrop = doc.createElement("button");
		backdrop.id = OVERLAY_BACKDROP_ID;
		backdrop.type = "button";
		backdrop.ariaLabel = "Dismiss Copilot";
		backdrop.style.position = "fixed";
		backdrop.style.inset = "0";
		backdrop.style.border = "0";
		backdrop.style.padding = "0";
		backdrop.style.background = "rgba(15, 23, 42, 0.12)";
		backdrop.style.zIndex = "2147483646";
		backdrop.addEventListener("click", () => closeOverlay());
		shadowRoot.append(backdrop);
	}

	let frame = shadowRoot.getElementById(
		OVERLAY_FRAME_ID,
	) as HTMLIFrameElement | null;
	if (!frame) {
		frame = doc.createElement("iframe");
		frame.id = OVERLAY_FRAME_ID;
		frame.title = "Universal Page Copilot overlay";
		frame.style.position = "fixed";
		frame.style.top = "0";
		frame.style.right = "0";
		frame.style.bottom = "0";
		frame.style.width = "512px";
		frame.style.maxWidth = "100vw";
		frame.style.height = "100vh";
		frame.style.border = "0";
		frame.style.borderLeft = "1px solid rgba(0, 0, 0, 0.1)";
		frame.style.boxShadow = "0 24px 80px rgba(15, 23, 42, 0.24)";
		frame.style.zIndex = "2147483647";
		frame.style.colorScheme = "light dark";
		shadowRoot.append(frame);
	}

	const frameDocument = getFrameDocument(frame);
	if (!frameDocument) {
		throw new Error("Overlay iframe document is unavailable.");
	}

	if (!frameDocument.getElementById(OVERLAY_APP_ID)) {
		frameDocument.open();
		frameDocument.write(
			`<!doctype html><html><head></head><body><div id="${OVERLAY_APP_ID}"></div></body></html>`,
		);
		frameDocument.close();
		frameDocument.documentElement.style.fontSize = "16px";

		const styleElement = frameDocument.createElement("style");
		styleElement.textContent = overlayStyles;
		frameDocument.head.append(styleElement);
	}

	const appRoot = frameDocument.getElementById(OVERLAY_APP_ID);
	if (!appRoot) {
		throw new Error("Overlay app root is unavailable.");
	}

	overlayHost = existingHost;
	overlayRoot ??= createRoot(appRoot);
	return { host: existingHost, appRoot };
}

export function openOverlay(
	doc: Document,
	snapshot: PageSnapshot,
): HTMLElement {
	const { host } = ensureOverlayHost(doc);
	overlayRoot?.render(
		<StrictMode>
			<Providers>
				<div
					className="h-full"
					data-copilot-theme-root=""
					ref={(node) => {
						if (!node || overlayThemeRoot === node) {
							return;
						}

						overlayThemeRoot = node;
						useCopilotStore.getState().setThemeTarget(node);
						node.dataset.theme = useCopilotStore.getState().theme;
					}}
				>
					<SidePanelPage
						autoAnalyze
						initialSnapshot={snapshot}
						onClose={() => closeOverlay()}
						showAutoOpenToggle={false}
					/>
				</div>
			</Providers>
		</StrictMode>,
	);
	return host;
}
