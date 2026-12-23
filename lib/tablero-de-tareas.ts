import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "./borrar.ts";
import { escribirSeguro } from "./escribir.ts";

export type EstadoTarjeta = "por_hacer" | "en_curso" | "hecha";
export type Nota = { hora: number; texto: string };
export type Tarjeta = { n: number; puesto: string; titulo: string; archivos: string[]; estado: EstadoTarjeta; ahora?: string; notas: Nota[] };
type Propio = { estado?: EstadoTarjeta; ahora?: string; notas?: Nota[] };

const BASE = "tablero.json";
const TOPE_TITULO = 100;
const TOPE_TEXTO = 400;
const TOPE_NOTAS = 30;

const recortar = (t: string, tope: number) => {
	const limpio = t.replace(/\s+/g, " ").trim();
	return limpio.length > tope ? `${limpio.slice(0, tope - 1).trimEnd()}…` : limpio;
};

const escribirJson = (archivo: string, datos: unknown) => escribirSeguro(archivo, JSON.stringify(datos));

function leerJson<T>(archivo: string): T | undefined {
	try {
		return JSON.parse(readFileSync(archivo, "utf8")) as T;
	} catch {
		return undefined;
	}
}

export function titulosDeTarjetas(tareas: { encargo: string; titulo?: string }[]): string[] {
	const titulos = tareas.map((t) => recortar(t.titulo?.trim() || (t.encargo.split("\n")[0] ?? ""), TOPE_TITULO));
	return titulos.map((t, i) => (titulos.indexOf(t) !== titulos.lastIndexOf(t) ? `${t} (#${i + 1})` : t));
}

export function crearTablero(tareas: { puesto: string; encargo: string; titulo?: string; archivos?: string[] }[], carpetaBase = tmpdir()): string {
	const titulos = titulosDeTarjetas(tareas);
	const tarjetas = tareas.map((t, i) => ({ n: i + 1, puesto: t.puesto, titulo: titulos[i]!, archivos: t.archivos ?? [] }));
	const carpeta = mkdtempSync(join(carpetaBase, "oa-tablero-"));
	try {
		escribirJson(join(carpeta, BASE), tarjetas);
	} catch (e) {
		borrar(carpeta, { carpeta: true });
		throw e;
	}
	return carpeta;
}

export function leerTablero(carpeta: string): Tarjeta[] {
	const base = leerJson<Omit<Tarjeta, "estado" | "notas">[]>(join(carpeta, BASE)) ?? [];
	return base.map((t) => {
		const propio = leerJson<Propio>(join(carpeta, `${t.n}.json`)) ?? {};
		return { ...t, estado: propio.estado ?? "por_hacer", ...(propio.ahora ? { ahora: propio.ahora } : {}), notas: propio.notas ?? [] };
	});
}

export function anotar(carpeta: string, n: number, cambio: { estado?: EstadoTarjeta; ahora?: string; nota?: string }, ahora = Date.now()): Tarjeta {
	const tarjeta = leerTablero(carpeta).find((t) => t.n === n);
	if (!tarjeta) throw new Error(`There is no card ${n} on this board.`);
	const archivo = join(carpeta, `${n}.json`);
	const propio = leerJson<Propio>(archivo) ?? {};
	if (cambio.estado) propio.estado = cambio.estado;
	if (cambio.ahora !== undefined) propio.ahora = recortar(cambio.ahora, TOPE_TEXTO) || undefined;
	if (cambio.nota?.trim()) propio.notas = [...(propio.notas ?? []), { hora: ahora, texto: recortar(cambio.nota, TOPE_TEXTO) }].slice(-TOPE_NOTAS);
	escribirJson(archivo, propio);
	return leerTablero(carpeta).find((t) => t.n === n)!;
}

const ESTADO_EN_INGLES: Record<EstadoTarjeta, string> = { por_hacer: "to do", en_curso: "in progress", hecha: "done" };

