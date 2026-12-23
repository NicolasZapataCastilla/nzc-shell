import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");

const leer = (ruta: string): Record<string, unknown> | undefined => {
	try {
		return JSON.parse(readFileSync(join(RAIZ, ruta), "utf8")) as Record<string, unknown>;
	} catch {
		return undefined;
	}
};

export function versionDeNzc(): string | undefined {
	const v = leer("package.json")?.version;
	return typeof v === "string" ? v : undefined;
}

export function textoDeVersion(): string {
	const nzc = leer("package.json")?.version;
	const pi = (leer(join("config", "instalacion", "candados", "pi", "package.json"))?.dependencies as Record<string, string> | undefined)?.["@earendil-works/pi-coding-agent"];
	return `nzc-shell ${typeof nzc === "string" ? nzc : "?"}${pi ? ` · Pi ${pi}` : ""}`;
}
