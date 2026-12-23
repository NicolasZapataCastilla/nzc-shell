import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { acciones } from "../lib/acciones.ts";
import { modo, ponerModo } from "../lib/modo.ts";
import { elegirConMouse, pedirTexto } from "../lib/selector.ts";
import { enEspanol } from "../lib/herramientas.ts";

const APROBAR = "Aprobar y ejecutar";
const APROBAR_YOLO = "Aprobar y ejecutar en YOLO";
const CAMBIOS = "Pedir cambios al plan";
const RECHAZAR = "Rechazar";

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["plan"],
	properties: {
		titulo: { type: "string", description: "Short title of the plan, in the user's language." },
		plan: {
			type: "string",
			description:
				"The complete plan in Markdown, in the user's language, for a non-technical reader: first a short summary (at most three sentences the user could retell to someone else), then the goal, the numbered steps (what will change and where), what will NOT be touched, the risks, and how the result will be checked.",
		},
	},
} as const;
type Params = { titulo?: string; plan: string };

const INICIO = "<modo_plan>";
const FIN = "</modo_plan>";
const REGLA = [
	INICIO,
	"This session is in PLAN mode. Only read and investigate: read files, search, run read-only commands, use the web and look at pages. Do not create, edit or delete anything; those actions are blocked.",
	"When you understand the task, call presentar_plan once with the complete plan. Do not start the changes until the tool says the user approved it. If the user asks for changes, revise the plan and present it again.",
	FIN,
].join("\n");
const quitarRegla = (t: string) => t.replace(new RegExp(`\\n*${INICIO}[\\s\\S]*?${FIN}`, "g"), "");

export default function plan(pi: ExtensionAPI): void {
	pi.registerTool({
		name: "presentar_plan",
		exposure: "deferred",
		label: "Presentar plan",
		description: enEspanol("presentar plan, aprobar plan", "In PLAN mode, show your complete plan to the user and wait for approval. Returns whether it was approved (then you may make changes), sent back with changes, or rejected."),
		promptSnippet: "Present the plan for approval when the session is in plan mode",
		parameters: PARAMETROS,
		executionMode: "sequential",
		renderCall(args, theme) {
			return new Text(theme.fg("toolTitle", "📋 plan · ") + theme.fg("muted", (args as Params).titulo ?? "plan propuesto"), 0, 0);
		},
		renderResult(resultado, _opciones, theme) {
			const texto = resultado.content.map((p) => (p.type === "text" ? p.text : "")).join(" ");
			return new Text(theme.fg("muted", texto.split("\n")[0] ?? ""), 0, 0);
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const p = params as Params;
			const responder = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });
			if (modo() !== "plan") return responder("The session is not in plan mode: no approval is needed. Continue with the task.");
			if (!ctx.hasUI) return responder("This session has no screen to approve the plan. Write the plan in your reply and stop; the user will approve it in an interactive session.");
			const titulo = p.titulo?.trim() || "Plan propuesto";
			acciones().abrirTexto?.({ id: "plan", titulo, subtitulo: "Plan de la IA, esperando tu aprobación", markdown: p.plan });
			acciones().avisar?.("pregunta");
			const opciones = [APROBAR, APROBAR_YOLO, CAMBIOS, RECHAZAR];
			const detalle = ["El plan está abierto en el visor (al medio).", "Nada cambia hasta que lo apruebes."];
			const elegido =
				ctx.mode === "tui"
					? await elegirConMouse(ctx, `📋 ${titulo}`, opciones, APROBAR, { ancho: 60, detalle, visibles: opciones.length })
					: await ctx.ui.select(`${titulo}\n\n${p.plan}`, opciones);
			if (elegido === APROBAR || elegido === APROBAR_YOLO) {
				ponerModo(elegido === APROBAR_YOLO ? "yolo" : "normal");
				acciones().planSolo?.iniciar();
				ctx.ui.notify(elegido === APROBAR_YOLO ? "Plan aprobado: la IA lo ejecuta en modo YOLO. Queda así también después, hasta que elijas otro modo con un clic en ⚡ YOLO, en la barra." : "Plan aprobado: la IA lo ejecuta en modo Normal.", "info");
				return responder(`The user APPROVED the plan. The session left plan mode (now ${elegido === APROBAR_YOLO ? "YOLO" : "Normal"}). Carry out the plan now, step by step: write its steps in the TAREAS list (todo) first; it runs on its own, task after task, without asking for approval between them.`);
			}
			if (elegido === CAMBIOS) {
				const cambios = (await pedirTexto(ctx, "¿Qué quieres cambiar del plan?", "Escribe los cambios"))?.trim();
				return responder(cambios ? `The user wants changes to the plan: ${cambios}\nStay in plan mode, revise the plan and present it again.` : "The user wants changes but wrote none. Ask what to change. Stay in plan mode.");
			}
			return responder("The user REJECTED the plan. Stay in plan mode, do not make changes, and ask how they want to proceed.");
		},
	});

	pi.on("before_agent_start", (evento) => {
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		let extra = quitarRegla(opciones.appendSystemPrompt ?? "");
		if (modo() === "plan" && process.env.OA_SUBAGENTE !== "1") extra =extra ? `${extra}\n\n${REGLA}` : REGLA;
		opciones.appendSystemPrompt = extra;
		return undefined;
	});
}
