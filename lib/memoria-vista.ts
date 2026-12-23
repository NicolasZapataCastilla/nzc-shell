import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { destinoMemoria } from "../memoriam/pi/capa/memoria.ts";
import type { Nota } from "../memoriam/pi/estado/nota.ts";
import type { Hueco } from "../memoriam/pi/wiki/huecos.ts";
import type { Pagina } from "../memoriam/pi/wiki/wiki.ts";

export type Motor = { pedir(ruta: string, opciones?: { method?: string; body?: unknown }): Promise<unknown> };
export type Recuerdo = { id: number; proyecto: string; tipo: string; titulo: string; contenido: string; creado: string; actualizado: string };
export type Version = { id: number; proyecto: string; titulo: string; antes: string; despues: string; cuando: string };

export type VistaMemoria = {
	estado: "cargando" | "sin-memoria" | "lista" | "error";
	error?: string;
	proyecto?: string;
	general: boolean;
	recuerdos: Recuerdo[];
	wiki: Pagina[];
	preguntas: Hueco[];
	notas: Nota[];
};

const CLAVE_MOTOR = Symbol.for("memoriam.motor");

export const motorDeMemoriam = (): Motor | undefined => (globalThis as Record<symbol, Motor | undefined>)[CLAVE_MOTOR];

const tituloDelRecuerdo = (titulo: string) => titulo.replace(/^Session summary(?=$|:)/i, "Resumen de la sesión") || "(sin título)";
const aRecuerdo = (o: Record<string, unknown>): Recuerdo | undefined => {
	const id = Number(o.id);
	if (!Number.isSafeInteger(id) || id <= 0) return undefined;
	const texto = (v: unknown) => (typeof v === "string" ? v : "");
	return { id, proyecto: texto(o.project), tipo: texto(o.type), titulo: tituloDelRecuerdo(texto(o.title)), contenido: texto(o.content), creado: texto(o.created_at), actualizado: texto(o.updated_at) };
};
const lista = (d: unknown): Recuerdo[] => {
	const filas = Array.isArray(d) ? d : Array.isArray((d as { results?: unknown })?.results) ? (d as { results: unknown[] }).results : [];
	return filas
		.map((f) => (f && typeof f === "object" ? aRecuerdo(((f as { observation?: unknown }).observation ?? f) as Record<string, unknown>) : undefined))
		.filter((r): r is Recuerdo => !!r);
};

export async function proyectoDeMemoria(motor: Motor, cwd: string): Promise<string | undefined> {
	const d = (await motor.pedir(`/project/current?cwd=${encodeURIComponent(cwd)}`)) as { project?: unknown } | null;
	return typeof d?.project === "string" && d.project.trim() ? d.project : undefined;
}

async function pedirLista(motor: Motor, ruta: string): Promise<Recuerdo[]> {
	try {
		return lista(await motor.pedir(ruta));
	} catch (e) {
		const { status, data } = e as { status?: unknown; data?: { code?: unknown } | null };
		if (status === 404 && data?.code === "unknown_project") return [];
		throw e;
	}
}

export async function recuerdosRecientes(motor: Motor, proyecto: string, limite = 50): Promise<Recuerdo[]> {
	return pedirLista(motor, `/observations?project=${encodeURIComponent(proyecto)}&limit=${limite}`);
}

export async function buscarRecuerdos(motor: Motor, proyecto: string, texto: string, limite = 20): Promise<Recuerdo[]> {
	return pedirLista(motor, `/search?q=${encodeURIComponent(texto)}&project=${encodeURIComponent(proyecto)}&limit=${limite}`);
}

export async function verRecuerdo(motor: Motor, id: number): Promise<Recuerdo | undefined> {
	const d = await motor.pedir(`/observations/${id}`);
	return d && typeof d === "object" ? aRecuerdo(d as Record<string, unknown>) : undefined;
}

const conProyecto = (proyecto: string | undefined) => (proyecto ? `?expected_project=${encodeURIComponent(proyecto)}` : "");

export function carpetaDeLaMemoria(cwd: string): string {
	return destinoMemoria(cwd).datos ?? process.env.ENGRAM_DATA_DIR ?? join(homedir(), ".engram");
}
const archivoVersiones = (carpetaMemoria: string) => join(carpetaMemoria, "versiones-corregidas.json");

export function leerVersiones(carpetaMemoria: string): Version[] {
	try {
		const d = JSON.parse(readFileSync(archivoVersiones(carpetaMemoria), "utf8")) as unknown;
		return Array.isArray(d) ? (d as Version[]) : [];
	} catch {
		return [];
	}
}
function escribirVersiones(carpetaMemoria: string, versiones: Version[]): void {
	if (!existsSync(carpetaMemoria)) mkdirSync(carpetaMemoria, { recursive: true });
	const ruta = archivoVersiones(carpetaMemoria);
	writeFileSync(ruta + ".tmp", JSON.stringify(versiones, null, 2), "utf8");
	renameSync(ruta + ".tmp", ruta);
}

export const ultimaVersion = (carpetaMemoria: string, id: number) => leerVersiones(carpetaMemoria).filter((v) => v.id === id).at(-1);

export async function corregirRecuerdo(motor: Motor, carpetaMemoria: string, r: Recuerdo, nuevo: string, cuando = new Date()): Promise<void> {
	const texto = nuevo.trim();
	if (!texto) throw new Error("El recuerdo no puede quedar vacío.");
	if (texto === r.contenido.trim()) return;
	const versiones = leerVersiones(carpetaMemoria);
	escribirVersiones(carpetaMemoria, [...versiones, { id: r.id, proyecto: r.proyecto, titulo: r.titulo, antes: r.contenido, despues: texto, cuando: cuando.toISOString() }]);
	try {
		await motor.pedir(`/observations/${r.id}${conProyecto(r.proyecto)}`, { method: "PATCH", body: { content: texto } });
	} catch (e) {
		escribirVersiones(carpetaMemoria, versiones);
		throw e;
	}
}

