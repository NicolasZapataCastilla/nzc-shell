import { NOMBRE_INICIAL, NOMBRE_VARIOS, renombrar } from "./editar-reparto.ts";
import type { FilaVista, NivelVista } from "./orquestacion.ts";
import type { Postulante } from "./postulantes.ts";
import { type ArchivoReparto, familiaDe, type Fila, type Paso, type Reparto, repartoVigente } from "./reparto.ts";
import { esfuerzoCercano, masBarato, mejorCriterio, vigentes } from "./sugerencia.ts";

export type IdNivel = "alto" | "medio" | "bajo";
export type NivelSimple = { id: IdNivel; titulo: string; hace: string };

export const NIVELES_SIMPLES: readonly NivelSimple[] = [
	{ id: "alto", titulo: "Alto", hace: "decide y hace el trabajo" },
	{ id: "medio", titulo: "Medio", hace: "revisa el trabajo" },
	{ id: "bajo", titulo: "Bajo", hace: "ayuda al Alto" },
];

export const PUESTOS_DEL_NIVEL: Readonly<Record<IdNivel, readonly string[]>> = {
	alto: ["principal"],
	medio: ["verificador"],
	bajo: ["explorador", "trabajador", "redactor", "nombrador", "consulta"],
};

const MANDA: Readonly<Record<IdNivel, string>> = { alto: "principal", medio: "verificador", bajo: "trabajador" };
const SIN_ESFUERZO = new Set(["redactor"]);

export const ESFUERZO_SIMPLE: Readonly<Record<string, string>> = { bajo: "low", medio: "medium", alto: "high" };

export type ResumenNivel = { ocupa?: string; esfuerzo?: string; varia: boolean };

export function resumenDelNivel(r: Reparto, id: IdNivel, barra?: Paso): ResumenNivel {
	if (id === "alto" && barra) return { ocupa: barra.ocupa, esfuerzo: barra.esfuerzo, varia: false };
	const puestos = PUESTOS_DEL_NIVEL[id];
	const base = r[MANDA[id]] ?? puestos.map((p) => r[p]).find(Boolean);
	if (!base) return { ocupa: undefined, esfuerzo: undefined, varia: puestos.some((p) => r[p]) };
	const mismo = (f: Fila | undefined, puesto: string) => !!f && f.ocupa === base.ocupa && (SIN_ESFUERZO.has(puesto) || f.esfuerzo === base.esfuerzo);
	return { ocupa: base.ocupa, esfuerzo: base.esfuerzo, varia: puestos.some((p) => !mismo(r[p], p)) };
}

export type Escalon = "tope" | "fuerte" | "intermedio" | "liviano";

const ESCALONES: Readonly<Record<string, readonly (readonly [RegExp, Escalon])[]>> = {
	claude: [[/(^|-)fable(-|$)/, "tope"], [/(^|-)opus(-|$)/, "fuerte"], [/(^|-)sonnet(-|$)/, "intermedio"], [/(^|-)haiku(-|$)/, "liviano"]],
	gpt: [[/(^|-)astra(-|$)/, "tope"], [/(^|-)sol(-|$)/, "fuerte"], [/(^|-)terra(-|$)/, "intermedio"], [/(^|-)luna(-|$)/, "liviano"]],
};

export function escalonDe(modelo: string, familia: string = familiaDe(modelo)): Escalon | undefined {
	const id = modelo.includes("/") ? modelo.slice(modelo.indexOf("/") + 1) : modelo;
	return ESCALONES[familia]?.find(([patron]) => patron.test(id))?.[1];
}

const MAX_RESPALDO_BAJO = 2;

export function respaldosPara(id: IdNivel, elegido: string, conectados: Postulante[], alto?: string): Paso[] {
	if (id === "alto") return [];
	const familia = conectados.find((p) => p.modelo === elegido)?.familia ?? familiaDe(elegido);
	const delAlto = alto ? (conectados.find((p) => p.modelo === alto)?.familia ?? familiaDe(alto)) : undefined;
	const otras = vigentes(conectados.filter((p) => !p.pausa && p.familia !== familia));
	const usables = otras.filter((p) => {
		const e = escalonDe(p.modelo, p.familia);
		return e !== "tope" && e !== "liviano";
	});
	const enEscalon = (e: Escalon) => usables.filter((p) => escalonDe(p.modelo, p.familia) === e);
	if (id === "medio") {
		const fuertes = enEscalon("fuerte");
		const e = fuertes.find((p) => p.familia === delAlto) ?? fuertes[0] ?? mejorCriterio(usables)?.p;
		return e ? [{ ocupa: e.modelo }] : [];
	}
	const intermedios = enEscalon("intermedio").filter((p, i, todos) => todos.findIndex((o) => o.familia === p.familia) === i);
	if (intermedios.length) {
		const orden = [...intermedios.filter((p) => p.familia !== delAlto), ...intermedios.filter((p) => p.familia === delAlto)];
		return orden.slice(0, MAX_RESPALDO_BAJO).map((p) => ({ ocupa: p.modelo, esfuerzo: esfuerzoCercano("high", p.esfuerzos) }));
	}
	const e = masBarato(usables)?.p;
	return e ? [{ ocupa: e.modelo }] : [];
}

