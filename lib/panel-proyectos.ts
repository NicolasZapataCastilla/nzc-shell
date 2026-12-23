import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { Proyecto } from "./proyectos.ts";
import type { Sesion } from "./sesiones.ts";

export type GrupoDeProyecto = { clave: string; nombre: string; proyecto?: Proyecto; sesiones: Sesion[]; propio: boolean };
export type PanelProyectos = { teNecesitan: Sesion[]; grupos: GrupoDeProyecto[]; ocultos: number };
export type Destino = { tipo: "carpeta"; carpeta: string } | { tipo: "elegir"; partes: string[] } | { tipo: "sin-partes" };

export const SIN_PROYECTO = "Sin proyecto";
const TE_NECESITAN = new Set(["pregunta", "termino", "error"]);

function enCarpeta(madre: string, ruta: string): boolean {
	const rel = relative(resolve(madre), resolve(ruta));
	return rel === "" || (!rel.startsWith("..") && !/^[a-zA-Z]:/.test(rel));
}

export function proyectoDeSesion(proyectos: Proyecto[], carpeta: string): Proyecto | undefined {
	return proyectos.find((p) => enCarpeta(p.carpeta, carpeta));
}

export function armarPanel(proyectos: Proyecto[], sesiones: Sesion[], propia: { pid: number; carpeta: string }, oculto: (carpeta: string) => boolean = () => false, acceso: (proyecto: Proyecto) => number = () => 0): PanelProyectos {
	const porNumero = (a: Sesion, b: Sesion) => a.numero - b.numero;
	const teNecesitan = sesiones.filter((s) => s.pid !== propia.pid && TE_NECESITAN.has(s.estado)).sort(porNumero);
	const grupos: GrupoDeProyecto[] = proyectos.map((p) => ({ clave: resolve(p.carpeta), nombre: p.nombre, proyecto: p, sesiones: [], propio: enCarpeta(p.carpeta, propia.carpeta) }));
	const sueltas: GrupoDeProyecto = { clave: SIN_PROYECTO, nombre: SIN_PROYECTO, sesiones: [], propio: !grupos.some((g) => g.propio) };
	for (const s of sesiones) {
		const p = proyectoDeSesion(proyectos, s.carpeta);
		(p ? grupos.find((g) => g.proyecto === p)! : sueltas).sesiones.push(s);
	}
	for (const g of [...grupos, sueltas]) g.sesiones.sort(porNumero);
	const orden = (g: GrupoDeProyecto) => (g.propio ? 0 : g.sesiones.length ? 1 : 2);
	const fuera = (g: GrupoDeProyecto) => !g.propio && !g.sesiones.length && oculto(g.clave);
	const ocultos = grupos.filter(fuera).length;
	const ordenados = grupos.filter((g) => !fuera(g)).sort((a, b) => orden(a) - orden(b) || acceso(b.proyecto!) - acceso(a.proyecto!) || a.nombre.localeCompare(b.nombre, "es"));
	if (!sueltas.sesiones.length) return { teNecesitan, grupos: ordenados, ocultos };
	return { teNecesitan, grupos: sueltas.propio ? [sueltas, ...ordenados] : [...ordenados, sueltas], ocultos };
}

export function dondeAbrir(proyecto: Proyecto, partes: string[]): Destino {
	if (proyecto.modo === "unico") return { tipo: "carpeta", carpeta: proyecto.carpeta };
	if (partes.length === 1) return { tipo: "carpeta", carpeta: join(proyecto.carpeta, partes[0]!) };
	if (partes.length > 1) return { tipo: "elegir", partes };
	return { tipo: "sin-partes" };
}

export function leerCadaTanto(leer: () => void, pausaMs: number, despues: () => void): (forzar?: boolean) => void {
	let ultima = 0;
	let pendiente: ReturnType<typeof setTimeout> | undefined;
	const ahora = () => {
		ultima = Date.now();
		leer();
	};
	return (forzar = false) => {
		const falta = pausaMs - (Date.now() - ultima);
		if (forzar || falta <= 0) {
			if (pendiente) clearTimeout(pendiente);
			pendiente = undefined;
			return ahora();
		}
		if (pendiente) return;
		pendiente = setTimeout(() => {
			pendiente = undefined;
			ahora();
			despues();
		}, falta);
		pendiente.unref?.();
	};
}

