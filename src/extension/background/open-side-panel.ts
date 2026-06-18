export const SIDE_PANEL_PATH = "src/extension/side-panel/index.html";

export async function openSidePanelForTab(tabId: number) {
	if (!chrome.sidePanel?.open) {
		return;
	}

	await chrome.sidePanel.open({ tabId });
}

export async function setSidePanelOptionsForTab(
	tabId: number,
	enabled: boolean,
) {
	if (!chrome.sidePanel?.setOptions) {
		return;
	}

	await chrome.sidePanel.setOptions({
		tabId,
		path: SIDE_PANEL_PATH,
		enabled,
	});
}
