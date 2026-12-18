import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { anotar, leerTablero, tableroEnTexto } from "../lib/tablero-de-tareas.ts";

type Params = { accion: "ver" | "nota"; texto?: string };

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["accion"],
	properties: {
		accion: { type: "string", enum: ["ver", "nota"], description: "ver: read every card and the other helpers' notes. nota: leave a decision or assumption the others must see." },
		texto: { type: "string", description: "For nota: the decision or assumption, short and concrete." },
	},
} as const;

export default function tableroDeTareas(pi: ExtensionAPI): void {
	const carpeta = process.env.OA_TABLERO?.trim();
	const yo = Number(process.env.OA_TARJETA);
	if (!carpeta || !Number.isInteger(yo) || yo < 1) return;

	pi.registerTool({
		name: "tablero",
		label: "Tablero",
		description: "The shared task board of this parallel delegation: see every card and note, and leave notes the other helpers will read.",
		parameters: PARAMETROS,
		executionMode: "sequential",
		renderCall(args, theme) {
			const p = args as Params;
			return new Text(theme.fg("toolTitle", `▦ tablero · ${p.accion}`), 0, 0);
		},
		async execute(_id, params) {
			const p = params as Params;
			const responder = (t: string, error = false) => ({ content: [{ type: "text" as const, text: t }], details: {}, isError: error });
			try {
				if (p.accion === "nota") {
					if (!p.texto?.trim()) return responder("nota needs texto.", true);
					anotar(carpeta, yo, { nota: p.texto });
				} else if (p.accion !== "ver") return responder("accion must be ver or nota.", true);
				return responder(tableroEnTexto(leerTablero(carpeta), yo));
			} catch (e) {
				return responder(`The board could not be used: ${(e as Error).message}`, true);
			}
		},
	});
}
