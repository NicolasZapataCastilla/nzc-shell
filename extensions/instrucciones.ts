import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { basename } from "node:path";
import { lugarDe } from "../lib/conexiones.ts";
import { asegurarInstrucciones } from "../lib/instrucciones.ts";

export default function instrucciones(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	pi.on("session_start", (_evento, ctx) => {
		try {
			const lugar = lugarDe(ctx.cwd);
			if (!lugar) return;
			const creadas = asegurarInstrucciones(lugar.base, lugar.nombre);
			if (creadas.length && ctx.hasUI) {
				ctx.ui.notify(`Archivos de instrucciones (AGENTS.md) creados en ${creadas.map((c) => basename(c)).join(", ")}: quedan como cambio por guardar en cada parte.`, "info");
			}
		} catch {
		}
	});
}
