import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { detectDangerous } from "../lib/comandos-colgados.js";

export const LIMITE_S = 120;
export const AVISO_LENTO_S = 300;

const REGLA = [
	"<limite_de_comandos>",
	`Bash commands without an explicit timeout are stopped after ${LIMITE_S} seconds by this environment.`,
	"If a command legitimately needs longer (installs, long builds, big test suites), pass your own timeout parameter.",
	"Never leave servers or watchers running in the foreground of a bash call: start them with the segundo_plano tool.",
	"</limite_de_comandos>",
].join("\n");

export function conLimite<T extends { timeout?: unknown }>(entrada: T): T & { timeout: number } {
	const t = entrada.timeout;
	if (typeof t === "number" && Number.isFinite(t) && t > 0) return entrada as T & { timeout: number };
	return { ...entrada, timeout: LIMITE_S };
}

const corto = (comando: string) => {
	const plano = comando.replace(/\s+/g, " ").trim();
	return plano.length > 80 ? plano.slice(0, 80) + "…" : plano;
};

export default function limite(pi: ExtensionAPI): void {
	const lentos = new Map<string, ReturnType<typeof setTimeout>>();
	let ctxActual: ExtensionContext | undefined;
	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});

	pi.on("tool_call", (evento, ctx) => {
		if (evento.toolName !== "bash") return;
		ctxActual = ctx;
		const entrada = evento.input as { command?: string; timeout?: unknown };
		const veredicto = detectDangerous(entrada.command ?? "") as { block: boolean; reason?: string };
		if (veredicto.block) return { block: true, reason: veredicto.reason };
		Object.assign(entrada, conLimite(entrada));
	});

	pi.on("tool_execution_start", (evento, ctx) => {
		if (evento.toolName !== "bash") return;
		ctxActual = ctx;
		const comando = (evento.args as { command?: string })?.command ?? "";
		const reloj = setTimeout(() => {
			lentos.delete(evento.toolCallId);
			ctxActual?.ui.notify(`Un comando del agente lleva ${AVISO_LENTO_S / 60} minutos: ${corto(comando)}`, "warning");
		}, AVISO_LENTO_S * 1000);
		reloj.unref?.();
		lentos.set(evento.toolCallId, reloj);
	});

	pi.on("tool_execution_end", (evento) => {
		const reloj = lentos.get(evento.toolCallId);
		if (reloj) clearTimeout(reloj);
		lentos.delete(evento.toolCallId);
	});

	pi.on("session_shutdown", () => {
		for (const reloj of lentos.values()) clearTimeout(reloj);
		lentos.clear();
	});

	pi.on("before_agent_start", (evento) => {
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		if (!(opciones.appendSystemPrompt ?? "").includes(REGLA)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${REGLA}` : REGLA;
		return undefined;
	});
}
