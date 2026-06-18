import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const onMessageAddListener = vi.fn();

function createChromeMock() {
	return {
		runtime: {
			onMessage: {
				addListener: onMessageAddListener,
			},
		},
	};
}

describe("content script runtime messages", () => {
	beforeEach(() => {
		vi.resetModules();
		vi.clearAllMocks();
		document.documentElement.innerHTML =
			"<html><head><title>Example</title></head><body><main><article><h1>Doc</h1><p>Body copy</p></article></main></body></html>";
		vi.stubGlobal("chrome", createChromeMock());
	});

	it("returns a page snapshot for GET_PAGE_SNAPSHOT", async () => {
		await import("./index");

		const listener = onMessageAddListener.mock.calls[0]?.[0];
		expect(listener).toBeTypeOf("function");

		const sendResponse = vi.fn();
		const handled = listener(
			{ type: "GET_PAGE_SNAPSHOT", payload: {} },
			{},
			sendResponse,
		);

		expect(handled).toBe(true);
		expect(sendResponse).toHaveBeenCalledWith(
			expect.objectContaining({
				title: "Example",
				siteType: "generic",
			}),
		);
	});

	it("creates a singleton overlay host for OPEN_OVERLAY_AND_ANALYZE", async () => {
		await import("./index");

		const listener = onMessageAddListener.mock.calls[0]?.[0];
		expect(listener).toBeTypeOf("function");
		const sendResponse = vi.fn();

		const firstHandled = listener(
			{ type: "OPEN_OVERLAY_AND_ANALYZE", payload: {} },
			{},
			sendResponse,
		);
		const secondHandled = listener(
			{ type: "OPEN_OVERLAY_AND_ANALYZE", payload: {} },
			{},
			sendResponse,
		);

		expect(firstHandled).toBe(true);
		expect(secondHandled).toBe(true);
		expect(sendResponse).toHaveBeenCalledWith({ ok: true });
		expect(
			document.querySelectorAll("#universal-page-copilot-overlay-root"),
		).toHaveLength(1);
		await waitFor(() => {
			const host = document.getElementById(
				"universal-page-copilot-overlay-root",
			);
			expect(
				host?.shadowRoot?.querySelector('button[aria-label="Close Copilot"]'),
			).toBeTruthy();
		});
	});
});
