import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CARPETA_PROPOSITOS } from "./proyectos.ts";

export type Opcion = { etiqueta: string; detalle?: string };
export type Decision = {
	id: string;
	pregunta: string;
	opciones: Opcion[];
	bloquea?: string;
	sesion: string;
	proposito?: string;
	creada: string;
	respuesta?: string;
	respondida?: string;
	entregada?: string;
};

export const carpetaDeDecisiones = (proyecto: string | undefined, general: string): string =>
	proyecto ? join(proyecto, CARPETA_PROPOSITOS, "_decisiones") : join(general, "decisiones");

const mismaPregunta = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

function escribir(carpeta: string, d: Decision): void {
	mkdirSync(carpeta, { recursive: true });
	const ruta = join(carpeta, `${d.id}.json`);
	writeFileSync(`${ruta}.tmp`, JSON.stringify(d, null, 2), "utf8");
	renameSync(`${ruta}.tmp`, ruta);
}

function leer(carpeta: string, archivo: string): Decision | undefined {
	try {
		const d = JSON.parse(readFileSync(join(carpeta, archivo), "utf8")) as Decision;
		return d && typeof d.id === "string" && typeof d.pregunta === "string" && typeof d.sesion === "string" ? { ...d, opciones: Array.isArray(d.opciones) ? d.opciones : [] } : undefined;
	} catch {
		return undefined;
	}
}

export function listarDecisiones(carpeta: string): Decision[] {
	let archivos: string[];
	try {
		archivos = readdirSync(carpeta).filter((a) => a.endsWith(".json"));
	} catch {
		return [];
	}
	return archivos
		.map((a) => leer(carpeta, a))
		.filter((d): d is Decision => d !== undefined)
		.sort((a, b) => a.creada.localeCompare(b.creada) || a.id.localeCompare(b.id));
}

export const abiertas = (lista: readonly Decision[]) => lista.filter((d) => d.respuesta === undefined);

export function anotarDecision(carpeta: string, datos: { pregunta: string; opciones: Opcion[]; bloquea?: string; sesion: string; proposito?: string }, ahora = new Date()): { decision: Decision; nueva: boolean } {
	const ya = abiertas(listarDecisiones(carpeta)).find((d) => d.sesion === datos.sesion && mismaPregunta(d.pregunta, datos.pregunta));
	if (ya) return { decision: ya, nueva: false };
	const sello = ahora.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
	const d: Decision = {
		id: `${sello}-${Math.random().toString(36).slice(2, 6)}`,
		pregunta: datos.pregunta.trim(),
		opciones: datos.opciones.map((o) => ({ etiqueta: o.etiqueta.trim(), ...(o.detalle?.trim() ? { detalle: o.detalle.trim() } : {}) })).filter((o) => o.etiqueta),
		...(datos.bloquea?.trim() ? { bloquea: datos.bloquea.trim() } : {}),
		sesion: datos.sesion,
		...(datos.proposito ? { proposito: datos.proposito } : {}),
		creada: ahora.toISOString(),
	};
	escribir(carpeta, d);
	return { decision: d, nueva: true };
}

export function responderDecision(carpeta: string, id: string, respuesta: string, ahora = new Date()): Decision | undefined {
	const d = leer(carpeta, `${id}.json`);
	if (!d || d.respuesta !== undefined || !respuesta.trim()) return d;
	const respondida = { ...d, respuesta: respuesta.trim(), respondida: ahora.toISOString() };
	escribir(carpeta, respondida);
	return respondida;
}

export const porEntregar = (carpeta: string, sesion: string): Decision[] =>
	listarDecisiones(carpeta).filter((d) => d.sesion === sesion && d.respuesta !== undefined && d.entregada === undefined);

export function marcarEntregada(carpeta: string, id: string, ahora = new Date()): void {
	const d = leer(carpeta, `${id}.json`);
	if (d && d.entregada === undefined) escribir(carpeta, { ...d, entregada: ahora.toISOString() });
}

export const mensajeDeRespuesta = (d: Decision): string =>
	`Respuesta a la decisión que dejaste en la cola, «${d.pregunta}»: ${d.respuesta}. Sigue con lo que esperaba esta decisión.`;
