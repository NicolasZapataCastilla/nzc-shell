import { truncateToWidth, visibleWidth, type Component, type TuiMouseEvent } from "@earendil-works/pi-tui";

type Tema = { fg(rol: string, texto: string): string; bg(rol: string, texto: string): string; bold(texto: string): string };

export const ALTO_CABECERA = 4;

const HISTORIAL = "☰ Historial";
const NUEVA = "+ Nueva";
const HISTORIAL_CORTO = "☰";
const NUEVA_CORTO = "+";

export type AccionCabecera = "nombre" | "historial" | "nueva" | "proyecto";
export type ProyectoCabecera = { proyecto?: string; proposito?: string };

export function crearCabecera(tema: Tema, nombre: () => string, proyecto: () => ProyectoCabecera, alClic: (accion: AccionCabecera) => void): Component {
	let zonaNombre: [number, number] = [0, 0];
	let zonaHistorial: [number, number] = [0, 0];
	let zonaNueva: [number, number] = [0, 0];
	let zonaProyecto: [number, number] = [0, 0];

	return {
		render(ancho: number): string[] {
			const raya = tema.fg("borderMuted", "─".repeat(Math.max(0, ancho)));
			const corto = ancho < visibleWidth(HISTORIAL + NUEVA) + 16;
			const h = corto ? HISTORIAL_CORTO : HISTORIAL;
			const n = corto ? NUEVA_CORTO : NUEVA;
			const botones = tema.fg("accent", h) + "   " + tema.fg("accent", n) + " ";
			const anchoBotones = visibleWidth(botones);
			const lugar = Math.max(1, ancho - anchoBotones - 3);
			const texto = truncateToWidth(nombre(), lugar, "…");
			zonaNombre = [1, 1 + visibleWidth(texto)];
			const inicioBotones = ancho - anchoBotones;
			zonaHistorial = [inicioBotones, inicioBotones + visibleWidth(h)];
			zonaNueva = [zonaHistorial[1] + 3, zonaHistorial[1] + 3 + visibleWidth(n)];
			const izquierda = " " + tema.bold(tema.fg("text", texto));
			const hueco = Math.max(1, ancho - visibleWidth(izquierda) - anchoBotones);
			const fila = truncateToWidth(izquierda + " ".repeat(hueco) + botones, ancho, "");
			const c = proyecto();
			const textoProyecto = c.proyecto
				? "👤 " + c.proyecto + (c.proposito ? " · " + c.proposito : " · sin propósito (clic para elegirlo)")
				: "👤 Sin proyecto (clic para asociar)";
			const recortado = truncateToWidth(textoProyecto, Math.max(1, ancho - 2), "…");
			zonaProyecto = [1, 1 + visibleWidth(recortado)];
			const filaProyecto = " " + (c.proyecto ? tema.fg("text", recortado) : tema.fg("dim", recortado));
			return [fila, raya, truncateToWidth(filaProyecto, ancho, ""), raya];
		},
		invalidate() {},
		handleMouse(evento: TuiMouseEvent) {
			if (evento.type !== "click" || evento.button !== "left") return evento.y < ALTO_CABECERA ? { handled: true } : undefined;
			const dentro = (z: [number, number]) => evento.x >= z[0] && evento.x < z[1];
			if (evento.y === 0) {
				if (dentro(zonaHistorial)) alClic("historial");
				else if (dentro(zonaNueva)) alClic("nueva");
				else if (dentro(zonaNombre)) alClic("nombre");
			} else if (evento.y === 2 && dentro(zonaProyecto)) alClic("proyecto");
			return evento.y < ALTO_CABECERA ? { handled: true } : undefined;
		},
	};
}
