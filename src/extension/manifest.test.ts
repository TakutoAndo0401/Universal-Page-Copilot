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
				"scripting",
				"storage",
				"sidePanel",
				"tabs",
			]),
		);
		expect(manifest.host_permissions).toContain("<all_urls>");
		expect(manifest.side_panel?.default_path).toBe(
			"src/extension/side-panel/index.html",
		);
		expect(manifest.background?.service_worker).toBe(
			"src/extension/background/index.ts",
		);
		expect(manifest.content_scripts?.[0]?.js).toContain(
			"src/extension/content/index.ts",
		);
	});
});
