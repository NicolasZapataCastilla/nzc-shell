import { unaVez } from "../lib/una-vez.ts";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";

type Bloque = { type?: string; text?: string; name?: string; arguments?: unknown; thinking?: string };
type Mensaje = { role?: string; content?: string | Bloque[]; toolName?: string };

const tokens = (texto: string) => Math.round(texto.length / 4);
const largo = (c: Mensaje["content"]) => (typeof c === "string" ? c.length : JSON.stringify(c ?? "").length);
const fmt = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(".", ",").replace(",0", "")} ${n >= 2_000_000 ? "millones" : "millón"}` : n >= 1000 ?`${(n / 1000).toFixed(1).replace(".", ",")} mil` : String(n));
const pct = (n: number, total: number) => (total > 0 ? `${Math.round((n / total) * 100)} %` : "");

export function reparto(
	uso: { tokens?: number | null; contextWindow?: number; percent?: number | null } | undefined,
	herramientas: { name: string; description?: string; parameters?: unknown }[],
	mensajes: Mensaje[],
): string {
	const usos = new Map<string, number>();
	const salidas = new Map<string, { tokens: number; veces: number }>();
	let tuyos = 0, respuestas = 0, otros = 0;
	for (const m of mensajes) {
		if (m.role === "toolResult") {
			const s = salidas.get(m.toolName ?? "?") ?? { tokens: 0, veces: 0 };
			s.tokens += Math.round(largo(m.content) / 4);
			s.veces++;
			salidas.set(m.toolName ?? "?", s);
		} else if (m.role === "user") tuyos += Math.round(largo(m.content) / 4);
		else if (m.role === "assistant") {
			respuestas += Math.round(largo(m.content) / 4);
			if (Array.isArray(m.content)) for (const b of m.content) if (b.type === "toolCall" && b.name) usos.set(b.name, (usos.get(b.name) ?? 0) + 1);
		} else otros += Math.round(largo(m.content) / 4);
	}
	const defs = herramientas
		.map((h) => ({ nombre: h.name, tokens: tokens(JSON.stringify({ name: h.name, description: h.description, parameters: h.parameters })), usos: usos.get(h.name) ?? 0 }))
		.sort((a, b) => b.tokens - a.tokens);
	const totalDefs = defs.reduce((a, d) => a + d.tokens, 0);
	const totalSalidas = [...salidas.values()].reduce((a, s) => a + s.tokens, 0);
	const usado = uso?.tokens ?? 0;
	const ventana = uso?.contextWindow ?? 0;
	const sistema = Math.max(0, usado - totalDefs - totalSalidas - tuyos - respuestas - otros);

	const p: string[] = [];
	p.push(`**Usado:** ${fmt(usado)} de ${fmt(ventana)} tokens${uso?.percent != null ? ` (${Math.round(uso.percent)} %)` : ""}. El reparto es aproximado: 1 token ≈ 4 letras.`);
	p.push("");
	p.push("| Qué | Tokens | Del usado |");
	p.push("|---|---:|---:|");
	p.push(`| Instrucciones del sistema, reglas y lo que suma el puente del proveedor | ≈ ${fmt(sistema)} | ${pct(sistema, usado)} |`);
	p.push(`| Definiciones de las herramientas (${defs.length}) | ≈ ${fmt(totalDefs)} | ${pct(totalDefs, usado)} |`);
	p.push(`| Lo que devolvieron las herramientas | ≈ ${fmt(totalSalidas)} | ${pct(totalSalidas, usado)} |`);
	p.push(`| Tus mensajes | ≈ ${fmt(tuyos)} | ${pct(tuyos, usado)} |`);
	p.push(`| Respuestas del agente | ≈ ${fmt(respuestas)} | ${pct(respuestas, usado)} |`);
	if (otros) p.push(`| Resúmenes y otros | ≈ ${fmt(otros)} | ${pct(otros, usado)} |`);
	p.push("");
	p.push("## Costo de cada herramienta");
	p.push("La definición va en **cada** pedido, se use o no. Las que pesan mucho y no se usan son candidatas a apagarse en ese entorno.");
	p.push("");
	p.push("| Herramienta | Definición | Usos aquí | Devolvió |");
	p.push("|---|---:|---:|---:|");
	for (const d of defs) {
		const s = salidas.get(d.nombre);
		p.push(`| ${d.nombre} | ≈ ${fmt(d.tokens)} | ${d.usos} | ${s ? "≈ " + fmt(s.tokens) : "·"} |`);
	}
	for (const [nombre, s] of salidas) if (!defs.some((d) => d.nombre === nombre)) p.push(`| ${nombre} (ya no activa) | · | ${s.veces} | ≈ ${fmt(s.tokens)} |`);
	return p.join("\n");
}

export default function espacio(pi: ExtensionAPI): void {
	const mostrar = async (ctx: ExtensionCommandContext) => {
		const activas = new Set(pi.getActiveTools());
		const herramientas = pi.getAllTools().filter((h) => activas.has(h.name));
		const mensajes = ctx.sessionManager
			.buildContextEntries()
			.filter((e) => (e as { type?: string }).type === "message")
			.map((e) => (e as { message: Mensaje }).message);
		const usos = new Map<string, number>();
		for (const m of mensajes) {
			if (m.role === "assistant" && Array.isArray(m.content)) for (const b of m.content) if (b.type === "toolCall" && b.name) usos.set(b.name, (usos.get(b.name) ?? 0) + 1);
		}
		const arranque = acciones().arranque?.(ctx, usos);
		const markdown = (arranque ? `${arranque}\n\n## La conversación\n\n` : "") + reparto(ctx.getContextUsage(), herramientas, mensajes);
		const ok = acciones().abrirTexto?.({ id: "contexto", titulo: "EN QUÉ SE VA EL CONTEXTO", subtitulo: "ahora, en esta conversación", markdown });
		if (!ok) {
			const primeraParte = markdown.split("## Costo")[0]!;
			const resumen = primeraParte
				.split("\n")
				.filter((l) => l.startsWith("| ") && !l.startsWith("| Qué"))
				.map((l) => l.replace(/^\| | \|$/g, "").replace(/ \| /g, " · "));
			ctx.ui.notify([markdown.split("\n")[0]!.replace(/\*\*/g, ""), ...resumen, "Con la ventana más ancha se ve el costo de cada herramienta en el visor."].join("\n"), "info");
		}
	};
	acciones().contexto = mostrar;
	pi.registerCommand("contexto", { description: "En qué se va el contexto de esta conversación", handler: unaVez(async (_a, ctx) => mostrar(ctx)) });
}
