import { StrictMode } from "react";
import { type Root, createRoot } from "react-dom/client";

import { Providers } from "../../app/providers";
import overlayStyles from "../../app/styles/index.css?inline";
import { useCopilotStore } from "../../features/run-copilot-analysis/model/use-copilot-store";
import { SidePanelPage } from "../../pages/side-panel/ui/side-panel-page";
import type { PageSnapshot } from "../../shared/types/copilot";

export const OVERLAY_HOST_ID = "universal-page-copilot-overlay-root";
const OVERLAY_APP_ID = "universal-page-copilot-overlay-app";

let overlayRoot: Root | null = null;
let overlayHost: HTMLElement | null = null;
let overlayThemeRoot: HTMLElement | null = null;

function closeOverlay() {
	overlayRoot?.unmount();
	overlayRoot = null;
	overlayThemeRoot = null;
	useCopilotStore.getState().setThemeTarget(null);
	overlayHost?.remove();
	overlayHost = null;
}

function OverlayShell({
	snapshot,
}: {
	snapshot: PageSnapshot;
}) {
	return (
		<div className="fixed inset-0 z-[2147483647]">
			<button
				aria-label="Dismiss Copilot"
				className="absolute inset-0 border-0 bg-black/30 p-0"
				onClick={() => closeOverlay()}
				type="button"
			/>
			<div className="absolute inset-y-0 right-0 w-[min(32rem,100vw)] max-w-full border-l border-black/10 shadow-2xl">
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
			</div>
		</div>
	);
}

function ensureOverlayHost(doc: Document) {
	if (overlayHost?.isConnected) {
		const appRoot = overlayHost.shadowRoot?.getElementById(OVERLAY_APP_ID);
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
	if (!shadowRoot.querySelector("style")) {
		const styleElement = doc.createElement("style");
		styleElement.textContent = overlayStyles;
		shadowRoot.append(styleElement);
	}

	let appRoot = shadowRoot.getElementById(OVERLAY_APP_ID);
	if (!appRoot) {
		appRoot = doc.createElement("div");
		appRoot.id = OVERLAY_APP_ID;
		shadowRoot.append(appRoot);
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
				<OverlayShell snapshot={snapshot} />
			</Providers>
		</StrictMode>,
	);
	return host;
}
