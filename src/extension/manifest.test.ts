import { describe, expect, it } from "vitest";

import { buildManifest } from "./manifest";

describe("buildManifest", () => {
	it("includes required MV3 fields", () => {
		const manifest = buildManifest();
		expect(manifest.manifest_version).toBe(3);
		expect(manifest.permissions).toEqual(
			expect.arrayContaining([
				"activeTab",
				"contextMenus",
				"offscreen",
				"scripting",
				"storage",
				"sidePanel",
				"tabs",
			]),
		);
		expect(manifest.host_permissions).toContain("<all_urls>");
		expect(manifest.host_permissions).toContain("https://huggingface.co/*");
		expect(manifest.content_security_policy).toEqual({
			extension_pages:
				"script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
		});
		expect(manifest.web_accessible_resources).toEqual([
			{
				resources: ["wasm/litert-lm/*"],
				matches: ["<all_urls>"],
			},
		]);
		expect(manifest.side_panel?.default_path).toBe(
			"src/extension/side-panel/index.html",
		);
		expect(manifest.background?.service_worker).toBe(
			"src/extension/background/service-worker.ts",
		);
		expect(manifest.content_scripts?.[0]?.js).toContain(
			"src/extension/content/content-script.ts",
		);
	});

	it("uses unique entry file names for generated extension bundles", () => {
		const manifest = buildManifest();
		const entries = [
			manifest.background?.service_worker,
			...(manifest.content_scripts?.flatMap((script) => script.js ?? []) ?? []),
		].filter((entry): entry is string => typeof entry === "string");

		const fileNames = entries.map((entry) => entry.split("/").at(-1));

		expect(new Set(fileNames).size).toBe(fileNames.length);
	});
});
