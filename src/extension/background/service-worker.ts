import {
	AUTO_OPEN_STORAGE_KEY,
	getFromStorage,
	setInStorage,
} from "../../shared/lib/chrome";
import {
	LITERT_LM_OFFSCREEN_TARGET,
	LITERT_LM_REMOTE_REQUEST,
} from "../../shared/lib/litert-lm-remote";
import {
	GetAutoOpenMessageSchema,
	GetPageSnapshotMessageSchema,
	SetAutoOpenMessageSchema,
} from "../../shared/types/messages";
import {
	openSidePanelForTab,
	SIDE_PANEL_PATH,
	setSidePanelOptionsForTab,
} from "./open-side-panel";

const ANALYZE_PAGE_MENU_ID = "analyze-this-page";
const LITERT_LM_OFFSCREEN_PATH =
	"src/extension/side-panel/index.html?offscreen=litert-lm";

let offscreenCreation: Promise<void> | undefined;

async function hasLiteRtOffscreenDocument(): Promise<boolean> {
	if (chrome.offscreen.hasDocument) {
		return chrome.offscreen.hasDocument();
	}

	if (chrome.runtime.getContexts) {
		const contexts = await chrome.runtime.getContexts({
			contextTypes: ["OFFSCREEN_DOCUMENT"],
			documentUrls: [chrome.runtime.getURL(LITERT_LM_OFFSCREEN_PATH)],
		});
		return contexts.length > 0;
	}

	return false;
}

async function ensureLiteRtOffscreenDocument(): Promise<void> {
	if (await hasLiteRtOffscreenDocument()) {
		return;
	}

	offscreenCreation ??= chrome.offscreen.createDocument({
		url: LITERT_LM_OFFSCREEN_PATH,
		reasons: ["WORKERS"],
		justification:
			"Run LiteRT-LM inference in the extension origin so model downloads do not inherit the page origin.",
	});

	try {
		await offscreenCreation;
	} finally {
		offscreenCreation = undefined;
	}
}

function serializeBackgroundError(error: unknown) {
	return {
		ok: false,
		error: {
			name: error instanceof Error ? error.name : "Error",
			message: error instanceof Error ? error.message : String(error),
		},
	};
}

function enableActionClickOpen() {
	chrome.sidePanel
		.setPanelBehavior({ openPanelOnActionClick: true })
		.catch(() => undefined);
}

function ensureGlobalSidePanelPath() {
	chrome.sidePanel
		.setOptions({
			enabled: true,
			path: SIDE_PANEL_PATH,
		})
		.catch(() => undefined);
}

async function resolveTabId(tabId?: number): Promise<number | null> {
	if (tabId) {
		return tabId;
	}

	const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
	return tab?.id ?? null;
}

async function syncAutoOpenForTab(tabId?: number, autoOpenEnabled?: boolean) {
	if (!tabId) {
		return;
	}

	const enabled =
		autoOpenEnabled ??
		(await getFromStorage<boolean>(AUTO_OPEN_STORAGE_KEY, false));
	if (!enabled) {
		return;
	}

	const tab = await chrome.tabs.get(tabId);
	await setSidePanelOptionsForTab(tabId, tab.url?.startsWith("http") ?? false);
}

async function registerContextMenu() {
	if (!chrome.contextMenus?.create || !chrome.contextMenus?.removeAll) {
		return;
	}

	await new Promise<void>((resolve) => {
		chrome.contextMenus.removeAll(() => resolve());
	});

	chrome.contextMenus.create({
		id: ANALYZE_PAGE_MENU_ID,
		title: "Analyze this page",
		contexts: ["page"],
	});
}

function isMissingContentScriptError(error: unknown): boolean {
	return (
		error instanceof Error &&
		error.message.includes("Receiving end does not exist")
	);
}

async function sendOverlayOpenMessage(tabId: number) {
	try {
		await chrome.tabs.sendMessage(tabId, {
			type: "OPEN_OVERLAY_AND_ANALYZE",
			payload: {},
		});
	} catch (error) {
		if (!isMissingContentScriptError(error)) {
			throw error;
		}
	}
}

chrome.runtime.onInstalled.addListener(async () => {
	enableActionClickOpen();
	ensureGlobalSidePanelPath();
	await registerContextMenu();
});

chrome.runtime.onStartup.addListener(async () => {
	enableActionClickOpen();
	ensureGlobalSidePanelPath();
	await registerContextMenu();
});

chrome.action.onClicked.addListener(async (tab) => {
	if (typeof tab.id !== "number") {
		return;
	}

	await openSidePanelForTab(tab.id);
});

enableActionClickOpen();
ensureGlobalSidePanelPath();

chrome.commands.onCommand.addListener(async (command) => {
	if (command !== "open-copilot-panel") {
		return;
	}

	const tabId = await resolveTabId();
	if (tabId) {
		await openSidePanelForTab(tabId);
	}
});

chrome.contextMenus?.onClicked.addListener(async (info, tab) => {
	if (info.menuItemId !== ANALYZE_PAGE_MENU_ID || typeof tab?.id !== "number") {
		return;
	}

	await sendOverlayOpenMessage(tab.id);
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
	await syncAutoOpenForTab(tabId);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
	if (changeInfo.status === "complete") {
		await syncAutoOpenForTab(tabId);
	}
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
	if (
		message?.type === LITERT_LM_REMOTE_REQUEST &&
		message?.target !== LITERT_LM_OFFSCREEN_TARGET
	) {
		ensureLiteRtOffscreenDocument()
			.then(() =>
				chrome.runtime.sendMessage({
					...message,
					target: LITERT_LM_OFFSCREEN_TARGET,
				}),
			)
			.then((response) => sendResponse(response))
			.catch((error) => sendResponse(serializeBackgroundError(error)));
		return true;
	}

	if (
		message?.type === LITERT_LM_REMOTE_REQUEST ||
		message?.type === "LITERT_LM_PROGRESS"
	) {
		return false;
	}

	const getSnapshot = GetPageSnapshotMessageSchema.safeParse(message);
	if (getSnapshot.success) {
		resolveTabId(getSnapshot.data.payload.tabId)
			.then(async (tabId) => {
				if (!tabId) {
					throw new Error("No active tab available.");
				}

				const snapshot = await chrome.tabs.sendMessage(tabId, getSnapshot.data);
				sendResponse(snapshot);
			})
			.catch((error) =>
				sendResponse({
					code: "PAGE_EXTRACTION_FAILED",
					message:
						error instanceof Error
							? error.message
							: "Failed to capture page snapshot",
				}),
			);
		return true;
	}

	const setAutoOpen = SetAutoOpenMessageSchema.safeParse(message);
	if (setAutoOpen.success) {
		setInStorage(AUTO_OPEN_STORAGE_KEY, setAutoOpen.data.payload.enabled)
			.then(async () => {
				if (sender.tab?.id) {
					await syncAutoOpenForTab(
						sender.tab.id,
						setAutoOpen.data.payload.enabled,
					);
				}
				sendResponse({ enabled: setAutoOpen.data.payload.enabled });
			})
			.catch((error) => sendResponse({ error: String(error) }));
		return true;
	}

	const getAutoOpen = GetAutoOpenMessageSchema.safeParse(message);
	if (getAutoOpen.success) {
		getFromStorage<boolean>(AUTO_OPEN_STORAGE_KEY, false)
			.then((enabled) => sendResponse({ enabled }))
			.catch((error) => sendResponse({ error: String(error) }));
		return true;
	}

	return false;
});
