import { beforeEach, describe, expect, it, vi } from "vitest";

const setPanelBehavior = vi.fn().mockResolvedValue(undefined);
const setOptions = vi.fn().mockResolvedValue(undefined);
const open = vi.fn().mockResolvedValue(undefined);
const contextMenusCreate = vi.fn();
const contextMenusRemoveAll = vi.fn((callback?: () => void) => callback?.());
const actionClickedAddListener = vi.fn();
const contextMenusClickedAddListener = vi.fn();
const onInstalledAddListener = vi.fn();
const onStartupAddListener = vi.fn();
const onCommandAddListener = vi.fn();
const onActivatedAddListener = vi.fn();
const onUpdatedAddListener = vi.fn();
const onMessageAddListener = vi.fn();
const runtimeSendMessage = vi.fn();
const offscreenHasDocument = vi.fn().mockResolvedValue(true);
const offscreenCreateDocument = vi.fn().mockResolvedValue(undefined);
const storageGet = vi.fn().mockResolvedValue({});
const storageSet = vi.fn().mockResolvedValue(undefined);
const tabsGet = vi
	.fn()
	.mockResolvedValue({ id: 1, url: "https://zenn.dev/foo" });
const tabsSendMessage = vi.fn();

function createChromeMock() {
	return {
		contextMenus: {
			create: contextMenusCreate,
			removeAll: contextMenusRemoveAll,
			onClicked: {
				addListener: contextMenusClickedAddListener,
			},
		},
		sidePanel: {
			setPanelBehavior,
			setOptions,
			open,
		},
		action: {
			onClicked: {
				addListener: actionClickedAddListener,
			},
		},
		runtime: {
			getURL: vi.fn((path: string) => `chrome-extension://test/${path}`),
			sendMessage: runtimeSendMessage,
			onInstalled: {
				addListener: onInstalledAddListener,
			},
			onStartup: {
				addListener: onStartupAddListener,
			},
			onMessage: {
				addListener: onMessageAddListener,
			},
		},
		offscreen: {
			hasDocument: offscreenHasDocument,
			createDocument: offscreenCreateDocument,
		},
		commands: {
			onCommand: {
				addListener: onCommandAddListener,
			},
		},
		tabs: {
			onActivated: {
				addListener: onActivatedAddListener,
			},
			onUpdated: {
				addListener: onUpdatedAddListener,
			},
			query: vi.fn().mockResolvedValue([{ id: 1 }]),
			get: tabsGet,
			sendMessage: tabsSendMessage,
		},
		storage: {
			local: {
				get: storageGet,
				set: storageSet,
			},
		},
	};
}

describe("background bootstrap", () => {
	beforeEach(() => {
		vi.resetModules();
		vi.clearAllMocks();
		storageGet.mockResolvedValue({});
		tabsGet.mockResolvedValue({ id: 1, url: "https://zenn.dev/foo" });
		runtimeSendMessage.mockReset();
		offscreenHasDocument.mockResolvedValue(true);
		offscreenCreateDocument.mockResolvedValue(undefined);
		vi.stubGlobal("chrome", createChromeMock());
	});

	it("configures action click behavior on startup", async () => {
		await import("./service-worker");

		expect(setPanelBehavior).toHaveBeenCalledWith({
			openPanelOnActionClick: true,
		});
	});

	it("registers a fallback action click listener", async () => {
		await import("./service-worker");

		expect(actionClickedAddListener).toHaveBeenCalledTimes(1);
	});

	it("enables the global side panel path on startup", async () => {
		await import("./service-worker");

		expect(setOptions).toHaveBeenCalledWith({
			enabled: true,
			path: "src/extension/side-panel/index.html",
		});
	});

	it("does not call sidePanel.open from tab activation when auto-open is enabled", async () => {
		storageGet.mockResolvedValue({ "settings:autoOpen": true });
		await import("./service-worker");

		const listener = onActivatedAddListener.mock.calls[0]?.[0];
		expect(listener).toBeTypeOf("function");

		await listener({ tabId: 7 });

		expect(open).not.toHaveBeenCalled();
		expect(setOptions).toHaveBeenCalledWith({
			tabId: 7,
			enabled: true,
			path: "src/extension/side-panel/index.html",
		});
	});

	it("registers a page analysis context menu on install", async () => {
		await import("./service-worker");

		const listener = onInstalledAddListener.mock.calls[0]?.[0];
		expect(listener).toBeTypeOf("function");

		await listener();

		expect(contextMenusRemoveAll).toHaveBeenCalledTimes(1);
		expect(contextMenusCreate).toHaveBeenCalledWith({
			id: "analyze-this-page",
			title: "Analyze this page",
			contexts: ["page"],
		});
	});

	it("sends an overlay-open message when the context menu item is clicked", async () => {
		await import("./service-worker");

		const listener = contextMenusClickedAddListener.mock.calls[0]?.[0];
		expect(listener).toBeTypeOf("function");

		await listener({ menuItemId: "analyze-this-page" }, { id: 7 });

		expect(tabsSendMessage).toHaveBeenCalledWith(7, {
			type: "OPEN_OVERLAY_AND_ANALYZE",
			payload: {},
		});
	});

	it("ignores tabs without a content script when the context menu item is clicked", async () => {
		tabsSendMessage.mockRejectedValueOnce(
			new Error(
				"Could not establish connection. Receiving end does not exist.",
			),
		);
		await import("./service-worker");

		const listener = contextMenusClickedAddListener.mock.calls[0]?.[0];
		expect(listener).toBeTypeOf("function");

		await expect(
			listener({ menuItemId: "analyze-this-page" }, { id: 7 }),
		).resolves.toBeUndefined();

		expect(tabsSendMessage).toHaveBeenCalledWith(7, {
			type: "OPEN_OVERLAY_AND_ANALYZE",
			payload: {},
		});
	});

	it("routes LiteRT-LM requests through the offscreen extension context", async () => {
		runtimeSendMessage.mockResolvedValueOnce({
			ok: true,
			value: {
				mode: "full",
				reason: "ready",
				ready: true,
				needsDownload: true,
			},
		});
		await import("./service-worker");

		const listener = onMessageAddListener.mock.calls[0]?.[0];
		const sendResponse = vi.fn();
		const handled = listener(
			{
				type: "LITERT_LM_REMOTE_REQUEST",
				kind: "availability",
				requestId: "request-1",
			},
			{ id: "test-extension" },
			sendResponse,
		);

		expect(handled).toBe(true);
		await vi.waitFor(() =>
			expect(sendResponse).toHaveBeenCalledWith(
				expect.objectContaining({
					ok: true,
					value: {
						mode: "full",
						reason: "ready",
						ready: true,
						needsDownload: true,
					},
				}),
			),
		);
		expect(offscreenHasDocument).toHaveBeenCalledOnce();
		expect(runtimeSendMessage).toHaveBeenCalledWith({
			type: "LITERT_LM_REMOTE_REQUEST",
			kind: "availability",
			requestId: "request-1",
			target: "litert-lm-offscreen",
		});
	});
});
