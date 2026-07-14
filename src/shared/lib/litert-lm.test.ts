import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const litertMocks = vi.hoisted(() => ({
	loadLiteRtLm: vi.fn(),
	engineCreate: vi.fn(),
	getURL: vi.fn((path: string) => `chrome-extension://test/${path}`),
}));

vi.mock("@litert-lm/core", () => ({
	Engine: { create: litertMocks.engineCreate },
	loadLiteRtLm: litertMocks.loadLiteRtLm,
}));

function makeStream(messages: Array<Record<string, unknown>>) {
	return new ReadableStream({
		start(controller) {
			for (const message of messages) {
				controller.enqueue(message);
			}
			controller.close();
		},
	});
}

async function importAdapter() {
	vi.resetModules();
	return import("./litert-lm");
}

describe("LiteRT-LM adapter", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.stubGlobal("chrome", {
			runtime: { getURL: litertMocks.getURL },
		});
		vi.stubGlobal("navigator", { gpu: {} });
		litertMocks.loadLiteRtLm.mockResolvedValue({});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("reports unavailable when WebGPU is missing", async () => {
		vi.stubGlobal("navigator", {});
		const { checkLiteRtAvailability } = await importAdapter();

		expect(await checkLiteRtAvailability()).toEqual({
			mode: "unavailable",
			reason: "WebGPU is unavailable. LiteRT-LM requires WebGPU.",
			ready: false,
			needsDownload: false,
		});
		expect(litertMocks.loadLiteRtLm).not.toHaveBeenCalled();
	});

	it("reports unavailable when WebGPU cannot provide an adapter", async () => {
		vi.stubGlobal("navigator", {
			gpu: { requestAdapter: vi.fn().mockResolvedValue(null) },
		});
		const { checkLiteRtAvailability } = await importAdapter();

		expect((await checkLiteRtAvailability()).mode).toBe("unavailable");
	});

	it("fails fast instead of loading the runtime without WebGPU", async () => {
		vi.stubGlobal("navigator", {});
		const { promptWithLiteRt } = await importAdapter();

		await expect(promptWithLiteRt("first")).rejects.toThrow(
			"WebGPU is unavailable",
		);
		expect(litertMocks.loadLiteRtLm).not.toHaveBeenCalled();
	});

	it("routes page-context requests through the extension runtime", async () => {
		const sendMessage = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				value: {
					mode: "full",
					reason: "Remote WebGPU ready",
					ready: true,
					needsDownload: true,
				},
			})
			.mockResolvedValueOnce({ ok: true, value: "remote response" });
		const addListener = vi.fn();
		const removeListener = vi.fn();
		vi.stubGlobal("chrome", {
			runtime: {
				getURL: litertMocks.getURL,
				sendMessage,
				onMessage: { addListener, removeListener },
			},
		});
		const { checkLiteRtAvailability, promptWithLiteRt } = await importAdapter();

		expect(await checkLiteRtAvailability()).toMatchObject({ mode: "full" });
		expect(await promptWithLiteRt("remote prompt")).toBe("remote response");
		expect(sendMessage).toHaveBeenCalledTimes(2);
		expect(sendMessage).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				type: "LITERT_LM_REMOTE_REQUEST",
				kind: "availability",
			}),
		);
		expect(sendMessage).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				type: "LITERT_LM_REMOTE_REQUEST",
				kind: "prompt",
				prompt: "remote prompt",
			}),
		);
		expect(removeListener).toHaveBeenCalledTimes(2);
	});

	it("loads local Wasm once and streams Gemma responses", async () => {
		const conversation = {
			sendMessageStreaming: vi
				.fn()
				.mockReturnValueOnce(
					makeStream([
						{ role: "assistant", content: "hello " },
						{
							role: "assistant",
							content: [{ type: "text", text: "world" }],
						},
					]),
				)
				.mockReturnValueOnce(
					makeStream([{ role: "assistant", content: "second" }]),
				),
			delete: vi.fn(),
		};
		const engine = {
			createConversation: vi.fn().mockResolvedValue(conversation),
		};
		litertMocks.engineCreate.mockResolvedValue(engine);
		const { LITERT_LM_MODEL_URL, promptWithLiteRt } = await importAdapter();

		expect(
			await promptWithLiteRt("first", { systemPrompt: "Answer JSON." }),
		).toBe("hello world");
		expect(await promptWithLiteRt("second")).toBe("second");

		expect(litertMocks.loadLiteRtLm).toHaveBeenCalledTimes(1);
		expect(litertMocks.loadLiteRtLm).toHaveBeenCalledWith(
			"chrome-extension://test/wasm/litert-lm/",
		);
		expect(litertMocks.engineCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				model: LITERT_LM_MODEL_URL,
				mainExecutorSettings: { maxNumTokens: 4096 },
			}),
		);
		expect(engine.createConversation).toHaveBeenCalledWith({
			preface: {
				messages: [{ role: "system", content: "Answer JSON." }],
			},
		});
		expect(conversation.delete).toHaveBeenCalledTimes(2);
	});
});
