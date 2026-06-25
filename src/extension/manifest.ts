export function buildManifest(): chrome.runtime.ManifestV3 {
	return {
		manifest_version: 3,
		name: "Universal Page Copilot",
		description:
			"Analyze the current page locally with Chrome Built-in AI and read it faster.",
		version: "0.1.0",
		permissions: [
			"activeTab",
			"contextMenus",
			"scripting",
			"storage",
			"sidePanel",
			"tabs",
		],
		host_permissions: ["<all_urls>"],
		background: {
			service_worker: "src/extension/background/service-worker.ts",
			type: "module",
		},
		content_scripts: [
			{
				matches: ["<all_urls>"],
				js: ["src/extension/content/content-script.ts"],
				run_at: "document_idle",
			},
		],
		side_panel: {
			default_path: "src/extension/side-panel/index.html",
		},
		action: {
			default_title: "Universal Page Copilot",
		},
		commands: {
			"open-copilot-panel": {
				suggested_key: {
					default: "Alt+Shift+U",
					mac: "Command+Shift+U",
				},
				description: "Open Universal Page Copilot",
			},
		},
	} satisfies chrome.runtime.ManifestV3;
}

export const extensionManifest = buildManifest();
