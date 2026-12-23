import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { readFileSync } from "node:fs";
import { escribirSeguro } from "../lib/escribir.ts";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { abiertaPorOtra } from "../lib/sesiones.ts";
import { ponerModo, retomarModoGuardado } from "../lib/modo.ts";

const AJUSTES = join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent"), "settings.json");

function guardarAjustes(cambios: Record<string, string>): void {
	try {
		const actual = JSON.parse(readFileSync(AJUSTES, "utf8")) as Record<string, unknown>;
		if (Object.entries(cambios).every(([k, v]) => actual[k] === v)) return;
		escribirSeguro(AJUSTES, JSON.stringify({ ...actual, ...cambios }, null, 2) + "\n");
	} catch {
	}
}

export default function inicio(pi: ExtensionAPI): void {
	let dePersona = false;
	pi.on("model_select", (evento) => {
		const m = (evento as { model?: { provider?: string; id?: string } }).model;
		if (dePersona && m?.provider && m.id) guardarAjustes({ defaultProvider: m.provider, defaultModel: m.id });
	});
	pi.on("thinking_level_select", (evento, ctx) => {
		const nivel = (evento as { level?: string }).level;
		if (dePersona && nivel && ctx.model?.reasoning) guardarAjustes({ defaultThinkingLevel: nivel });
	});

	pi.on("session_start", (evento, ctx) => {
		if ((evento as { reason?: string }).reason === "reload") return;
		retomarModoGuardado();
		if (ctx.mode !== "tui") return;
		dePersona = false;
		const normalSinGuardar = () => { if (process.env.OA_MODO_INICIAL !== "plan") ponerModo("normal", false); };
		if (process.env.GENTLE_PI_AGENTS_CHILD === "1") return normalSinGuardar();
		if (basename(dirname(ctx.cwd)).endsWith("-ramas")) return;
		if (abiertaPorOtra(ctx.cwd, ctx.sessionManager.getSessionId())) return normalSinGuardar();
		dePersona = true;
	});
}
