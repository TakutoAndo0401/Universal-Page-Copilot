import { fireEvent, waitFor } from "@testing-library/react";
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
		await import("./content-script");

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
		await import("./content-script");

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
			const frame = host?.shadowRoot?.querySelector("iframe");
			expect(frame).toBeTruthy();
			expect(
				frame?.contentDocument?.querySelector(
					'button[aria-label="Close Copilot"]',
				),
			).toBeTruthy();
		});
	});

	it("renders the overlay inside an iframe with its own 16px root font size", async () => {
		document.documentElement.style.fontSize = "10px";

		await import("./content-script");

		const listener = onMessageAddListener.mock.calls[0]?.[0];
		const sendResponse = vi.fn();
		listener(
			{ type: "OPEN_OVERLAY_AND_ANALYZE", payload: {} },
			{},
			sendResponse,
		);

		await waitFor(() => {
			const host = document.getElementById(
				"universal-page-copilot-overlay-root",
			);
			const frame = host?.shadowRoot?.querySelector("iframe");
			expect(frame?.contentDocument?.documentElement.style.fontSize).toBe(
				"16px",
			);
		});
	});

	it("keeps the page visible by limiting the iframe to the drawer", async () => {
		await import("./content-script");

		const listener = onMessageAddListener.mock.calls[0]?.[0];
		const sendResponse = vi.fn();
		listener(
			{ type: "OPEN_OVERLAY_AND_ANALYZE", payload: {} },
			{},
			sendResponse,
		);

		await waitFor(() => {
			const host = document.getElementById(
				"universal-page-copilot-overlay-root",
			);
			const shadowRoot = host?.shadowRoot;
			const frame = shadowRoot?.querySelector("iframe");
			expect(frame?.style.width).toBe("512px");
			expect(frame?.style.maxWidth).toBe("100vw");
			expect(frame?.style.left).toBe("");
			expect(frame?.style.right).toBe("0px");
			expect(
				shadowRoot?.querySelector("#universal-page-copilot-overlay-backdrop"),
			).toBeTruthy();
		});
	});

	it("only closes the overlay from the close button, not the backdrop", async () => {
		await import("./content-script");

		const listener = onMessageAddListener.mock.calls[0]?.[0];
		const sendResponse = vi.fn();
		listener(
			{ type: "OPEN_OVERLAY_AND_ANALYZE", payload: {} },
			{},
			sendResponse,
		);

		await waitFor(() => {
			const host = document.getElementById(
				"universal-page-copilot-overlay-root",
			);
			const frame = host?.shadowRoot?.querySelector("iframe");
			expect(
				frame?.contentDocument?.querySelector(
					'button[aria-label="Close Copilot"]',
				),
			).toBeTruthy();
		});

		const host = document.getElementById("universal-page-copilot-overlay-root");
		const backdrop = host?.shadowRoot?.querySelector(
			"#universal-page-copilot-overlay-backdrop",
		);
		expect(backdrop).toBeTruthy();

		fireEvent.click(backdrop as Element);

		expect(
			document.getElementById("universal-page-copilot-overlay-root"),
		).toBeTruthy();

		const closeButton = host?.shadowRoot
			?.querySelector("iframe")
			?.contentDocument?.querySelector('button[aria-label="Close Copilot"]');
		expect(closeButton).toBeTruthy();

		closeButton?.dispatchEvent(
			new MouseEvent("click", { bubbles: true, cancelable: true }),
		);

		await waitFor(() => {
			expect(
				document.getElementById("universal-page-copilot-overlay-root"),
			).toBeNull();
		});
	});
});
