import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { abrirConElEntorno, alternarDictado, dictadoDisponible } from "../lib/dictado.ts";

let abierto = false;
let escuchando = false;
let limpiar: ReturnType<typeof setTimeout> | undefined;

function alternar(ctx: ExtensionContext): void {
	if (!dictadoDisponible()) {
		ctx.ui.notify("El dictado por voz no está instalado. Ver docs/dictado.md.", "warning");
		return;
	}
	alternarDictado();
	escuchando = !escuchando;
	if (limpiar) clearTimeout(limpiar);
	if (escuchando) {
		ctx.ui.setStatus("dictado", "● Escuchando… habla y presiona Ctrl+Espacio para terminar");
	} else {
		ctx.ui.setStatus("dictado", "Transcribiendo…");
		limpiar = setTimeout(() => ctx.ui.setStatus("dictado", undefined), 2500);
	}
}

export default function dictado(pi: ExtensionAPI): void {
	pi.on("session_start", (_evento, ctx) => {
		if (ctx.mode !== "tui" || abierto || !dictadoDisponible()) return;
		abierto = true;
		abrirConElEntorno();
	});
	pi.registerShortcut("ctrl+space", {
		description: "Dictar por voz (otra vez para terminar)",
		handler: async (ctx) => alternar(ctx),
	});
	acciones().dictado = async (ctx) => alternar(ctx);
	acciones().dictadoDisponible = dictadoDisponible;
}
