import { beforeEach, describe, expect, it, vi } from "vitest";

const setPanelBehavior = vi.fn().mockResolvedValue(undefined);
const setOptions = vi.fn().mockResolvedValue(undefined);
const actionClickedAddListener = vi.fn();
const onInstalledAddListener = vi.fn();
const onStartupAddListener = vi.fn();
const onCommandAddListener = vi.fn();
const onActivatedAddListener = vi.fn();
const onUpdatedAddListener = vi.fn();
const onMessageAddListener = vi.fn();

function createChromeMock() {
	return {
		sidePanel: {
			setPanelBehavior,
			setOptions,
			open: vi.fn().mockResolvedValue(undefined),
		},
		action: {
			onClicked: {
				addListener: actionClickedAddListener,
			},
		},
		runtime: {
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
			get: vi.fn().mockResolvedValue({ id: 1, url: "https://zenn.dev/foo" }),
			sendMessage: vi.fn(),
		},
		storage: {
			local: {
				get: vi.fn().mockResolvedValue({}),
				set: vi.fn().mockResolvedValue(undefined),
			},
		},
	};
}

describe("background bootstrap", () => {
	beforeEach(() => {
		vi.resetModules();
		vi.clearAllMocks();
		vi.stubGlobal("chrome", createChromeMock());
	});

	it("configures action click behavior on startup", async () => {
		await import("./index");

		expect(setPanelBehavior).toHaveBeenCalledWith({
			openPanelOnActionClick: true,
		});
	});

	it("registers a fallback action click listener", async () => {
		await import("./index");

		expect(actionClickedAddListener).toHaveBeenCalledTimes(1);
	});

	it("enables the global side panel path on startup", async () => {
		await import("./index");

		expect(setOptions).toHaveBeenCalledWith({
			enabled: true,
			path: "src/extension/side-panel/index.html",
		});
	});
});
