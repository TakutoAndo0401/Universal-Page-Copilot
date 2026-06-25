export const AUTO_OPEN_STORAGE_KEY = "settings:autoOpen";
export const THEME_STORAGE_KEY = "settings:theme";

export function isChromeRuntimeAvailable(): boolean {
	return typeof chrome !== "undefined" && typeof chrome.runtime !== "undefined";
}

export async function getFromStorage<T>(key: string, fallback: T): Promise<T> {
	if (!isChromeRuntimeAvailable() || !chrome.storage?.local) {
		return fallback;
	}

	const value = await chrome.storage.local.get(key);
	return (value[key] as T | undefined) ?? fallback;
}

export async function setInStorage<T>(key: string, value: T): Promise<void> {
	if (!isChromeRuntimeAvailable() || !chrome.storage?.local) {
		return;
	}

	await chrome.storage.local.set({ [key]: value });
}

export async function removeFromStorage(key: string): Promise<void> {
	if (!isChromeRuntimeAvailable() || !chrome.storage?.local) {
		return;
	}

	await chrome.storage.local.remove(key);
}
