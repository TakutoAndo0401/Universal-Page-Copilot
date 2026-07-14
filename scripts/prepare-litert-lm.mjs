import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
);
const source = path.join(
	projectRoot,
	"node_modules",
	"@litert-lm",
	"core",
	"wasm",
);
const destination = path.join(
	projectRoot,
	"public",
	"wasm",
	"litert-lm",
);

await rm(destination, { recursive: true, force: true });
await mkdir(path.dirname(destination), { recursive: true });
await cp(source, destination, { recursive: true });
