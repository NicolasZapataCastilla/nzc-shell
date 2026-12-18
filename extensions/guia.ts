import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { matchesKey, truncateToWidth, visibleWidth, wrapTextWithAnsi, type OverlayAnchor, type TuiMouseEvent } from "@earendil-works/pi-tui";
import { acciones } from "../lib/acciones.ts";
import { basename, dirname } from "node:path";
import { guardarDiseno, leerDiseno } from "../lib/diseno.ts";

const ANCHO = 58;
const VERSION = 6;

type Zona = "centro" | "columnas" | "panel-arriba" | "panel-abajo" | "visor" | "chat-arriba" | "chat-proyecto" | "chat" | "chat-abajo";
type Paso = { zona: Zona; titulo: string; texto: string[]; arriba?: string; abajo?: string };

function pasos(): Paso[] {
	return [
		{
			zona: "centro",
			titulo: "Bienvenido a nzc-shell",
			texto: [
				"Tu taller de trabajo con IA. En el manual organizas un evento de principio a fin, en cinco partes:",
				"",
				"① Entrar ▸ ② Tu proyecto ▸ ③ Organizar",
				"④ Los agentes ▸ ⑤ Crecer y resolver",
				"",
				"Te muestro lo que usa cada una, en una línea. Si no sabes qué hacer, escribe /ayuda.",
			],
		},
		{
			zona: "columnas",
			titulo: "Parte 1 · La pantalla",
			texto: ["Izquierda (amarillo): tus archivos y lo que pasa. Centro (verde): el visor, para leer y editar. Derecha (morado): el chat y, debajo, la barra con tu modelo y tu cupo."],
		},
		{
			zona: "chat",
			titulo: "Parte 1 · Hablar con el agente",
			texto: ["Escribe en el cuadro y presiona Enter: el agente trabaja en tus archivos. Antes de algo sin vuelta atrás, te pregunta."],
		},
		{
			zona: "chat-proyecto",
			titulo: "Parte 2 · Tu proyecto",
			texto: ["Con un clic en 👤 creas tu proyecto: un solo trabajo, o uno con partes que avanzan por su lado. Cada proyecto recuerda lo suyo."],
		},
		{
			zona: "panel-arriba",
			arriba: "git",
			titulo: "Parte 2 · Guardar y volver atrás",
			texto: ["En GIT, 💾 Guardar cambios guarda tu trabajo, y PUNTOS deshace lo que hizo la IA, pedido por pedido."],
		},
		{
			zona: "chat-proyecto",
			titulo: "Parte 3 · Los propósitos y el plan",
			texto: ["Con 👤, cada tema de trabajo es un propósito, con su nota de avance. En modo Plan, la IA propone y nada cambia hasta que apruebas."],
		},
		{
			zona: "panel-arriba",
			arriba: "memoria",
			titulo: "Parte 3 · La memoria",
			texto: ["La IA guarda lo que le pides recordar (\"Guarda: la reunión es los lunes\"). En MEMORIA lo ves y lo corriges."],
		},
		{
			zona: "panel-arriba",
			arriba: "orquestacion",
			titulo: "Parte 4 · Quién hace cada cosa",
			texto: ["Cada puesto del equipo lo ocupa un modelo. En ORQUESTACIÓN ves quién ocupa cada uno y lo cambias por uno que gaste menos."],
		},
		{
			zona: "panel-abajo",
			abajo: "main",
			titulo: "Parte 4 · Varios agentes a la vez",
			texto: ["En MAIN, las TAREAS que cumple la IA y los AGENTES que la ayudan a la vez; en PROCESOS, lo que dejó corriendo aparte."],
		},
		{
			zona: "panel-abajo",
			arriba: "archivos",
			abajo: "sesiones",
			titulo: "Parte 4 · Una versión paralela",
			texto: ["Una pestaña abierta con un propósito trabaja en su propia carpeta, dentro de worktrees, sin tocar la tuya. SESIONES muestra cada pestaña."],
		},
		{
			zona: "panel-arriba",
			arriba: "pr",
			titulo: "Parte 4 · Unir el trabajo",
			texto: ["En PR ves lo que hizo cada versión paralela y decides si se une a la tuya. Al unirla, su carpeta desaparece."],
		},
		{
			zona: "chat-abajo",
			titulo: "Parte 5 · Más herramientas",
			texto: ["En la barra eliges el modo: Normal, YOLO o Plan. /mcps prende herramientas como el navegador, y una skill le enseña al agente tu forma de trabajar."],
		},
		{
			zona: "chat-arriba",
			titulo: "Parte 5 · Cuando algo sale mal",
			texto: ["Esc detiene al agente, ↶ Deshacer vuelve atrás y ☰ Historial retoma una conversación. Casi todo tiene arreglo."],
		},
		{
			zona: "centro",
			titulo: "Listo",
			texto: [
				"Cada parte, paso a paso: /ayuda → Ayuda → Manual. Este recorrido también está en /ayuda → Ayuda.",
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
		acciones().verPestana?.("archivos", "main");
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
					.then(() => guardarDiseno({ recorridoVisto: [...new Set([...(leerDiseno().recorridoVisto ?? []), ctx.cwd])], recorridoVersion: VERSION }))
					.finally(() => {
						acciones().guiaEnCurso = undefined;
						listo();
					});
			}, 400);
		});
	});

	acciones().guia = (ctx) => mostrar(ctx, true);
}
