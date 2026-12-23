import { truncateToWidth, visibleWidth, type Component, type TuiMouseEvent } from "@earendil-works/pi-tui";

type Tema = { fg(rol: string, texto: string): string; bg(rol: string, texto: string): string; bold(texto: string): string };

export type DatosBarra = {
	modelo: string;
	esfuerzo: string | undefined;
	contextoPorcentaje: number | null;
	uso5h: number | undefined;
	uso7d: number | undefined;
	rotuloCorta?: string;
	rotuloLarga?: string;
	saldo?: string;
	costo: number;
	tokens?: number;
	suscripcion: boolean;
	razonamiento?: boolean;
	modo?: "normal" | "yolo" | "plan";
	reparto?: string;
	cuenta?: { nombre: string; otra: boolean; saldo?: string };
};

type Cuenta = "completa" | "corta" | "nada";

export type ClicsBarra = { alClicReparto?: () => void; alClicCuenta?: () => void };

export const ALTO_BARRA = 2;

export function crearBarra(tema: Tema, datos: () => DatosBarra, alClicModelo: () => void, alClicEsfuerzo: () => void, alClicModo?: () => void, alClicContexto?: () => void, alClicRazonamiento?: () => void, clics: ClicsBarra = {}): Component {
	let zonaModelo: [number, number] = [0, 0];
	let zonaContexto: [number, number] = [0, 0];
	let zonaEsfuerzo: [number, number] = [0, 0];
	let zonaModo: [number, number] = [0, 0];
	let zonaRazonamiento: [number, number] = [0, 0];
	let zonaReparto: [number, number] = [0, 0];
	let zonaCuenta: [number, number] = [0, 0];

	const medidor = (porcentaje: number | null | undefined, celdas = 8) => {
		if (porcentaje == null) return tema.fg("dim", "▱".repeat(celdas));
		const llenas = Math.max(0, Math.min(celdas, Math.round((porcentaje / 100) * celdas)));
		const rol = porcentaje >= 90 ? "error" : porcentaje >= 70 ? "warning" : "accent";
		return tema.fg(rol, "▰".repeat(llenas)) + tema.fg("dim", "▱".repeat(celdas - llenas));
	};
	const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v)}%`);
	const pintar = (texto: string, ancho: number) => {
		const corto = truncateToWidth(texto, ancho, "…");
		return tema.bg("customMessageBg", corto + " ".repeat(Math.max(0, ancho - visibleWidth(corto))));
	};
	const sep = tema.fg("dim", " │ ");
	const miles = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(".", ",")} M` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(".", ",")} mil` : String(n));

	return {
		render(ancho: number): string[] {
			const d = datos();
			const intentos: [boolean, Cuenta][] = [[true, "completa"], [true, "corta"], [false, "completa"], [false, "corta"], [true, "nada"], [false, "nada"]];
			let ultimo: [string, string, boolean] = ["", "", false];
			for (const [reparto, cuenta] of intentos) {
				ultimo = armarFilas(d, ancho, reparto, cuenta);
				if (ultimo[2]) break;
			}
			return [ultimo[0], ultimo[1]];
		},
		invalidate() {},
		handleMouse(evento: TuiMouseEvent) {
			if (evento.type !== "click" || evento.button !== "left") return undefined;
			if (evento.y === 1) {
				if (alClicContexto && evento.x >= zonaContexto[0] && evento.x < zonaContexto[1]) alClicContexto();
				else if (clics.alClicCuenta && evento.x >= zonaCuenta[0] && evento.x < zonaCuenta[1]) clics.alClicCuenta();
				return { handled: true };
			}
			if (evento.y !== 0) return undefined;
			if (evento.x >= zonaModelo[0] && evento.x < zonaModelo[1]) { alClicModelo(); return { handled: true }; }
			if (evento.x >= zonaEsfuerzo[0] && evento.x < zonaEsfuerzo[1]) { alClicEsfuerzo(); return { handled: true }; }
			if (alClicRazonamiento && evento.x >= zonaRazonamiento[0] && evento.x < zonaRazonamiento[1]) { alClicRazonamiento(); return { handled: true }; }
			if (alClicModo && evento.x >= zonaModo[0] && evento.x < zonaModo[1]) { alClicModo(); return { handled: true }; }
			if (clics.alClicReparto && evento.x >= zonaReparto[0] && evento.x < zonaReparto[1]) { clics.alClicReparto(); return { handled: true }; }
			return { handled: true };
		},
	};

	function armarFilas(d: DatosBarra, ancho: number, conReparto: boolean, conCuenta: Cuenta): [string, string, boolean] {
			type Celda = { texto: string; zona?: (inicio: number, fin: number) => void };
			const fila1: Celda[] = [{ texto: tema.bold(tema.fg("text", d.modelo)), zona: (a, b) => (zonaModelo = [a, b]) }];
			zonaEsfuerzo = [0, 0];
			zonaRazonamiento = [0, 0];
			zonaModo = [0, 0];
			if (d.esfuerzo) fila1.push({ texto: tema.fg("accent", d.esfuerzo), zona: (a, b) => (zonaEsfuerzo = [a, b]) });
			if (d.razonamiento !== undefined)
				fila1.push({ texto: tema.fg(d.razonamiento ? "thinkingHigh" : "text", d.razonamiento ? "raz: on" : "raz: off"), zona: (a, b) => (zonaRazonamiento = [a, b]) });
			if (d.modo) {
				const rotulo = d.modo === "yolo" ? "⚡ YOLO" : d.modo === "plan" ? "📋 Plan" : "Normal";
				fila1.push({ texto: d.modo === "normal" ? tema.fg("text", rotulo) : tema.bold(tema.fg(d.modo === "yolo" ? "warning" : "mdLink", rotulo)), zona: (a, b) => (zonaModo = [a, b]) });
			}
			zonaReparto = [0, 0];
			zonaCuenta = [0, 0];
			if (conReparto && d.reparto) fila1.push({ texto: tema.fg("muted", d.reparto), zona: (a, b) => (zonaReparto = [a, b]) });
			const fila2: Celda[] = [
				{ texto: tema.fg("text", "ctx ") + medidor(d.contextoPorcentaje) + " " + tema.fg("text", pct(d.contextoPorcentaje)), zona: (a, b) => (zonaContexto = [a, b]) },
				...(d.saldo
					? [{ texto: tema.fg("text", `saldo ${d.saldo}`) }]
					: [
							{ texto: tema.fg("text", `${d.rotuloCorta ?? "5h"} `) + medidor(d.uso5h, 5) + " " + tema.fg("text", pct(d.uso5h)) },
							{ texto: tema.fg("text", `${d.rotuloLarga ?? "7d"} `) + medidor(d.uso7d, 5) + " " + tema.fg("text", pct(d.uso7d)) },
						]),
			];
			if (conCuenta !== "nada" && d.cuenta) {
				const completa = conCuenta === "completa";
				const texto = `⇄ ${d.cuenta.nombre}${completa && d.cuenta.saldo && !d.saldo ? ` ${d.cuenta.saldo}` : ""}${d.cuenta.otra ? " 👁" : ""}`;
				fila2.push({ texto: tema.fg(d.cuenta.otra ? "accent" : "muted", texto), zona: (a, b) => (zonaCuenta = [a, b]) });
			}
			const costo = tema.fg("text", `$${d.costo.toFixed(3)}`) + (d.suscripcion ? tema.fg("text", " sub") : "");
			const tokens = d.tokens ? tema.fg("text", miles(d.tokens) + " tokens") : "";
			const derecha = Math.max(visibleWidth(costo), visibleWidth(tokens));

			const columnas = Math.max(fila1.length, fila2.length);
			const SEP = 3;
			const anchos = Array.from({ length: columnas }, (_, i) => Math.max(visibleWidth(fila1[i]?.texto ?? ""), visibleWidth(fila2[i]?.texto ?? "")));
			const total = 1 + anchos.reduce((s, w) => s + w, 0) + SEP * (columnas - 1);
			const tabla = total + 2 + derecha <= ancho;
			const armar = (celdas: Celda[], sep: string) => {
				let linea = " ";
				celdas.forEach((c, i) => {
					if (i > 0) linea += sep;
					const inicio = visibleWidth(linea);
					c.zona?.(inicio, inicio + visibleWidth(c.texto));
					linea += c.texto;
					if (tabla && i < celdas.length - 1) linea += " ".repeat(Math.max(0, anchos[i]! - visibleWidth(c.texto)));
				});
				return linea;
			};
			const linea1 = armar(fila1, tema.fg("dim", " · "));
			const linea2 = armar(fila2, sep);
			const columnaDerecha = ancho - derecha - 1;
			const conDerecha = (linea: string, texto: string) => {
				if (!texto) return linea;
				const libre = columnaDerecha - visibleWidth(linea);
				return libre >= 2 ? linea + " ".repeat(libre) + texto : linea;
			};
			const cabe = (linea: string, texto: string) => visibleWidth(linea) + (texto ? 2 + visibleWidth(texto) : 0) <= ancho;
			return [pintar(conDerecha(linea1, costo), ancho), pintar(conDerecha(linea2, tokens), ancho), cabe(linea1, costo) && cabe(linea2, tokens)];
	}
}
