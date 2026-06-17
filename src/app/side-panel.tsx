import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { SidePanelPage } from "../pages/side-panel/ui/side-panel-page";
import { Providers } from "./providers";
import "./styles/index.css";

const rootElement = document.getElementById("root");

if (rootElement) {
	createRoot(rootElement).render(
		<StrictMode>
			<Providers>
				<SidePanelPage />
			</Providers>
		</StrictMode>,
	);
}
