import { unaVez } from "../lib/una-vez.ts";
import { VERSION, type ExtensionAPI, type ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { avisoDeComandos, CATALOGO, sinClasificar, VISIBLES } from "../lib/comandos-catalogo.ts";
import { acciones } from "../lib/acciones.ts";
import { pedirTexto } from "../lib/selector.ts";

type Ctx = ExtensionCommandContext;

export { VISIBLES };

const nombreDe = (v: string) => v.replace(/^\//, "").split(/\s/)[0]!;

export function filtrar<T extends { value: string; label: string; description?: string }>(items: T[], propios: ReadonlySet<string> = new Set()): T[] {
	return items.filter((i) => VISIBLES.has(nombreDe(i.value)) || propios.has(nombreDe(i.value)));
}

async function nombrar(pi: ExtensionAPI, ctx: Ctx, dado?: string): Promise<void> {
	const actual = ctx.sessionManager.getSessionName?.();
	const nombre = dado?.trim() || (await pedirTexto(ctx, "Nombre de esta conversación (se ve en ☰ Historial)", actual ? `Ahora se llama «${actual}»` : "Por ejemplo: ventas de noviembre"))?.trim();
	if (!nombre) return;
	pi.setSessionName(nombre);
	ctx.ui.notify(`Esta conversación se llama "${nombre}".`, "info");
}

function compactar(ctx: Ctx): void {
	ctx.compact();
	ctx.ui.notify("Compactando: resumiendo la conversación para liberar espacio…", "info");
}

const DE_PI = new Set(Object.entries(CATALOGO).filter(([, x]) => x.origen === "pi").map(([n]) => n));

export function comandoDesconocido(texto: string, conocidos: Iterable<string>): string | undefined {
	const m = texto.trim().match(/^\/([a-zA-Z][\w:.-]*)(\s|$)/);
	if (!m) return undefined;
	const nombre = m[1]!;
	if (DE_PI.has(nombre)) return undefined;
	for (const c of conocidos) if (c === nombre) return undefined;
	return nombre;
}

export default function comandos(pi: ExtensionAPI): void {
	pi.on("input", (evento, ctx) => {
		if (evento.source !== "interactive") return { action: "continue" };
		const nombre = comandoDesconocido(evento.text, pi.getCommands().map((c) => c.name));
		if (!nombre) return { action: "continue" };
		const limpiar = /^(clear|reset|limpiar|nueva|nuevo)$/i.test(nombre);
		ctx.ui.notify(
			limpiar
				? `"/${nombre}" no existe en nzc-shell y no se envió. Para empezar una conversación limpia usa "+ Nueva", arriba del chat.`
				: `"/${nombre}" no existe en nzc-shell y no se envió a la IA. Todo lo que se puede hacer está en /ayuda.`,
			"warning",
		);
		return { action: "handled" };
	});
	pi.on("session_start", (evento, ctx) => {
		if (ctx.mode !== "tui") return;
		if ((evento as { reason?: string }).reason !== "reload") {
			const nuevos = sinClasificar(pi.getCommands().filter((c) => !["skill", "prompt"].includes(String((c as { source?: string }).source))).map((c) => c.name));
			const aviso = avisoDeComandos(nuevos, VERSION);
			if (aviso) ctx.ui.notify(aviso, "warning");
		}
		ctx.ui.addAutocompleteProvider((actual) => ({
			triggerCharacters: (actual as { triggerCharacters?: string[] }).triggerCharacters,
			async getSuggestions(lineas, fila, columna, opciones) {
				const sugerencias = await actual.getSuggestions(lineas, fila, columna, opciones);
				const antes = (lineas[fila] ?? "").slice(0, columna);
				if (!sugerencias || !/^\/[^\s]*$/.test(antes)) return sugerencias;
				const propios = new Set(pi.getCommands().filter((c) => (c as { source?: string }).source === "prompt").map((c) => c.name));
				return { ...sugerencias, items: filtrar(sugerencias.items, propios) };
			},
			applyCompletion: (lineas, fila, columna, item, prefijo) => actual.applyCompletion(lineas, fila, columna, item, prefijo),
			shouldTriggerFileCompletion: (lineas, fila, columna) => actual.shouldTriggerFileCompletion?.(lineas, fila, columna) ?? true,
		}));
	});

	pi.registerCommand("nombrar", { description: "Ponerle nombre a esta conversación (/nombrar <nombre>)", handler: unaVez(async (a, ctx) => nombrar(pi, ctx, a)) });
	pi.registerCommand("compactar", { description: "Compactar: resumir la conversación para liberar espacio", handler: unaVez(async (_a, ctx) => compactar(ctx)) });

	acciones().nombrar = (ctx) => nombrar(pi, ctx);
	acciones().recargar = async (ctx) => { await ctx.reload(); };
}
