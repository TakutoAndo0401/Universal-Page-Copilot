import { Engine, loadLiteRtLm } from "@litert-lm/core";

import {
	type AiAvailability,
	AiAvailabilitySchema,
	type AiProgress,
} from "../types/copilot";
import {
	LITERT_LM_PROGRESS,
	LITERT_LM_REMOTE_REQUEST,
	type LiteRtRemoteKind,
} from "./litert-lm-remote";

export const LITERT_LM_MODEL_URL =
	"https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/main/gemma-4-E2B-it-web.litertlm";
export const LITERT_LM_WASM_PATH = "wasm/litert-lm/";

export type LiteRtProgressHandler = (progress: AiProgress) => void;

type PromptOptions = {
	onProgress?: LiteRtProgressHandler;
	systemPrompt?: string;
};

let wasmPromise: Promise<unknown> | undefined;
let enginePromise: Promise<Engine> | undefined;
let remoteRequestSequence = 0;

function emitProgress(
	onProgress: LiteRtProgressHandler | undefined,
	progress: AiProgress,
) {
	onProgress?.(progress);
}

function getExtensionUrl(path: string): string {
	const runtime = globalThis.chrome?.runtime;
	return runtime?.getURL ? runtime.getURL(path) : path;
}

function hasWebGpu(): boolean {
	return typeof navigator !== "undefined" && Boolean(navigator.gpu);
}

async function hasUsableWebGpu(): Promise<boolean> {
	if (!hasWebGpu()) {
		return false;
	}

	const requestAdapter = navigator.gpu.requestAdapter;
	if (typeof requestAdapter !== "function") {
		return true;
	}

	try {
		return Boolean(await requestAdapter.call(navigator.gpu));
	} catch {
		return false;
	}
}

function shouldUseRemoteEngine(): boolean {
	const runtime = globalThis.chrome?.runtime;
	return (
		globalThis.location?.protocol !== "chrome-extension:" &&
		typeof runtime?.sendMessage === "function" &&
		typeof runtime.onMessage?.addListener === "function"
	);
}

type RemoteResponse<T> =
	| { ok: true; value: T }
	| { ok: false; error?: { message?: string; name?: string } };

function nextRemoteRequestId(): string {
	remoteRequestSequence += 1;
	return `litert-lm-${Date.now()}-${remoteRequestSequence}`;
}

async function requestRemote<T>(
	kind: LiteRtRemoteKind,
	payload: { prompt?: string; systemPrompt?: string },
	onProgress?: LiteRtProgressHandler,
): Promise<T> {
	const runtime = globalThis.chrome?.runtime;
	if (!runtime?.sendMessage || !runtime.onMessage) {
		throw new Error("LiteRT-LM extension runtime is unavailable.");
	}

	const requestId = nextRemoteRequestId();
	const progressListener = (message: unknown) => {
		if (!message || typeof message !== "object") {
			return;
		}
		const candidate = message as {
			type?: unknown;
			requestId?: unknown;
			progress?: AiProgress;
		};
		if (
			candidate.type === LITERT_LM_PROGRESS &&
			candidate.requestId === requestId &&
			candidate.progress
		) {
			onProgress?.(candidate.progress);
		}
	};

	runtime.onMessage.addListener(progressListener);
	try {
		const response = (await runtime.sendMessage({
			type: LITERT_LM_REMOTE_REQUEST,
			kind,
			requestId,
			...payload,
		})) as RemoteResponse<T> | undefined;

		if (!response?.ok) {
			const error = new Error(
				response?.error?.message ?? "LiteRT-LM remote request failed.",
			);
			if (response?.error?.name) {
				error.name = response.error.name;
			}
			throw error;
		}

		return response.value;
	} finally {
		runtime.onMessage.removeListener(progressListener);
	}
}

export async function checkLiteRtAvailabilityLocal(): Promise<AiAvailability> {
	if (!(await hasUsableWebGpu())) {
		return AiAvailabilitySchema.parse({
			mode: "unavailable",
			reason: "WebGPU is unavailable. LiteRT-LM requires WebGPU.",
			ready: false,
			needsDownload: false,
		});
	}

	return AiAvailabilitySchema.parse({
		mode: "full",
		reason:
			"LiteRT-LM is ready. The Gemma 4 E2B model downloads when analysis starts.",
		ready: true,
		needsDownload: true,
	});
}

export async function checkLiteRtAvailability(): Promise<AiAvailability> {
	if (shouldUseRemoteEngine()) {
		return AiAvailabilitySchema.parse(
			await requestRemote<unknown>("availability", {}),
		);
	}

	return checkLiteRtAvailabilityLocal();
}

async function getEngine(onProgress?: LiteRtProgressHandler): Promise<Engine> {
	if (!wasmPromise) {
		emitProgress(onProgress, {
			phase: "downloading-model",
			message: "Preparing LiteRT-LM runtime",
		});
		wasmPromise = loadLiteRtLm(getExtensionUrl(LITERT_LM_WASM_PATH));
	}
	try {
		await wasmPromise;
	} catch (error) {
		wasmPromise = undefined;
		throw error;
	}

	if (!enginePromise) {
		emitProgress(onProgress, {
			phase: "creating-session",
			message: "Preparing Gemma 4 E2B",
		});
		enginePromise = Engine.create({
			model: LITERT_LM_MODEL_URL,
			mainExecutorSettings: { maxNumTokens: 4096 },
		});
	}

	try {
		return await enginePromise;
	} catch (error) {
		enginePromise = undefined;
		throw error;
	}
}

function textFromMessage(message: {
	content?: string | Array<{ type: string; text?: string }>;
}): string {
	if (typeof message.content === "string") {
		return message.content;
	}

	return (message.content ?? [])
		.filter((part) => part.type === "text")
		.map((part) => part.text ?? "")
		.join("");
}

async function readResponse(stream: ReadableStream): Promise<string> {
	const reader = stream.getReader();
	const parts: string[] = [];

	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) {
				break;
			}
			parts.push(textFromMessage(value));
		}
	} finally {
		reader.releaseLock();
	}

	return parts.join("").trim();
}

export async function promptWithLiteRtLocal(
	prompt: string,
	options: PromptOptions = {},
): Promise<string> {
	if (!(await hasUsableWebGpu())) {
		throw new Error("WebGPU is unavailable. LiteRT-LM requires WebGPU.");
	}

	const engine = await getEngine(options.onProgress);
	const conversation = await engine.createConversation(
		options.systemPrompt
			? {
					preface: {
						messages: [{ role: "system", content: options.systemPrompt }],
					},
				}
			: undefined,
	);

	try {
		emitProgress(options.onProgress, {
			phase: "analyzing",
			message: "Running on-device analysis",
		});
		const response = await readResponse(
			conversation.sendMessageStreaming(prompt),
		);
		if (!response) {
			throw new Error("LiteRT-LM returned an empty response.");
		}
		return response;
	} finally {
		await conversation.delete();
	}
}

export async function promptWithLiteRt(
	prompt: string,
	options: PromptOptions = {},
): Promise<string> {
	if (shouldUseRemoteEngine()) {
		return requestRemote<string>(
			"prompt",
			{ prompt, systemPrompt: options.systemPrompt },
			options.onProgress,
		);
	}

	return promptWithLiteRtLocal(prompt, options);
}
