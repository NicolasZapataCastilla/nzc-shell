import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const CARPETA_MANUAL = join(dirname(fileURLToPath(import.meta.url)), "..", "docs", "manual");

export type Capitulo = { archivo: string; titulo: string };

export function capitulosDelManual(carpeta = CARPETA_MANUAL): Capitulo[] {
	if (!existsSync(carpeta)) return [];
	return readdirSync(carpeta)
		.filter((n) => /^\d+-.+\.md$/.test(n))
		.sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10) || a.localeCompare(b))
		.map((n) => {
			const archivo = join(carpeta, n);
			const titulo = /^# (.+)$/m.exec(readFileSync(archivo, "utf8"))?.[1]?.trim() ?? n.replace(/\.md$/, "");
			return { archivo, titulo };
		});
}

export const paraElVisor = (markdown: string) => markdown.replace(/^\[← Volver al README\]\([^)]*\)\s*\n+/, "");