export function ponerNivel(a0: ArchivoReparto | undefined, nombre: string, id: IdNivel, paso: Paso, respaldos: Paso[] = []): ArchivoReparto {
	const a: ArchivoReparto = a0 ? structuredClone(a0) : { repartos: {}, familias: {}, fijados: {} };
	if (!a.repartos[nombre]) a.repartos[nombre] = {};
	const r = a.repartos[nombre]!;
	if (!a.activo || !a.repartos[a.activo]) a.activo = nombre;
	for (const puesto of PUESTOS_DEL_NIVEL[id]) {
		const conEsfuerzo = (p: Paso): Paso => {
			const esfuerzo = p.esfuerzo ?? paso.esfuerzo;
			return { ocupa: p.ocupa, ...(!SIN_ESFUERZO.has(puesto) && esfuerzo ? { esfuerzo } : {}) };
		};
		const tope = r[puesto]?.tope;
		r[puesto] = { ...conEsfuerzo(paso), respaldo: id !== "alto" ? respaldos.map(conEsfuerzo) : [], ...(tope ? { tope } : {}) };
	}
	return a;
}

export function nombreDeFabrica(r: Reparto | undefined, correcciones: Record<string, string> = {}): string {
	const familias = new Set(Object.values(r ?? {}).flatMap((f) => [f, ...(f.respaldo ?? [])].map((p) => familiaDe(p.ocupa, correcciones))));
	return familias.size > 1 ? NOMBRE_VARIOS : NOMBRE_INICIAL;
}

export function vistaDeNiveles(r: Reparto, barra: Paso | undefined, filas: FilaVista[], nombreDe: (modelo: string) => string): NivelVista[] {
	return NIVELES_SIMPLES.map((n) => {
		const resumen = resumenDelNivel(r, n.id, barra);
		const fila = n.id === "alto" ? undefined : filas.find((f) => f.id === MANDA[n.id] && f.modo === "propia");
		const usado = fila?.pasos.find((p) => p.usado)?.ocupa;
		return {
			...n,
			...resumen,
			nombre: resumen.ocupa ? nombreDe(resumen.ocupa) : undefined,
			usando: usado && usado !== resumen.ocupa ? nombreDe(usado) : undefined,
			enPausa: !!fila?.pasos.length && !usado,
		};
	});
}

export function conNombreDeFabrica(a: ArchivoReparto, nombre: string): ArchivoReparto {
	if (nombre !== NOMBRE_INICIAL && nombre !== NOMBRE_VARIOS) return a;
	const debe = nombreDeFabrica(a.repartos[nombre], a.familias);
	return debe !== nombre && !a.repartos[debe] ? renombrar(a, nombre, debe) : a;
}

export const etiquetaDe = (p: Postulante, todos: readonly Postulante[]): string => (todos.filter((x) => x.nombre === p.nombre).length > 1 ? `${p.nombre} · ${p.tuberia}` : p.nombre);

export function altoDe(a: ArchivoReparto | undefined, cwd: string): Paso | undefined {
	const p = repartoVigente(a, cwd)?.reparto.principal;
	return p ? { ocupa: p.ocupa, ...(p.esfuerzo ? { esfuerzo: p.esfuerzo } : {}) } : undefined;
}

export function conAlto(a: ArchivoReparto | undefined, cwd: string, paso: Paso): ArchivoReparto | undefined {
	const vigente = repartoVigente(a, cwd);
	if (!a || !vigente) return undefined;
	const antes = vigente.reparto.principal;
	const esfuerzo = paso.esfuerzo ?? antes?.esfuerzo;
	if (antes?.ocupa === paso.ocupa && antes?.esfuerzo === esfuerzo) return undefined;
	const b = structuredClone(a);
	b.repartos[vigente.nombre]!.principal = { ...antes, ocupa: paso.ocupa, ...(esfuerzo ? { esfuerzo } : {}), respaldo: antes?.respaldo ?? [] };
	return b;
}
