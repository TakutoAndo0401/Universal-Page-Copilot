import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { SidePanelPage } from "../pages/side-panel/ui/side-panel-page";
import { registerLiteRtOffscreenHandler } from "../shared/lib/litert-lm-offscreen";
import { Providers } from "./providers";
import "./styles/index.css";

const rootElement = document.getElementById("root");
const isLiteRtOffscreen =
	new URLSearchParams(window.location.search).get("offscreen") === "litert-lm";

if (isLiteRtOffscreen) {
	registerLiteRtOffscreenHandler();
} else if (rootElement) {
	createRoot(rootElement).render(
		<StrictMode>
			<Providers>
				<SidePanelPage />
			</Providers>
		</StrictMode>,
	);
}
