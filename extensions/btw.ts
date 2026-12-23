import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { pedirTexto } from "../lib/selector.ts";
import { correr } from "../lib/subagentes.ts";
import type { Puesto } from "../lib/puestos.ts";

const TOPE = 3000;

const PUESTO: Puesto = {
	id: "consulta",
	nombre: "al margen",
	descripcion: "Consulta rápida al margen de la conversación",
	herramientas: ["read", "grep", "find", "ls", "web_search", "fetch_content"],
	nivel: "servicio",
	instrucciones:
		"You answer a quick side question for the user, apart from their main conversation. You are read-only. Answer briefly and directly in the user's language; read files or search the web only if the question needs it.",
	escritor: false,
	archivo: "",
};

function contexto(ctx: ExtensionContext): string {
	let pedido = "";
	let respuesta = "";
	for (const e of ctx.sessionManager.getEntries() as { type?: string; message?: { role?: string; content?: unknown } }[]) {
		if (e.type !== "message" || !e.message) continue;
		const c = e.message.content;
		const texto = typeof c === "string" ? c : Array.isArray(c) ? c.filter((x: { type?: string }) => x.type === "text").map((x: { text?: string }) => x.text ?? "").join("\n") : "";
		if (!texto.trim()) continue;
		if (e.message.role === "user") pedido = texto;
		else if (e.message.role === "assistant") respuesta = texto;
	}
	const corto = (t: string, n: number) => (t.length > n ? "…" + t.slice(-n) : t);
	if (!pedido && !respuesta) return "";
	return `Context from the main conversation (only the last exchange, trimmed):\n[User] ${corto(pedido, TOPE / 3)}\n[Assistant] ${corto(respuesta, (TOPE * 2) / 3)}\n\n`;
}

async function consultar(pi: ExtensionAPI, ctx: ExtensionCommandContext, args: string): Promise<void> {
	let pregunta = args.trim();
	if (!pregunta) pregunta = (await pedirTexto(ctx, "Consulta al margen (no se suma a la conversación)", "Escribe tu pregunta"))?.trim() ?? "";
	if (!pregunta) return;
	const abrir = (markdown: string) => acciones().abrirTexto?.({ id: "btw", titulo: "CONSULTA AL MARGEN", subtitulo: pregunta, markdown }) ?? false;
	if (!abrir("_Consultando…_")) ctx.ui.notify("Consultando al margen… la respuesta aparecerá en un aviso.", "info");
	const r = await correr(PUESTO, `${contexto(ctx)}Side question: ${pregunta}`, ctx, pi.getThinkingLevel());
	const pie = `\n\n---\n_${r.modelo} · US$ ${r.costo.toFixed(4)} · no se sumó a la conversación principal_`;
	const texto = r.ok ? r.texto : `No se pudo responder: ${r.error ?? "error desconocido"}`;
	if (!abrir(texto + pie)) ctx.ui.notify(texto.slice(0, 600), r.ok ? "info" : "warning");
}

export default function btw(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	const manejar = async (args: string, ctx: ExtensionCommandContext) => consultar(pi, ctx, args);
	pi.registerCommand("btw", { description: "Consulta rápida al margen, sin sumarla a la conversación (/btw <pregunta>)", handler: manejar });
	acciones().btw = (ctx) => consultar(pi, ctx, "");
}
