import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const PEGADO_VACIO = "\u001b[200~\u001b[201~";
const ALT_V = "\u001b[118;3u";

export function cambiarPegadoVacio(data: string): { data: string } | undefined {
	return data === PEGADO_VACIO ? { data: ALT_V } : undefined;
}

export default function pegar(pi: ExtensionAPI): void {
	let quitar: (() => void) | undefined;
	pi.on("session_start", (_e, ctx) => {
		if (ctx.mode !== "tui") return;
		quitar?.();
		quitar = ctx.ui.onTerminalInput(cambiarPegadoVacio);
	});
}