export async function volverAVersionAnterior(motor: Motor, carpetaMemoria: string, id: number): Promise<boolean> {
	const versiones = leerVersiones(carpetaMemoria);
	const i = versiones.map((v) => v.id).lastIndexOf(id);
	if (i < 0) return false;
	await motor.pedir(`/observations/${id}${conProyecto(versiones[i]!.proyecto)}`, { method: "PATCH", body: { content: versiones[i]!.antes } });
	escribirVersiones(carpetaMemoria, versiones.filter((_, k) => k !== i));
	return true;
}

export async function olvidarRecuerdo(motor: Motor, carpetaMemoria: string, r: Pick<Recuerdo, "id" | "proyecto">): Promise<void> {
	const id = r.id;
	const consulta = conProyecto(r.proyecto);
	await motor.pedir(`/observations/${id}${consulta}${consulta ? "&" : "?"}hard=true`, { method: "DELETE" });
	const versiones = leerVersiones(carpetaMemoria);
	if (versiones.some((v) => v.id === id)) escribirVersiones(carpetaMemoria, versiones.filter((v) => v.id !== id));
}

export function avisoDeOlvido(r: Pick<Recuerdo, "titulo">): string {
	const plano = r.titulo.replace(/\s+/g, " ").trim();
	const titulo = plano.length > 120 ? `${plano.slice(0, 120)}…` : plano;
	return `La persona olvidó para siempre el recuerdo «${titulo}». Ya no vale: no lo uses ni lo repitas en lo que escribas ni en lo que pidas a otros agentes, aunque aparezca antes en esta conversación.`;
}

const ETIQUETAS = new Map([["What", "Qué"], ["Why", "Por qué"], ["Where", "Dónde"], ["Learned", "Aprendido"]]);
const EN_INGLES = new Map([...ETIQUETAS].map(([en, es]) => [es, en]));
const TIPOS = new Map([["bugfix", "arreglo"], ["decision", "decisión"], ["architecture", "arquitectura"], ["discovery", "hallazgo"], ["pattern", "patrón"], ["config", "configuración"], ["preference", "preferencia"], ["manual", "anotado a mano"], ["session_summary", "resumen de una sesión"]]);
const DEL_RESUMEN = new Map([["Goal", "Objetivo"], ["Instructions", "Indicaciones"], ["Discoveries", "Hallazgos"], ["Accomplished", "Lo que se hizo"], ["Next Steps", "Lo que sigue"], ["Relevant Files", "Archivos importantes"]]);
const DEL_RESUMEN_EN_INGLES = new Map([...DEL_RESUMEN].map(([en, es]) => [es, en]));
const cambiarDelResumen = (contenido: string, palabras: Map<string, string>) =>
	contenido.replace(new RegExp(`^(\\s*(?:#+ +|\\*\\*)?)(${[...palabras.keys()].join("|")})(?=(?:\\*\\*)?\\s*:|(?:\\*\\*)?\\s*$)`, "gm"), (_t, antes: string, e: string) => `${antes}${palabras.get(e)}`);

export function etiquetasEnEspanol(contenido: string): string {
	return cambiarDelResumen(contenido, DEL_RESUMEN).replace(/^(\s*\*\*)(What|Why|Where|Learned)(\*\*\s*:|:\s*\*\*)/gm, (_t, antes: string, e: string, despues: string) => `${antes}${ETIQUETAS.get(e)}${despues}`);
}

export function etiquetasEnIngles(contenido: string, original?: string): string {
	const suyas = (palabras: Map<string, string>) => new Map([...palabras].filter(([, en]) => original === undefined || new RegExp(`^\\s*(?:#+ +|\\*\\*)?${en}(?=(?:\\*\\*)?\\s*:|(?:\\*\\*)?\\s*$)`, "m").test(original)));
	const delResumen = suyas(DEL_RESUMEN_EN_INGLES);
	const etiquetas = suyas(EN_INGLES);
	const yaEstaban = new Set(original?.split("\n"));
	const enIngles = (linea: string) =>
		(delResumen.size ? cambiarDelResumen(linea, delResumen) : linea).replace(/^(\s*\*\*)(Qué|Por qué|Dónde|Aprendido)(\*\*\s*:|:\s*\*\*)/, (t, antes: string, e: string, despues: string) => (etiquetas.has(e) ? `${antes}${etiquetas.get(e)}${despues}` : t));
	return contenido.split("\n").map((linea) => (yaEstaban.has(linea) ? linea : enIngles(linea))).join("\n");
}

export function recuerdoEnMarkdown(r: Recuerdo, version?: Version): string {
	const fecha = (t: string) => {
		const d = new Date(t.includes("T") || t.endsWith("Z") ? t : `${t.replace(" ", "T")}Z`);
		return Number.isNaN(d.getTime()) ? t : d.toLocaleString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
	};
	const lineas = [`# ${r.titulo}`, "", `*${TIPOS.get(r.tipo) ?? (r.tipo || "recuerdo")} · guardado el ${fecha(r.creado)}${r.actualizado && r.actualizado !== r.creado ? ` · cambiado el ${fecha(r.actualizado)}` : ""}*`, "", etiquetasEnEspanol(r.contenido)];
	if (version) lineas.push("", "---", "", `**Versión anterior** (corregida el ${fecha(version.cuando)}):`, "", etiquetasEnEspanol(version.antes));
	return lineas.join("\n");
}
