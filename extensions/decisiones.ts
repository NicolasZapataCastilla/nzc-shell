import { join } from "node:path";
import { getAgentDir, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { acciones } from "../lib/acciones.ts";
import { anotarDecision, carpetaDeDecisiones, type Decision, listarDecisiones, marcarEntregada, mensajeDeRespuesta, porEntregar, responderDecision } from "../lib/decisiones.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { proyectoDeCarpeta } from "../lib/proyectos.ts";
import { elegirConMouse, pedirTexto } from "../lib/selector.ts";

const OTRA = "Otra respuesta…";
const VOLVER = "‹ Volver";
const CADA_MS = 3000;

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["pregunta", "opciones"],
	properties: {
		pregunta: { type: "string", description: "One clear question in the user's language, with the context the user needs to decide." },
		opciones: {
			type: "array",
			minItems: 2,
			maxItems: 6,
			description: "2 to 6 distinct options. Put your recommended option first and end its label with ' (recomendada)'.",
			items: {
				type: "object",
				additionalProperties: false,
				required: ["etiqueta"],
				properties: {
					etiqueta: { type: "string", description: "Short label, 1 to 6 words." },
					detalle: { type: "string", description: "Optional: what choosing it implies, one short sentence." },
				},
			},
		},
		bloquea: { type: "string", description: "What waits for this answer, in the user's language (one short sentence)." },
	},
} as const;
type Params = { pregunta: string; opciones: { etiqueta: string; detalle?: string }[]; bloquea?: string };

const REGLA = [
	"<decision_queue>",
	"When a decision is the user's to make but other work can go on without it, log it with anotar_decision and keep working on what does not depend on it; the answer arrives later as a user message. If nothing can go on without the answer, use preguntar instead.",
	"</decision_queue>",
].join("\n");

