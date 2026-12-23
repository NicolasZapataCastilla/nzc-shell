import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { acciones } from "../lib/acciones.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { crearOferta, NO, REGLA, respuestaDe, SI, SIN_PANTALLA, YA_OFRECIDA } from "../lib/ofrecer-memoria.ts";
import { elegirConMouse } from "../lib/selector.ts";

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["que"],
	properties: {
		que: { type: "string", description: "What would be kept, in one short sentence in the person's language, as they would read it later." },
	},
} as const;

export default function ofrecerMemoria(pi: ExtensionAPI): void {
	const oferta = crearOferta();
	pi.registerTool({
		name: "ofrecer_guardar",
		label: "Ofrecer guardar",
		description: enEspanol("ofrecer guardar en la memoria", "Ask the person, with one click, whether to keep something in memory. At most once per request. Returns their answer and what to do next."),
		promptSnippet: "Offer to keep something in memory with one click",
		parameters: PARAMETROS,
		executionMode: "sequential",
		renderCall(args, theme) {
			return new Text(theme.fg("toolTitle", "🧠 ¿guardar? · ") + theme.fg("muted", (args as { que?: string }).que ?? ""), 0, 0);
		},
		renderResult(resultado, _opciones, theme) {
			const texto = resultado.content.map((p) => (p.type === "text" ? p.text : "")).join(" ");
			return new Text(theme.fg("muted", texto.startsWith("The person said yes") ? "sí" : texto.startsWith("The person said no") ? "no" : "sin respuesta"), 0, 0);
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const responder = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });
			if (!oferta.tomar()) return responder(YA_OFRECIDA);
			if (!ctx.hasUI) return responder(SIN_PANTALLA);
			const que = (params as { que: string }).que.trim();
			acciones().avisar?.("pregunta");
			const eleccion =
				ctx.mode === "tui"
					? await elegirConMouse(ctx, "¿Lo guardo en la memoria?", [SI, NO], SI, { ancho: Math.min(80, Math.max(48, que.length + 8)), detalle: [que, "", "Así la IA lo recuerda en las próximas conversaciones."] })
					: await ctx.ui.select(`¿Lo guardo en la memoria? ${que}`, [SI, NO]);
			return responder(respuestaDe(eleccion));
		},
	});

	pi.on("before_agent_start", (evento) => {
		oferta.nuevoPedido();
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		if (!(opciones.appendSystemPrompt ?? "").includes(REGLA)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${REGLA}` : REGLA;
		return undefined;
	});
}
