import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { matchesKey, truncateToWidth, visibleWidth, wrapTextWithAnsi, type OverlayAnchor, type TuiMouseEvent } from "@earendil-works/pi-tui";
import { acciones } from "../lib/acciones.ts";
import { basename, dirname } from "node:path";
import { guardarDiseno, leerDiseno } from "../lib/diseno.ts";

const ANCHO = 58;
const VERSION = 9;

type Zona = "centro" | "columnas" | "panel-arriba" | "panel-abajo" | "visor" | "chat-arriba" | "chat-proyecto" | "chat" | "chat-abajo";
type Paso = { zona: Zona; titulo: string; texto: string[]; arriba?: string; abajo?: string };

function pasos(): Paso[] {
	return [
		{
			zona: "centro",
			titulo: "Bienvenido a nzc-shell",
			texto: [
				"Tu taller de trabajo con IA. Tus proyectos viven en la carpeta Proyectos, de dos tipos:",
				"",
				"Monolítico: un solo trabajo, en una carpeta.",
				"Modular: partes que comparten la memoria.",
				"Si uno crece, pasa a Modular con un clic.",
				"",
				"Te muestro dónde está cada cosa: primero el chat y después el panel, pestaña por pestaña. Si no sabes qué hacer, escribe /ayuda.",
			],
		},
		{
			zona: "columnas",
			titulo: "La pantalla",
			texto: ["Izquierda (naranja): tus archivos y lo que pasa. Centro (verde): el visor, para leer y editar. Derecha (morado): el chat y, debajo, la barra con tu modelo y tu cupo."],
		},
		{
			zona: "chat",
			titulo: "Hablar con el agente",
			texto: ["Escribe en el cuadro y presiona Enter: el agente trabaja en tus archivos. Antes de algo sin vuelta atrás, te pregunta."],
		},
		{
			zona: "chat-abajo",
			titulo: "La barra",
			texto: ["Debajo del cuadro, tu modelo y el modo: Normal, YOLO o Plan (en Plan, la IA propone y nada cambia hasta que apruebas). En la segunda fila, cuánto llevas: ctx es esta conversación; 5h y 7d, el cupo de tu cuenta."],
		},
		{
			zona: "chat-proyecto",
			titulo: "Tu proyecto y sus propósitos",
			texto: ["Con un clic en 👤 creas tu proyecto: va en tu carpeta Proyectos, en Monolítico si es un solo trabajo y en Modular si tiene partes que se unen; si uno monolítico crece, el mismo 👤 lo pasa a Modular con todo lo que tiene. Cada meta con final dentro de él es un propósito (en un evento, «Lugar y fecha» o «Presupuesto»), con su nota de avance para retomarlo otro día."],
		},
		{
			zona: "chat-arriba",
			titulo: "Cuando algo sale mal",
			texto: ["Aquí, ☰ Historial retoma una conversación y + Nueva empieza otra. Esc detiene al agente, y para deshacer lo que hizo la IA está PUNTOS, en GIT. Casi todo tiene arreglo."],
		},
		{
			zona: "panel-arriba",
			arriba: "archivos",
			titulo: "ARCHIVOS",
			texto: ["Las carpetas y archivos de tu proyecto. Un clic en un archivo lo abre en el visor, para leerlo o editarlo."],
		},
		{
			zona: "panel-arriba",
			arriba: "memoria",
			titulo: "MEMORIA",
			texto: ["La IA guarda lo que le pides recordar (\"Guarda: la reunión es los lunes\"), y si ve algo que vale la pena, te pregunta con un clic si lo guarda. Aquí lo ves y lo corriges. Cuando la corriges a ella, anota el error para no repetirlo."],
		},
		{
			zona: "panel-arriba",
			arriba: "git",
			titulo: "GIT",
			texto: ["💾 Guardar cambios guarda tu trabajo, y en PUNTOS, ↶ Deshacer vuelve atrás lo que hizo la IA, pedido por pedido."],
		},
		{
			zona: "panel-arriba",
			arriba: "pr",
			titulo: "UNIR",
			texto: ["Pide «abre otra sesión con el propósito Presupuesto» y una pestaña nueva trabaja en una copia de tu proyecto, en ▸ worktrees, sin tocar tus archivos. Puedes tener varias a la vez. Cuando una termina, te pide unir: aquí ves qué cambió, archivo por archivo, y decides si la unes, si sigue trabajando o si la rechazas."],
		},
		{
			zona: "panel-arriba",
			arriba: "orquestacion",
			titulo: "ORQUESTACIÓN",
			texto: ["El modelo con quien conversas hace el trabajo. Si pides ayudantes (\"que lo construya otro modelo\", \"dos en paralelo\"), entran los demás niveles: Bajo construye y Medio revisa. Aquí eliges el modelo de cada nivel con un clic; si uno se queda sin cupo, entra otro de tus cuentas."],
		},
		{
			zona: "panel-abajo",
			abajo: "main",
			titulo: "MAIN",
			texto: ["Las TAREAS que cumple la IA, en AGENTES AHORA quiénes trabajan en este momento, tus CUENTAS con su consumo y las INTEGRACIONES. Ahí, 🧩 Skills y hooks le enseña tu forma de hacer algo, y los MCP son los programas de afuera que la IA puede usar, como el navegador: arrancan apagados para no gastar, los prendes con /mcps, y la IA te pide prender uno cuando lo necesita."],
		},
		{
			zona: "panel-abajo",
			abajo: "proyectos",
			titulo: "PROYECTOS",
			texto: ["Cada proyecto con sus pestañas abiertas y sus propósitos; las que te necesitan, arriba. Un clic en una pestaña te lleva a ella."],
		},
		{
			zona: "centro",
			titulo: "Listo",
			texto: [
				"Cada tema, paso a paso, en las ocho guías: /ayuda → Ayuda → Manual. Este recorrido también está en /ayuda → Ayuda, y en /ayuda → Ayuda → Versión actualizas o quitas nzc-shell.",
				"",
				"Ya puedes empezar.",
			],
		},
	];
}

