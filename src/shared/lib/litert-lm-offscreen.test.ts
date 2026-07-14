import { beforeEach, describe, expect, it, vi } from "vitest";

const localMocks = vi.hoisted(() => ({
	checkLiteRtAvailabilityLocal: vi.fn(),
	promptWithLiteRtLocal: vi.fn(),
}));

vi.mock("./litert-lm", () => localMocks);

import { registerLiteRtOffscreenHandler } from "./litert-lm-offscreen";

const addListener = vi.fn();
const sendMessage = vi.fn().mockResolvedValue(undefined);

describe("LiteRT-LM offscreen handler", () => {
	beforeEach(() => {
		vi.resetModules();
		vi.clearAllMocks();
		vi.stubGlobal("chrome", {
			runtime: {
				onMessage: { addListener },
				sendMessage,
			},
		});
		localMocks.checkLiteRtAvailabilityLocal.mockResolvedValue({
			mode: "full",
			reason: "ready",
			ready: true,
			needsDownload: true,
		});
	});

	it("responds to targeted availability requests", async () => {
		registerLiteRtOffscreenHandler();
		const listener = addListener.mock.calls[0]?.[0];
		const sendResponse = vi.fn();

		expect(
			listener(
				{ type: "LITERT_LM_REMOTE_REQUEST", kind: "availability" },
				{},
				sendResponse,
			),
		).toBe(false);
		expect(
			listener(
				{
					type: "LITERT_LM_REMOTE_REQUEST",
					target: "litert-lm-offscreen",
					kind: "availability",
				},
				{},
				sendResponse,
			),
		).toBe(true);

		await vi.waitFor(() =>
			expect(sendResponse).toHaveBeenCalledWith({
				ok: true,
				value: expect.objectContaining({ mode: "full" }),
			}),
		);
	});
});
