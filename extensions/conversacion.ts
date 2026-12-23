import { unaVez } from "../lib/una-vez.ts";
import { SessionManager, type ExtensionAPI, type ExtensionCommandContext, type SessionInfo } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { aPapelera } from "../lib/papelera.ts";
import { confirmar, elegirConMouse } from "../lib/selector.ts";
import { temaDeConversacion } from "../lib/tema-de-conversacion.ts";

type Ctx = ExtensionCommandContext;
const MAX_LISTA = 30;

function fecha(d: Date): string {
	const dos = (n: number) => String(n).padStart(2, "0");
	return `${dos(d.getDate())}/${dos(d.getMonth() + 1)} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

function tema(s: SessionInfo): string {
	return temaDeConversacion(s.name, s.firstMessage, acciones().asociacion?.()?.proyecto);
}

async function conversaciones(ctx: Ctx): Promise<SessionInfo[]> {
	const actual = ctx.sessionManager.getSessionFile();
	const todas = await SessionManager.list(ctx.cwd, ctx.sessionManager.getSessionDir());
	return todas.filter((s) => s.path !== actual && s.messageCount > 0).sort((a, b) => b.modified.getTime() - a.modified.getTime());
}

async function borrar(ctx: Ctx, lista: SessionInfo[]): Promise<void> {
	let ok = 0;
	for (const s of lista) if (await aPapelera(s.path)) ok++;
	if (ok === lista.length) ctx.ui.notify(ok === 1 ? "Conversación enviada a la papelera." : `${ok} conversaciones enviadas a la papelera.`, "info");
	else ctx.ui.notify(`Envié ${ok} de ${lista.length} a la papelera. Las demás no se pudieron borrar (por ahora solo funciona en Windows).`, "warning");
}

async function borrarVarias(ctx: Ctx): Promise<void> {
	const entrar = await confirmar(
		ctx,
		"Modo borrar",
		"Vas a entrar al modo borrar. Marca con clic o Enter las conversaciones que quieras borrar y luego elige \"Borrar marcadas\". Irán a la papelera de reciclaje.",
		{ si: "Entrar al modo borrar", no: "Cancelar" },
	);
	if (!entrar) return;
	const lista = await conversaciones(ctx);
	const marcadas = new Set<string>();
	let cursor: string | undefined;
	for (;;) {
		const fijas = [
			"‹ Volver (sin borrar)",
			`✓ Borrar marcadas (${marcadas.size})`,
			marcadas.size === lista.length ? "☐ Desmarcar todas" : "☑ Marcar todas",
		];
		const filas = lista.map((s) => `${marcadas.has(s.path) ? "☑" : "☐"} ${fecha(s.modified)}  ${tema(s)}`);
		const opciones = [...fijas, ...filas];
		const ancho = Math.min(92, Math.max(...opciones.map((o) => o.length)) + 8);
		const elegido = await elegirConMouse(ctx, "Modo borrar: marca las que quieras borrar", opciones, cursor, { ancho, visibles: 16 });
		if (!elegido || elegido === fijas[0]) return;
		if (elegido === fijas[2]) {
			if (marcadas.size === lista.length) marcadas.clear();
			else for (const s of lista) marcadas.add(s.path);
			cursor = undefined;
			continue;
		}
		if (elegido === fijas[1]) {
			if (marcadas.size === 0) {
				ctx.ui.notify("No marcaste ninguna conversación.", "info");
				continue;
			}
			const elegidas = lista.filter((s) => marcadas.has(s.path));
			const n = elegidas.length;
			const seguro = await confirmar(
				ctx,
				n === 1 ? "¿Borrar 1 conversación?" : `¿Borrar ${n} conversaciones?`,
				"Irán a la papelera de reciclaje; desde ahí se pueden recuperar.",
				{ si: "Sí, borrar", no: "Cancelar", marcarNo: true },
			);
			if (seguro) await borrar(ctx, elegidas);
			return;
		}
		const s = lista[filas.indexOf(elegido)]!;
		if (marcadas.has(s.path)) marcadas.delete(s.path);
		else marcadas.add(s.path);
		cursor = `${marcadas.has(s.path) ? "☑" : "☐"} ${fecha(s.modified)}  ${tema(s)}`;
	}
}

async function historial(ctx: Ctx): Promise<void> {
	for (;;) {
		const lista = (await conversaciones(ctx)).slice(0, MAX_LISTA);
		if (lista.length === 0) {
			ctx.ui.notify("No hay conversaciones anteriores en esta carpeta.", "info");
			return;
		}
		const VARIAS = "Borrar varias…";
		const opciones = [VARIAS, ...lista.map((s) => `${fecha(s.modified)}  ${tema(s)}`)];
		const ancho = Math.min(90, Math.max(...opciones.map((o) => o.length)) + 8);
		const elegido = await elegirConMouse(ctx, "Conversaciones anteriores (la más reciente arriba)", opciones, opciones[1], { ancho });
		if (!elegido) return;
		if (elegido === VARIAS) {
			await borrarVarias(ctx);
			continue;
		}
		const sesion = lista[opciones.indexOf(elegido) - 1]!;
		const menu = ["‹ Volver", "Abrir", "Borrar (va a la papelera)"];
		const accion = await elegirConMouse(ctx, tema(sesion), menu, undefined, { ancho: Math.max(40, tema(sesion).length + 8) });
		if (!accion) return;
		if (accion === menu[1]) {
			await ctx.switchSession(sesion.path);
			return;
		}
		if (accion === menu[2]) {
			const seguro = await confirmar(ctx, "¿Borrar esta conversación?", `${fecha(sesion.modified)}  ${tema(sesion)}\nVa a la papelera de reciclaje; desde ahí se puede recuperar.`, { si: "Sí, borrar", no: "Cancelar", marcarNo: true });
			if (seguro) await borrar(ctx, [sesion]);
		}
	}
}

export default function conversacion(pi: ExtensionAPI): void {
	acciones().historial = historial;
	pi.registerCommand("historial", {
		description: "Abrir o borrar conversaciones anteriores",
		handler: unaVez(async (_args, ctx) => historial(ctx)),
	});
}