function lugar(zona: Zona, columnas: number): { anchor: OverlayAnchor; offsetX: number; offsetY: number } {
	const centro = { anchor: "center" as OverlayAnchor, offsetX: 0, offsetY: 0 };
	const panel = acciones().anchoPanel?.() ?? 0;
	const chat = acciones().anchoChat?.() ?? 64;
	const libre = columnas - panel - chat;
	if (zona === "panel-arriba" || zona === "panel-abajo") {
		if (panel < 10 || columnas - panel < ANCHO + 2) return centro;
		return zona === "panel-arriba" ? { anchor: "top-left", offsetX: panel + 1, offsetY: 3 } : { anchor: "bottom-left", offsetX: panel + 1, offsetY: -3 };
	}
	if (zona === "visor") return libre >= ANCHO + 2 ? { anchor: "center", offsetX: Math.round((panel - chat) / 2), offsetY: 0 } : centro;
	if (zona === "chat-arriba" || zona === "chat-proyecto" || zona === "chat" || zona === "chat-abajo") {
		if (libre < ANCHO + 2) return centro;
		const x = -(chat + 1);
		return zona === "chat-arriba" || zona === "chat-proyecto" ? { anchor: "top-right", offsetX: x, offsetY: 1 } : zona === "chat" ? { anchor: "right-center", offsetX: x, offsetY: 0 } : { anchor: "bottom-right", offsetX: x, offsetY: -1 };
	}
	return centro;
}

const FLECHA: Record<Zona, string> = { centro: "", columnas: "", "panel-arriba": "◀ ", "panel-abajo": "◀ ", visor: "", "chat-arriba": "▶ ", "chat-proyecto": "▶ ", chat: "▶ ", "chat-abajo": "▶ " };

