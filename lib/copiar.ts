import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

export function copiarCarpeta(desde: string, hasta: string, fuera: ReadonlySet<string> = new Set()): void {
	mkdirSync(hasta, { recursive: true });
	for (const d of readdirSync(desde, { withFileTypes: true })) {
		if (fuera.has(d.name)) continue;
		if (d.isDirectory()) copiarCarpeta(join(desde, d.name), join(hasta, d.name), fuera);
		else if (d.isFile()) copyFileSync(join(desde, d.name), join(hasta, d.name));
	}
}
