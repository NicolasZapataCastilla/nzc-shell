import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { acciones } from "../lib/acciones.ts";
import { elegirConMouse, pedirTexto } from "../lib/selector.ts";
import { enEspanol } from "../lib/herramientas.ts";

const OTRA = "Otra respuesta…";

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
			description: "2 to 6 distinct, mutually exclusive options. Put your recommended option first and end its label with ' (recomendada)'.",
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
	},
} as const;

type Params = { pregunta: string; opciones: { etiqueta: string; detalle?: string }[] };

const REGLA = [
	"<preguntar>",
	"When you need the user to choose between concrete options (an approach, a design direction, a missing requirement with a few plausible answers), call the preguntar tool instead of asking in plain text. One question per call; ask only what you cannot resolve from the request, the files or sensible defaults.",
	"</preguntar>",
].join("\n");

export default function preguntar(pi: ExtensionAPI): void {
	pi.registerTool({
		name: "preguntar",
		exposure: "deferred",
		label: "Preguntar",
		description: enEspanol("preguntar, elegir opción",
			"Ask the user one question with 2 to 6 options shown in a clickable list (the user can also type a different answer). Returns the user's choice. Use it when a decision is genuinely the user's to make."),
		promptSnippet: "Ask the user to choose between concrete options",
		parameters: PARAMETROS,
		executionMode: "sequential",
		renderCall(args, theme) {
			return new Text(theme.fg("toolTitle", "? pregunta · ") + theme.fg("muted", (args as Params).pregunta ?? ""), 0, 0);
		},
		renderResult(resultado, _opciones, theme) {
			const texto = resultado.content.map((p) => (p.type === "text" ? p.text : "")).join(" ");
			return new Text(theme.fg("muted", texto), 0, 0);
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const p = params as Params;
			const responder = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });
			if (!ctx.hasUI) return responder("This session has no screen to show options. Ask the question in plain text in your reply instead.");
			const etiquetas = p.opciones.map((o) => (o.detalle?.trim() ? `${o.etiqueta}: ${o.detalle.trim()}` : o.etiqueta));
			const lista = [...etiquetas, OTRA];
			acciones().avisar?.("pregunta");
			let elegido: string | undefined;
			if (ctx.mode === "tui") {
				const ancho = Math.min(96, Math.max(56, ...lista.map((o) => o.length + 8)));
				elegido = await elegirConMouse(ctx, "La IA te pregunta", lista, lista[0], { ancho, detalle: p.pregunta.split("\n"), visibles: lista.length, ajustar: true });
			} else {
				elegido = await ctx.ui.select(p.pregunta, lista);
			}
			if (elegido === undefined) return responder("The user closed the question without answering. Do not assume an answer; ask how they want to proceed.");
			if (elegido === OTRA) {
				const escrito = (await pedirTexto(ctx, p.pregunta, "Escribe tu respuesta"))?.trim();
				return responder(escrito ? `The user answered in their own words: ${escrito}` : "The user chose to answer differently but wrote nothing. Ask how they want to proceed.");
			}
			const i = etiquetas.indexOf(elegido);
			return responder(`The user chose: ${p.opciones[i]?.etiqueta ?? elegido}`);
		},
	});

	pi.on("before_agent_start", (evento) => {
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		if (!(opciones.appendSystemPrompt ?? "").includes(REGLA)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${REGLA}` : REGLA;
		return undefined;
	});
}
