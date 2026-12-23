import { type ExtensionAPI, getAgentDir, hasTrustRequiringProjectResources, ProjectTrustStore } from "@earendil-works/pi-coding-agent";
import { relative, resolve } from "node:path";
import { destinoMemoria } from "../memoriam/pi/capa/memoria.ts";
import { avisoDeReglas, queTrae, reglasParaAvisar } from "../lib/confianza.ts";
import { hooksDeLaCarpeta } from "../lib/de-fuera.ts";
import { elegir } from "../lib/selector.ts";
import { carpetasDeSkillsDeClaude, decidirSkillsDeClaude } from "../lib/skills-de-claude.ts";

const OPCIONES = {
	siempre: "Confiar en esta carpeta (recordarlo)",
	ahora: "Confiar solo esta vez",
	nunca: "No confiar (recordarlo)",
	hoyNo: "No confiar solo esta vez",
};

function recordado(cwd: string): boolean | null {
	try {
		return new ProjectTrustStore(getAgentDir()).get(cwd);
	} catch {
		return null;
	}
}

function recordar(cwd: string, confia: boolean): void {
	try {
		new ProjectTrustStore(getAgentDir()).set(cwd, confia);
	} catch {
	}
}

export default function confianza(pi: ExtensionAPI): void {
	const global = globalThis as unknown as Record<symbol, Map<string, boolean> | undefined>;
	const clave = Symbol.for("organizacion-agentica.confianza.skills-de-claude");
	global[clave] ??= new Map<string, boolean>();
	const deEstaSesion = global[clave];

	pi.on("project_trust", async (evento, ctx) => {
		if (!ctx.hasUI) return { trusted: "undecided" };
		const cosas = queTrae(evento.cwd);
		const hooks = hooksDeLaCarpeta(evento.cwd);
		const titulo = [
			"¿Confías en esta carpeta?",
			evento.cwd,
			"",
			`Trae su propia configuración para el agente: ${cosas.length ? cosas.join(", ") : "archivos en .pi"}.`,
			...(hooks.length ? ["Lo que hace su código, revisado ahora:", ...hooks.slice(0, 6).map((h) => `  ${h.length > 110 ? `${h.slice(0, 109)}…` : h}`), ...(hooks.length > 6 ? [`  y ${hooks.length - 6} más`] : [])] : []),
			"Si confías, se carga. Si no, el agente trabaja igual pero sin ella.",
			"Confía solo en carpetas tuyas o de quien conoces.",
		].join("\n");
		const eleccion = await ctx.ui.select(titulo, Object.values(OPCIONES));
		if (eleccion === OPCIONES.siempre) return { trusted: "yes", remember: true };
		if (eleccion === OPCIONES.ahora) return { trusted: "yes" };
		if (eleccion === OPCIONES.nunca) return { trusted: "no", remember: true };
		return { trusted: "no" };
	});

	pi.on("resources_discover", async (evento, ctx) => {
		const carpetas = carpetasDeSkillsDeClaude(evento.cwd);
		if (!carpetas.length) return;
		const carpeta = resolve(evento.cwd).toLowerCase();
		const piPregunto = hasTrustRequiringProjectResources(evento.cwd);
		let decision = decidirSkillsDeClaude({
			piPregunto,
			confiadaPorPi: ctx.isProjectTrusted(),
			recordado: piPregunto ? null : recordado(evento.cwd),
			deEstaSesion: deEstaSesion.get(carpeta),
			conPantalla: ctx.hasUI,
		});
		if (decision === "preguntar") {
			const titulo = [
				"¿Confías en esta carpeta?",
				evento.cwd,
				"",
				`Trae skills de Claude Code: ${carpetas.map((c) => relative(evento.cwd, c)).join(", ")}.`,
				"Si confías, el agente puede usarlas. Si no, trabaja igual pero sin ellas.",
				"Confía solo en carpetas tuyas o de quien conoces.",
			].join("\n");
			const eleccion = await elegir(ctx, titulo, Object.values(OPCIONES));
			const confia = eleccion === OPCIONES.siempre || eleccion === OPCIONES.ahora;
			if (eleccion === OPCIONES.siempre || eleccion === OPCIONES.nunca) recordar(evento.cwd, confia);
			else deEstaSesion.set(carpeta, confia);
			decision = confia ? "cargar" : "no";
		}
		return decision === "cargar" ? { skillPaths: carpetas } : undefined;
	});

	pi.on("session_start", (evento, ctx) => {
		if (!ctx.hasUI || (evento.reason !== "startup" && evento.reason !== "resume")) return;
		const destino = destinoMemoria(ctx.cwd);
		const aviso = avisoDeReglas(reglasParaAvisar(ctx.cwd, destino.tipo === "proyecto" ? destino.carpeta : undefined));
		if (aviso) ctx.ui.notify(aviso, "info");
	});
}
