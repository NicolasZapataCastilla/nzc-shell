import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { frenado, vigilarSinAvance } from "../lib/sin-avance.ts";

const ESPERAN = new Set(["segundo_plano", "delegar", "sesiones", "preguntar"]);
const FRENOS_PARA_DETENER = 3;
const PASOS_PARA_OLVIDAR = 6;
const CIERRE = "Try something different, or tell the person now what stopped you and what you need from them.";

export default function sinAvance(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	let vigia = vigilarSinAvance(CIERRE);
	let frenos = 0;
	let utiles = 0;
	pi.on("before_agent_start", () => {
		vigia = vigilarSinAvance(CIERRE);
		frenos = utiles = 0;
		return undefined;
	});
	pi.on("tool_call", (evento, ctx) => {
		if (ESPERAN.has(evento.toolName)) return undefined;
		const reason = vigia.frenar(evento.toolName, evento.input);
		if (!reason) return undefined;
		frenos++;
		utiles = 0;
		if (frenos === FRENOS_PARA_DETENER) {
			if (ctx.hasUI) ctx.ui.notify("La detuve: la IA repetía lo mismo sin avanzar y gastaba tu cupo. Dile cómo seguir, o pídeselo de otra forma.", "warning");
			ctx.abort();
		}
		return { block: true, reason };
	});
	pi.on("tool_result", (evento) => {
		if (ESPERAN.has(evento.toolName)) return undefined;
		if (frenado(evento.content)) return undefined;
		const text = vigia.anotar(evento.toolName, evento.input, evento.content);
		if (text) utiles = 0;
		else if (++utiles >= PASOS_PARA_OLVIDAR) frenos = 0;
		return text ? { content: [...evento.content, { type: "text" as const, text }] } : undefined;
	});
}