export function tableroEnTexto(tarjetas: Tarjeta[], yo?: number): string {
	if (!tarjetas.length) return "The board is empty.";
	return tarjetas
		.map((t) => {
			const cabeza = `#${t.n}${t.n === yo ? " (yours)" : ""} [${ESTADO_EN_INGLES[t.estado]}] ${t.puesto}: ${t.titulo}`;
			const lineas = [cabeza];
			if (t.archivos.length) lineas.push(`  files: ${t.archivos.join(", ")}`);
			if (t.ahora) lineas.push(`  now: ${t.ahora}`);
			for (const nota of t.notas) lineas.push(`  note: ${nota.texto}`);
			return lineas.join("\n");
		})
		.join("\n");
}

const NO_TERMINO = "did not finish: ";

export function tableroParaLaPersona(tarjetas: Tarjeta[], terminado: boolean): string {
	const hora = (ms: number) => new Date(ms).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false });
	const noTermino = (t: Tarjeta) => t.ahora?.startsWith(NO_TERMINO) ?? false;
	const tarjeta = (t: Tarjeta) => {
		const lineas = [`**#${t.n} · ${t.puesto}:** ${t.titulo}`, ""];
		if (t.archivos.length) lineas.push(`* Archivos: ${t.archivos.map((a) => `\`${a}\``).join(", ")}`);
		if (t.ahora && noTermino(t)) lineas.push(`* Motivo: ${t.ahora.slice(NO_TERMINO.length)}`);
		else if (t.ahora) lineas.push(`* Ahora: ${t.ahora}`);
		for (const nota of t.notas) lineas.push(`* Nota (${hora(nota.hora)}): ${nota.texto}`);
		return lineas.join("\n").trimEnd();
	};
	const seccion = (titulo: string, lista: Tarjeta[]) => [`## ${titulo} (${lista.length})`, "", lista.length ? lista.map(tarjeta).join("\n\n") : "_Ninguna._"].join("\n");
	const cabeza = terminado ? "**La delegación terminó.** Así quedó el tablero." : "Se actualiza sola mientras los subagentes trabajan.";
	if (!tarjetas.length) return `${cabeza}\n\nEl tablero está sin tarjetas.`;
	const partes = [
		cabeza,
		seccion("Por hacer", tarjetas.filter((t) => t.estado === "por_hacer" && !noTermino(t))),
		seccion("En curso", tarjetas.filter((t) => t.estado === "en_curso" && !noTermino(t))),
		seccion("Hecho", tarjetas.filter((t) => t.estado === "hecha")),
	];
	const sinTerminar = tarjetas.filter((t) => t.estado !== "hecha" && noTermino(t));
	if (sinTerminar.length) partes.push(seccion("No terminó", sinTerminar));
	return partes.join("\n\n");
}

export const reglaDelTablero = (n: number, total: number) =>
	[
		`You work in parallel with ${total - 1} other helper(s). Your card on the shared task board (the tablero tool) is #${n}; its state is kept for you.`,
		"Anything you share with the others was decided by the lead and is in your task: follow it as written.",
		"Do not wait for the other helpers: if you need something from them that is not decided, assume the simplest option, leave it with accion nota and keep going.",
		"Call tablero with accion ver once before you finish, and adapt your work if a note affects it.",
	].join(" ");

export function encargoEnParalelo(encargo: string, n: number, total: number, acuerdo?: string): string {
	const decidido = acuerdo?.trim() ? `\n\nDecided by the lead for every parallel task (follow it exactly; do not change it):\n${acuerdo.trim()}` : "";
	return `${encargo}${decidido}\n\n${reglaDelTablero(n, total)}`;
}

export function borrarTablero(carpeta: string): void {
	if (existsSync(carpeta)) borrar(carpeta, { carpeta: true });
}

export type TableroVigente = { carpeta: string; final?: Tarjeta[]; fin?: number };

export const TABLERO_A_LA_VISTA_MS = 120_000;

export const tableroAunALaVista = (t: TableroVigente | undefined, ahora = Date.now()): t is TableroVigente =>
	!!t && (t.fin === undefined || ahora - t.fin < TABLERO_A_LA_VISTA_MS);

export function vistaDelTablero(t: TableroVigente) {
	const terminado = t.fin !== undefined || !existsSync(t.carpeta);
	return { id: "tablero", titulo: "TABLERO DE TAREAS", subtitulo: "Delegación en paralelo", markdown: tableroParaLaPersona(terminado ? (t.final ?? []) : leerTablero(t.carpeta), terminado) };
}
