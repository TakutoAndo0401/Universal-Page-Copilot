import {
	HISTORY_STORAGE_KEY,
	getFromStorage,
	setInStorage,
} from "../../../shared/lib/chrome";
import {
	type HistoryRecord,
	HistoryRecordSchema,
} from "../../../shared/types/copilot";

const memoryStorage = new Map<string, unknown>();

function isExtensionStorageAvailable(): boolean {
	return typeof chrome !== "undefined" && Boolean(chrome.storage?.local);
}

export async function loadHistory(): Promise<HistoryRecord[]> {
	const raw = isExtensionStorageAvailable()
		? await getFromStorage<HistoryRecord[]>(HISTORY_STORAGE_KEY, [])
		: ((memoryStorage.get(HISTORY_STORAGE_KEY) as
				| HistoryRecord[]
				| undefined) ?? []);

	return raw.map((item) => HistoryRecordSchema.parse(item));
}

export async function saveHistoryRecord(
	record: HistoryRecord,
): Promise<HistoryRecord[]> {
	const existing = await loadHistory();
	const next = [
		record,
		...existing.filter((item) => item.id !== record.id),
	].slice(0, 20);

	if (isExtensionStorageAvailable()) {
		await setInStorage(HISTORY_STORAGE_KEY, next);
	} else {
		memoryStorage.set(HISTORY_STORAGE_KEY, next);
	}

	return next;
}
