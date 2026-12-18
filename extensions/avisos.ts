import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { avisar, cerrarReproductor } from "../lib/avisos.ts";

const UMBRAL_CONTEXTO = 90;

export default function avisos(pi: ExtensionAPI): void {
	if (process.env.GENTLE_PI_AGENTS_CHILD === "1") return;
	let trabajando = false;
	let huboError = false;
	let contextoAvisado = false;
	let ctxActual: ExtensionContext | undefined;

	acciones().avisar = avisar;

	pi.on("session_start", (_e, ctx) => {
		ctxActual = ctx;
		contextoAvisado = false;
	});
	pi.on("agent_start", () => {
		trabajando = true;
		huboError = false;
	});
	pi.on("message_end", (evento, ctx) => {
		const m = (evento as { message?: { role?: string; stopReason?: string } }).message;
		if (m?.role !== "assistant") return;
		if (m.stopReason === "error") huboError = true;
		const porcentaje = (ctx ?? ctxActual)?.getContextUsage()?.percent;
		if (typeof porcentaje !== "number") return;
		if (porcentaje >= UMBRAL_CONTEXTO && !contextoAvisado) {
			contextoAvisado = true;
			avisar("contexto");
		} else if (porcentaje < UMBRAL_CONTEXTO) contextoAvisado = false;
	});
	pi.on("ui_prompt_start", () => {
		if (trabajando) avisar("pregunta");
	});
	pi.on("agent_settled", (evento) => {
		trabajando = false;
		if ((evento as { aborted?: boolean }).aborted === true) return;
		if (huboError) return avisar("error");
		if (acciones().atendiendoPedido?.()) return;
		avisar("termino");
	});
	pi.on("session_shutdown", () => cerrarReproductor());
}
