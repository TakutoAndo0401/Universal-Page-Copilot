import {
	checkLiteRtAvailabilityLocal,
	type LiteRtProgressHandler,
	promptWithLiteRtLocal,
} from "./litert-lm";
import {
	LITERT_LM_OFFSCREEN_TARGET,
	LITERT_LM_PROGRESS,
	LITERT_LM_REMOTE_REQUEST,
} from "./litert-lm-remote";

type OffscreenRequest = {
	target?: string;
	type?: string;
	kind?: "availability" | "prompt";
	requestId?: string;
	prompt?: string;
	systemPrompt?: string;
};

let registered = false;

function serializeError(error: unknown) {
	return {
		name: error instanceof Error ? error.name : "Error",
		message: error instanceof Error ? error.message : String(error),
	};
}

function sendProgress(
	requestId: string,
	progress: Parameters<LiteRtProgressHandler>[0],
) {
	void chrome.runtime
		.sendMessage({
			type: LITERT_LM_PROGRESS,
			requestId,
			progress,
		})
		.catch(() => undefined);
}

export function registerLiteRtOffscreenHandler(): void {
	if (registered) {
		return;
	}
	registered = true;

	chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
		const request = message as OffscreenRequest;
		if (
			request.type !== LITERT_LM_REMOTE_REQUEST ||
			request.target !== LITERT_LM_OFFSCREEN_TARGET
		) {
			return false;
		}

		if (request.kind === "availability") {
			checkLiteRtAvailabilityLocal()
				.then((value) => sendResponse({ ok: true, value }))
				.catch((error) =>
					sendResponse({ ok: false, error: serializeError(error) }),
				);
			return true;
		}

		if (request.kind === "prompt" && request.prompt && request.requestId) {
			promptWithLiteRtLocal(request.prompt, {
				systemPrompt: request.systemPrompt,
				onProgress: (progress) =>
					sendProgress(request.requestId as string, progress),
			})
				.then((value) => sendResponse({ ok: true, value }))
				.catch((error) =>
					sendResponse({ ok: false, error: serializeError(error) }),
				);
			return true;
		}

		sendResponse({
			ok: false,
			error: { name: "TypeError", message: "Invalid LiteRT-LM request." },
		});
		return false;
	});
}