function mostrar(ctx: ExtensionContext, saltable: boolean): Promise<void> {
	const lista = pasos();
	let i = 0;
	let columnas = 120;
	const cerrar = () => {
		acciones().resaltar?.(undefined);
		acciones().verPestana?.("archivos", acciones().primerosPasos?.lista().some((p) => !p.hecho) ? "main" : "proyectos");
	};
	return ctx.ui
		.custom<void>(
			(tui, tema, _teclas, listo) => {
				columnas = tui.terminal?.columns ?? columnas;
				let botones: { desde: number; hasta: number; que: "anterior" | "siguiente" | "saltar" }[] = [];
				let filaPie = -1;
				const ir = (k: number) => {
					i = Math.max(0, Math.min(lista.length - 1, k));
					acciones().verPestana?.(lista[i]!.arriba, lista[i]!.abajo);
					acciones().resaltar?.(lista[i]!.zona === "centro" ? undefined : lista[i]!.zona);
					tui.requestRender();
				};
				const siguiente = () => (i < lista.length - 1 ? ir(i + 1) : listo());
				const anterior = () => i > 0 && ir(i - 1);
				ir(0);
				const borde = (t: string) => tema.fg("borderAccent", t);
				const fila = (contenido: string, ancho: number) => {
					const corto = truncateToWidth(contenido, ancho - 4, "…");
					return borde("│ ") + corto + " ".repeat(Math.max(0, ancho - 4 - visibleWidth(corto))) + borde(" │");
				};
				return {
					render(ancho: number): string[] {
						columnas = tui.terminal?.columns ?? columnas;
						const p = lista[i]!;
						const interior = ancho - 4;
						const resaltar = (t: string) => t.replace(/(^|\s)(\/[a-z-]+)/g, (_m, a, c) => a + tema.bold(tema.fg("accent", c)));
						const cuerpo = p.texto.flatMap((t) => (t === "" ? [""] : wrapTextWithAnsi(resaltar(tema.fg("text", t)), interior)));
						const ultimo = i === lista.length - 1;
						const partes: { texto: string; que?: "anterior" | "siguiente" | "saltar" }[] = [];
						if (i > 0) partes.push({ texto: tema.fg("muted", "[ ‹ Anterior ]"), que: "anterior" });
						partes.push({ texto: tema.fg("dim", `${i + 1} de ${lista.length}`) });
						partes.push({ texto: tema.bold(tema.fg("accent", ultimo ? "[ Empezar ]" : "[ Siguiente › ]")), que: "siguiente" });
						if (saltable && !ultimo) partes.push({ texto: tema.fg("dim", "[ Saltar ]"), que: "saltar" });
						botones = [];
						let x = 2;
						for (const parte of partes) {
							const w = visibleWidth(parte.texto);
							if (parte.que) botones.push({ desde: x, hasta: x + w, que: parte.que });
							x += w + 2;
						}
						const pie = partes.map((q) => q.texto).join("  ");
						const lineas = [
							borde("╭" + "─".repeat(ancho - 2) + "╮"),
							fila(tema.bold(tema.fg("accent", FLECHA[p.zona] + p.titulo)), ancho),
							fila("", ancho),
							...cuerpo.map((l) => fila(l, ancho)),
							fila("", ancho),
							fila(pie, ancho),
							borde("╰" + "─".repeat(ancho - 2) + "╯"),
						];
						filaPie = lineas.length - 2;
						return lineas;
					},
					invalidate() {},
					handleInput(datos: string) {
						if (matchesKey(datos, "enter") || datos === " " || datos === "\x1b[C") siguiente();
						else if (datos === "\x1b[D") anterior();
						else if (datos === "\x1b" && saltable) listo();
					},
					handleMouse(evento: TuiMouseEvent) {
						if (evento.type !== "click") return { handled: true };
						const boton = evento.y === filaPie ? botones.find((b) => evento.x >= b.desde && evento.x < b.hasta) : undefined;
						if (boton?.que === "anterior") anterior();
						else if (boton?.que === "saltar") listo();
						else siguiente();
						return { handled: true };
					},
				};
			},
			{
				overlay: true,
				overlayOptions: {
					width: ANCHO,
					get anchor() { return lugar(lista[i]!.zona, columnas).anchor; },
					get offsetX() { return lugar(lista[i]!.zona, columnas).offsetX; },
					get offsetY() { return lugar(lista[i]!.zona, columnas).offsetY; },
				},
			},
		)
		.finally(cerrar);
}

const anotarVisto = (ctx: ExtensionContext) => guardarDiseno({ recorridoVisto: [...new Set([...(leerDiseno().recorridoVisto ?? []), ctx.cwd])], recorridoVersion: VERSION });

export default function guia(pi: ExtensionAPI): void {
	pi.on("session_start", (evento, ctx) => {
		if (ctx.mode !== "tui") return;
		const d = leerDiseno();
		const vistas = d.recorridoVisto ?? [];
		const nuevo = (d.recorridoVersion ?? 1) < VERSION;
		if (vistas.length > 0 && !nuevo) return;
		if ((evento as { reason?: string }).reason === "reload") return;
		if (basename(dirname(ctx.cwd)) === "worktrees") return;
		acciones().guiaEnCurso = new Promise<void>((listo) => {
			setTimeout(async () => {
				await acciones().configuracionEnCurso;
				void mostrar(ctx, vistas.length > 0)
					.then(() => anotarVisto(ctx))
					.finally(() => {
						acciones().guiaEnCurso = undefined;
						listo();
					});
			}, 400);
		});
	});

	acciones().guia = (ctx) => mostrar(ctx, true).then(() => anotarVisto(ctx));
}
