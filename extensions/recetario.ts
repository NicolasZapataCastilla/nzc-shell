import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { type ExtensionAPI, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";
import { archivos } from "../lib/estadisticas.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { DIAS_QUE_SE_MIRAN, guardarReceta, notaRepetido, nombreValido, type Pedido, pedidosDe, pedidosRepetidos, type Repetido, recetaEnMarkdown, recetas } from "../lib/recetario.ts";
import { elegirConMouse } from "../lib/selector.ts";
import { abiertaPorOtra } from "../lib/sesiones.ts";

const carpetaRecetas = () => join(getAgentDir(), "prompts");
const archivoSugeridos = () => join(getAgentDir(), "recetario.json");
const sugeridos = (): string[] => {
	try {
		return (JSON.parse(readFileSync(archivoSugeridos(), "utf8")) as { sugeridos?: string[] }).sugeridos ?? [];
	} catch {
		return [];
	}
};
const anotarSugerido = (clave: string) => writeFileSync(archivoSugeridos(), `${JSON.stringify({ sugeridos: [...sugeridos(), clave].slice(-200) }, null, 2)}\n`, "utf8");

const responderAlModelo = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });

async function pedidosRecientes(sinEsta: string): Promise<Pedido[]> {
	const desde = Date.now() - DIAS_QUE_SE_MIRAN * 24 * 60 * 60 * 1000;
	const lista: Pedido[] = [];
	for (const ruta of archivos(join(getAgentDir(), "sessions"))) {
		try {
			if (statSync(ruta).mtimeMs < desde || (sinEsta && ruta.includes(sinEsta))) continue;
			lista.push(...pedidosDe(await readFile(ruta, "utf8"), ruta, desde));
		} catch {
		}
	}
	return lista;
}

export default function recetario(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	let candidato: Repetido | undefined;

	const dePersona = (ctx: ExtensionContext) =>
		ctx.hasUI && basename(dirname(ctx.cwd)) !== "worktrees" && process.env.GENTLE_PI_AGENTS_CHILD !== "1" && !abiertaPorOtra(ctx.cwd, ctx.sessionManager.getSessionId());

	pi.registerTool({
		name: "recetario",
		exposure: "deferred",
		label: "Recetario",
		description: enEspanol(
			"recetario, guardar pedido como comando",
			"Save a request the person repeats as their own /command (a Pi prompt template), or list the saved ones. guardar asks the person to confirm with a click. Write the request so it works on its own later; put $1 (or $@ for everything) where what they type after the command goes.",
		),
		promptSnippet: "Save a repeated request as the person's own /command",
		parameters: {
			type: "object",
			additionalProperties: false,
			required: ["accion"],
			properties: {
				accion: { type: "string", enum: ["guardar", "listar"] },
				nombre: { type: "string", description: "For guardar: the command name, lowercase letters, numbers and hyphens (2 to 40), in the person's language." },
				descripcion: { type: "string", description: "For guardar: one short line shown when typing /, saying what it delivers." },
				pedido: { type: "string", description: "For guardar: the full request text, with $1 or $@ where the argument goes." },
				argumento: { type: "string", description: "For guardar, optional: hint for the argument, <required> or [optional]." },
				reemplazar: { type: "boolean", description: "For guardar: replace a command of the same name, only if the person asked to." },
			},
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const p = params as unknown as { accion: string; nombre?: string; descripcion?: string; pedido?: string; argumento?: string; reemplazar?: boolean };
			if (p.accion === "listar") {
				const r = recetas(carpetaRecetas());
				return responderAlModelo(r.length ? r.map((x) => `/${x.nombre}: ${x.descripcion}`).join("\n") : "No saved commands yet.");
			}
			const nombre = (p.nombre ?? "").trim();
			if (!nombreValido(nombre)) return responderAlModelo(`"${nombre}" is not a valid command name: lowercase letters, numbers and single hyphens, 2 to 40 characters.`);
			if (!p.pedido?.trim() || !p.descripcion?.trim()) return responderAlModelo("guardar needs descripcion and pedido.");
			const propio = pi.getCommands().find((c) => c.name === nombre && (c as { source?: string }).source !== "prompt");
			if (propio) return responderAlModelo(`/${nombre} is already a command of the environment. Choose another name.`);
			if (!ctx.hasUI) return responderAlModelo("This session has no screen for the person to confirm. Tell them the command you would save and stop.");
			const elegido = await elegirConMouse(ctx, `Guardar el comando /${nombre}`, ["Guardar", "Cancelar"], "Guardar", {
				ancho: 70,
				detalle: [p.descripcion.trim(), "", ...p.pedido.trim().split("\n").slice(0, 6)],
			});
			if (elegido !== "Guardar") return responderAlModelo("The person did not save it. Do not insist.");
			const motivo = guardarReceta(carpetaRecetas(), nombre, recetaEnMarkdown({ descripcion: p.descripcion, pedido: p.pedido, argumento: p.argumento }), !!p.reemplazar);
			if (motivo) return responderAlModelo(motivo);
			return responderAlModelo(`Saved: /${nombre}. Tell the person it works after reloading the environment (/ayuda → Ayuda → Recargar nzc-shell), in every project, and that they can write it followed by ${p.argumento?.trim() ? "the argument" : "nothing else"}.`);
		},
	});

	pi.on("session_start", (_e, ctx) => {
		candidato = undefined;
		if (!dePersona(ctx)) return;
		const esta = ctx.sessionManager.getSessionId();
		void pedidosRecientes(esta).then((pedidos) => {
			const ya = new Set(sugeridos());
			candidato = pedidosRepetidos(pedidos).find((r) => !ya.has(r.clave));
			});
	});

	pi.on("before_agent_start", () => {
		const r = candidato;
		if (!r || !existsSync(getAgentDir())) return undefined;
		candidato = undefined;
		anotarSugerido(r.clave);
		const activas = pi.getActiveTools();
		if (!activas.includes("recetario")) pi.setActiveTools([...activas, "recetario"]);
		return { message: { customType: "recetario-sugerencia", content: notaRepetido(r), display: false } };
	});
}
