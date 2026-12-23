import { join } from "node:path";
import { type ExtensionAPI, getAgentDir } from "@earendil-works/pi-coding-agent";
import { enEspanol } from "../lib/herramientas.ts";
import { comoSeCorre, contarUsos, guardarPropia, type Lenguaje, lineaDePropias, notaMcp, propias } from "../lib/herramientas-propias.ts";
import { elegirConMouse } from "../lib/selector.ts";

const carpeta = () => join(getAgentDir(), "herramientas");
const responderAlModelo = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });

export default function herramientasPropias(pi: ExtensionAPI): void {
	let linea = "";

	pi.registerTool({
		name: "herramienta_propia",
		exposure: "deferred",
		label: "Herramientas propias",
		description: enEspanol(
			"herramientas propias, guardar script reutilizable",
			"Save a script you wrote for a mechanical task that will come back (in any project) as your own reusable tool, with its documentation; or list the saved ones with how to run each. Run them with bash. guardar asks the person to confirm with a click. Keys never go in the script: read them from the environment.",
		),
		promptSnippet: "Save or list your own reusable scripts",
		parameters: {
			type: "object",
			additionalProperties: false,
			required: ["accion"],
			properties: {
				accion: { type: "string", enum: ["guardar", "listar"] },
				nombre: { type: "string", description: "For guardar: lowercase letters, numbers and hyphens (2 to 40), saying what it does." },
				descripcion: { type: "string", description: "For guardar: one line with what it delivers." },
				lenguaje: { type: "string", enum: ["node", "python", "powershell", "bash"] },
				script: { type: "string", description: "For guardar: the whole script. It reads its inputs from its arguments and prints its result." },
				uso: { type: "string", description: "For guardar: its arguments, what it prints and an example." },
				reemplazar: { type: "boolean", description: "For guardar: replace a tool of the same name, only to fix or improve it." },
			},
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const p = params as unknown as { accion: string; nombre?: string; descripcion?: string; lenguaje?: Lenguaje; script?: string; uso?: string; reemplazar?: boolean };
			if (p.accion === "listar") {
				const l = propias(carpeta());
				return responderAlModelo(l.length ? l.map((h) => `${h.nombre}: ${h.descripcion}\n  run: ${h.comando}\n  used ${h.veces} times`).join("\n") : "No own tools saved yet.");
			}
			const h = { nombre: (p.nombre ?? "").trim(), descripcion: p.descripcion ?? "", lenguaje: (p.lenguaje ?? "node") as Lenguaje, script: p.script ?? "", uso: p.uso ?? "" };
			if (!ctx.hasUI) return responderAlModelo("This session has no screen for the person to confirm. Keep the script in the project instead.");
			const elegido = await elegirConMouse(ctx, `Guardar la herramienta ${h.nombre}`, ["Guardar", "Cancelar"], "Guardar", {
				ancho: 70,
				detalle: [h.descripcion.trim(), `Se guarda en tu carpeta de herramientas (${h.lenguaje}) para todos tus proyectos.`],
			});
			if (elegido !== "Guardar") return responderAlModelo("The person did not save it. Do not insist.");
			const motivo = guardarPropia(carpeta(), h, !!p.reemplazar);
			if (motivo) return responderAlModelo(motivo);
			return responderAlModelo(`Saved. Run it with: ${comoSeCorre(carpeta(), h.nombre, h.lenguaje).comando} <arguments>`);
		},
	});

	pi.on("session_start", () => {
		linea = lineaDePropias(propias(carpeta()).map((h) => h.nombre));
	});

	pi.on("before_agent_start", (evento) => {
		if (!linea) return undefined;
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		if (!(opciones.appendSystemPrompt ?? "").includes(linea)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${linea}` : linea;
		return undefined;
	});

	pi.on("tool_result", (evento) => {
		if ((evento.toolName !== "bash" && evento.toolName !== "powershell") || evento.isError) return undefined;
		const comando = String((evento.input as { command?: unknown }).command ?? "");
		if (!comando.replace(/\\/g, "/").includes("/herramientas/")) return undefined;
		const llegaron = contarUsos(carpeta(), comando);
		if (!llegaron.length) return undefined;
		return { content: [...evento.content, { type: "text" as const, text: llegaron.map(notaMcp).join("\n") }] };
	});
}
