export async function openSidePanelForTab(tabId: number) {
	if (!chrome.sidePanel?.open) {
		return;
	}

	await chrome.sidePanel.open({ tabId });
}