export default function decisiones(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	let ctxActual: ExtensionContext | undefined;
	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});
	let reloj: ReturnType<typeof setInterval> | undefined;
	let huella = "";
	let cola: Decision[] = [];

	const carpeta = (cwd: string): string => {
		let proyecto: string | undefined;
		try {
			proyecto = proyectoDeCarpeta(cwd)?.carpeta;
		} catch {
			proyecto = undefined;
		}
		return carpetaDeDecisiones(proyecto, join(getAgentDir(), ".."));
	};
	const sesion = (ctx: ExtensionContext) => ctx.sessionManager.getSessionId();

	const revisar = () => {
		const ctx = ctxActual;
		if (!ctx) return;
		const c = carpeta(ctx.cwd);
		for (const d of porEntregar(c, sesion(ctx))) {
			marcarEntregada(c, d.id);
			pi.sendUserMessage(mensajeDeRespuesta(d), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
		}
		cola = listarDecisiones(c);
		const ahora = JSON.stringify(cola.map((d) => [d.id, d.respuesta, d.entregada]));
		if (ahora !== huella) {
			huella = ahora;
			acciones().redibujarPanel?.();
		}
	};

	const responder = async (d: Decision) => {
		const ctx = ctxActual;
		if (!ctx?.hasUI) return;
		const etiquetas = d.opciones.map((o) => (o.detalle ? `${o.etiqueta}: ${o.detalle}` : o.etiqueta));
		const lista = [...etiquetas, OTRA, VOLVER];
		const detalle = [d.pregunta, ...(d.bloquea ? [`Espera esta respuesta: ${d.bloquea}`] : [])];
		const ancho = Math.min(96, Math.max(56, ...lista.map((o) => o.length + 8)));
		const elegido = await elegirConMouse(ctx, "Decisión pendiente", lista, lista[0], { ancho, detalle, visibles: lista.length, ajustar: true });
		if (elegido === undefined || elegido === VOLVER) return;
		const respuesta = elegido === OTRA ? (await pedirTexto(ctx, d.pregunta, "Escribe tu respuesta"))?.trim() : (d.opciones[etiquetas.indexOf(elegido)]?.etiqueta ?? elegido);
		if (!respuesta) return;
		const r = responderDecision(carpeta(ctx.cwd), d.id, respuesta);
		if (r?.respuesta !== respuesta) {
			ctx.ui.notify(r?.respuesta ? `Esa decisión ya estaba respondida: «${r.respuesta}».` : "Esa decisión ya no está en la cola.", "warning");
			return revisar();
		}
		const deEsta = d.sesion === sesion(ctx);
		ctx.ui.notify(deEsta ? "Respuesta guardada: le llega al agente de esta conversación." : "Respuesta guardada: le llega a la conversación que la anotó.", "info");
		revisar();
	};

	acciones().decisiones = {
		lista: () => {
			const ctx = ctxActual;
			if (!ctx) return [];
			const yo = sesion(ctx);
			return cola
				.filter((d) => d.respuesta === undefined || d.entregada === undefined)
				.map((decision) => ({ decision, deEsta: decision.sesion === yo }));
		},
		responder: (d) => void responder(d),
	};

	pi.registerTool({
		name: "anotar_decision",
		exposure: "deferred",
		label: "Anotar decisión",
		description: enEspanol("cola de decisiones, decisión pendiente",
			"Log a decision the user must make in the decision queue, without waiting for the answer. The user answers from the panel when they can; the answer arrives later as a user message. Keep working on what does not depend on it."),
		promptSnippet: "Log a user decision without waiting for it",
		parameters: PARAMETROS,
		renderCall(args, theme) {
			return new Text(theme.fg("toolTitle", "❔ decisión en la cola · ") + theme.fg("muted", (args as Params).pregunta ?? ""), 0, 0);
		},
		renderResult(resultado, _opciones, theme) {
			return new Text(theme.fg("muted", resultado.content.map((p) => (p.type === "text" ? p.text : "")).join(" ").split("\n")[0] ?? ""), 0, 0);
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const p = params as Params;
			const responderAlModelo = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });
			if (!ctx.hasUI) return responderAlModelo("This session has no screen to answer from the panel. Ask the question in plain text in your reply instead.");
			ctxActual = ctx;
			const opciones = (p.opciones ?? []).filter((o) => o?.etiqueta?.trim());
			if (!p.pregunta?.trim() || opciones.length < 2) return responderAlModelo("A decision needs a question and at least 2 options.");
			const { decision, nueva } = anotarDecision(carpeta(ctx.cwd), { pregunta: p.pregunta, opciones, bloquea: p.bloquea, sesion: sesion(ctx), proposito: acciones().sesion?.yo().proposito });
			if (nueva) {
				acciones().avisar?.("pregunta");
				ctx.ui.notify(`❔ Decisión en la cola: ${decision.pregunta} Respóndela cuando quieras en MEMORIA → DECISIONES.`, "info");
			}
			revisar();
			return responderAlModelo(`${nueva ? "Logged" : "Already in the queue"}: the user will answer from the panel and the answer arrives as a user message. Keep working on what does not depend on it; if nothing can go on without it, stop and say so.`);
		},
	});

	pi.on("before_agent_start", (evento) => {
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		if (!(opciones.appendSystemPrompt ?? "").includes(REGLA)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${REGLA}` : REGLA;
		return undefined;
	});

	pi.on("session_start", (_e, ctx) => {
		ctxActual = ctx;
		huella = "";
		cola = [];
		if (!ctx.hasUI) return;
		if (!reloj) {
			reloj = setInterval(revisar, CADA_MS);
			reloj.unref();
		}
		revisar();
	});
	pi.on("agent_end", (_e, ctx) => {
		ctxActual = ctx;
		if (ctx.hasUI) revisar();
	});
	pi.on("session_shutdown", () => {
		if (reloj) clearInterval(reloj);
		reloj = undefined;
	});
}
