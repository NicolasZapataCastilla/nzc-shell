import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { avisoDeTecho, leerPresupuesto, pesoDeArranque, seccionArranque } from "../lib/arranque.ts";

type ArchivoDeContexto = { path: string; content: string };

export default function arranque(pi: ExtensionAPI): void {
	pi.on("tool_call", (evento) => {
		const entrada = evento.input as { limit?: unknown };
		if (evento.toolName === "tool_search" && entrada.limit === undefined) entrada.limit = leerPresupuesto().limiteBusquedaDeHerramientas;
		return undefined;
	});
	if (process.env.OA_SUBAGENTE === "1") return;
	let archivos: ArchivoDeContexto[] = [];
	let avisado = false;
	let real: number | undefined;

	const medir = (ctx: ExtensionContext) => {
		const activas = new Set(pi.getActiveTools());
		return pesoDeArranque({ instrucciones: ctx.getSystemPrompt(), archivos, herramientas: pi.getAllTools().filter((h) => activas.has(h.name)) });
	};

	pi.on("before_agent_start", (evento) => {
		const opciones = evento.systemPromptOptions as { contextFiles?: ArchivoDeContexto[] };
		archivos = opciones.contextFiles ?? archivos;
		return undefined;
	});

	pi.on("agent_start", (_evento, ctx) => {
		if (avisado) return;
		avisado = true;
		const aviso = avisoDeTecho(medir(ctx), leerPresupuesto());
		if (aviso && ctx.hasUI) ctx.ui.notify(aviso, "info");
	});

	pi.on("agent_end", (_evento, ctx) => {
		if (real === undefined) real = ctx.getContextUsage()?.tokens ?? undefined;
	});

	pi.on("session_start", () => {
		avisado = false;
		real = undefined;
	});

	acciones().arranque = (ctx, usos) => {
		archivos = ctx.getSystemPromptOptions().contextFiles ?? archivos;
		return seccionArranque(medir(ctx), leerPresupuesto(), real, usos, acciones().lugar?.());
	};
}