export function nombreEnProyecto(s: Pick<Sesion, "nombre" | "proyecto" | "proposito" | "parte" | "conversacion">): string {
	const proyecto = s.proyecto?.trim();
	let conversacion = s.conversacion?.replace(/\s+/g, " ").trim() ?? "";
	if (proyecto && (conversacion === proyecto || conversacion.startsWith(`${proyecto} ·`))) conversacion = conversacion.slice(proyecto.length).replace(/^\s*·\s*/, "").trim();
	const nombre = s.proposito?.trim() || conversacion;
	const parte = s.parte?.trim();
	if (parte) return nombre ? `${parte} · ${nombre}` : parte;
	return nombre || s.nombre;
}

export type PropositoVisto = { id: string; nombre: string; estado: string; porUnir: boolean; creado?: number; asignado?: { equipo: string; pid: number } };
export type ColumnaPanel = "en_proceso" | "por_unir" | "por_hacer";
export type FilaProposito = { nombre: string; columna: ColumnaPanel; sesion?: number; otroEquipo?: string };
export const TOPE_PROPOSITOS = 5;

export function leerPropositos(carpetaProyecto: string): PropositoVisto[] {
	const madre = join(carpetaProyecto, ".propositos");
	let ids: string[] = [];
	try {
		ids = readdirSync(madre, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
	} catch {
		return [];
	}
	const lista: PropositoVisto[] = [];
	for (const id of ids) {
		try {
			const d = JSON.parse(readFileSync(join(madre, id, "proposito.json"), "utf8")) as Record<string, unknown>;
			if (typeof d.nombre !== "string" || !d.nombre.trim()) continue;
			const a = d.asignado as { equipo?: unknown; pid?: unknown } | undefined;
			lista.push({
				id,
				nombre: d.nombre,
				estado: typeof d.estado === "string" ? d.estado : "sin_iniciar",
				porUnir: Boolean(d.union),
				creado: typeof d.creado === "number" ? d.creado : 0,
				asignado: a && typeof a.equipo === "string" && typeof a.pid === "number" ? { equipo: a.equipo, pid: a.pid } : undefined,
			});
		} catch {
		}
	}
	return lista.sort((x, y) => (x.creado ?? 0) - (y.creado ?? 0));
}

const igualNombre = (a: string | undefined, b: string) => a?.trim().toLowerCase() === b.trim().toLowerCase();

export function propositosDelProyecto(
	ps: readonly PropositoVisto[],
	sesiones: readonly Sesion[],
	proyecto: string,
	equipo: string,
	tope = TOPE_PROPOSITOS,
): { filas: FilaProposito[]; resto: number; cuenta: Record<ColumnaPanel, number> } {
	const orden: ColumnaPanel[] = ["en_proceso", "por_unir", "por_hacer"];
	const todas: FilaProposito[] = [];
	for (const p of ps) {
		if (p.estado === "culminado") continue;
		const columna: ColumnaPanel = p.estado === "sin_iniciar" ? "por_hacer" : p.porUnir ? "por_unir" : "en_proceso";
		const sesion = sesiones.find((s) => igualNombre(s.proyecto, proyecto) && igualNombre(s.proposito, p.nombre))?.numero;
		const ajeno = columna === "en_proceso" && !sesion && p.asignado && p.asignado.equipo !== equipo ? p.asignado.equipo : undefined;
		todas.push({ nombre: p.nombre, columna, ...(sesion ? { sesion } : {}), ...(ajeno ? { otroEquipo: ajeno } : {}) });
	}
	todas.sort((a, b) => orden.indexOf(a.columna) - orden.indexOf(b.columna));
	const cuenta = { en_proceso: 0, por_unir: 0, por_hacer: 0 };
	for (const f of todas) cuenta[f.columna]++;
	return { filas: todas.slice(0, tope), resto: Math.max(0, todas.length - tope), cuenta };
}
