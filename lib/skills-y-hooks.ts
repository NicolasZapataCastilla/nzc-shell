import { existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { revisarCalidad } from "../config/skills/revisar-skill.mjs";
import type { Aprendido } from "./aprendido.ts";

export type Origen = "tuya" | "proyecto" | "nzc";
export type Pieza = { clase: "skill" | "hook"; nombre: string; ruta: string; origen: Origen; apagada: boolean; descripcion: string };
export type Usos = Record<string, { usos: number; ultimo: string }>;

const FICHA = "SKILL.md";
const FICHA_APAGADA = "SKILL.apagada.md";
const FICHA_ANTERIOR = "SKILL.anterior.md";
const HOOK_APAGADO = ".apagado";
const HOOK_ANTERIOR = ".anterior";
const DIAS_SIN_USO = 60;

export function fallaDeCabecera(ruta: string, leer: (texto: string) => { frontmatter: Record<string, unknown> }): string | undefined {
	if (basename(ruta) !== FICHA || !existsSync(ruta)) return undefined;
	let motivo: string;
	try {
		const { frontmatter } = leer(readFileSync(ruta, "utf8"));
		const falta = ["name", "description"].filter((c) => typeof frontmatter?.[c] !== "string" || !(frontmatter[c] as string).trim());
		if (!falta.length) return undefined;
		motivo = `it has no ${falta.join(" and no ")}`;
	} catch (e) {
		motivo = (e instanceof Error ? e.message : String(e)).split("\n")[0]!;
	}
	return `\n\n[Environment] This skill will NOT load: its header cannot be read (${motivo}). Fix it now: the description goes on one line between double quotes, because a colon inside breaks it.`;
}
const DIA = 24 * 60 * 60 * 1000;

const hijos = (carpeta: string) => {
	try {
		return readdirSync(carpeta, { withFileTypes: true });
	} catch {
		return [];
	}
};
const texto = (ruta: string) => {
	try {
		return readFileSync(ruta, "utf8");
	} catch {
		return "";
	}
};

function descripcionDeSkill(ruta: string): string {
	const ficha = /^---\r?\n([\s\S]*?)\r?\n---/.exec(texto(ruta))?.[1] ?? "";
	return (/^description:\s*(.+)$/m.exec(ficha)?.[1] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2");
}

const descripcionDeHook = (ruta: string) =>
	(/^\s*(?:\/\*\*?|\/\/)\s*([\s\S]*?)(?:\*\/|\n(?!\s*(?:\*|\/\/)))/.exec(texto(ruta))?.[1] ?? "")
		.replace(/^\s*(?:\*|\/\/)\s?/gm, "")
		.replace(/\s+/g, " ")
		.trim();

export function skillsDe(carpeta: string, origen: Origen): Pieza[] {
	return hijos(carpeta).flatMap((h): Pieza[] => {
		const prendida = join(carpeta, h.name, FICHA);
		const apagada = join(carpeta, h.name, FICHA_APAGADA);
		const ruta = existsSync(prendida) ? prendida : existsSync(apagada) ? apagada : undefined;
		return ruta ? [{ clase: "skill", nombre: h.name, ruta, origen, apagada: ruta === apagada, descripcion: descripcionDeSkill(ruta) }] : [];
	});
}

export function hooksDe(carpeta: string, origen: Origen): Pieza[] {
	return hijos(carpeta).flatMap((h): Pieza[] => {
		const m = /^(.+)\.(?:ts|js)(\.apagado)?$/.exec(h.name);
		if (!m || h.isDirectory() || /\.(test|prueba)$/.test(m[1]!)) return [];
		const ruta = join(carpeta, h.name);
		return [{ clase: "hook", nombre: m[1]!, ruta, origen, apagada: !!m[2], descripcion: descripcionDeHook(ruta) }];
	});
}

export function raizDelProyecto(cwd: string): string {
	for (let d = resolve(cwd); ; d = dirname(d)) {
		if (existsSync(join(d, ".git"))) return d;
		if (dirname(d) === d) return resolve(cwd);
	}
}

export function piezas(agente: string, cwd: string, paquete?: string): Pieza[] {
	const raiz = raizDelProyecto(cwd);
	const lista = [
		...skillsDe(join(agente, "skills"), "tuya"),
		...hooksDe(join(agente, "extensions"), "tuya"),
		...skillsDe(join(raiz, ".agents", "skills"), "proyecto"),
		...skillsDe(join(raiz, ".pi", "skills"), "proyecto"),
		...hooksDe(join(raiz, ".pi", "extensions"), "proyecto"),
		...(paquete ? skillsDe(join(paquete, "skills"), "nzc") : []),
	];
	const vistas = new Set<string>();
	return lista.filter((p) => !vistas.has(p.ruta.toLowerCase()) && vistas.add(p.ruta.toLowerCase()));
}

export function nombreConocido(dicho: string | undefined, nombres: readonly string[]): string | undefined {
	const pedido = (dicho ?? "").trim().replace(/^["'`«]+|["'`»]+$/g, "").replace(/^\/?skill:/i, "").toLowerCase();
	return pedido ? nombres.find((n) => n.toLowerCase() === pedido) : undefined;
}

export function mejorasDe(nombre: string | undefined, todas: readonly Pieza[]): { fila: string; como: Pieza["clase"] }[] {
	if (!nombre) return [];
	const hay = (clase: Pieza["clase"]) => todas.some((p) => p.clase === clase && p.nombre === nombre);
	const clases: Pieza["clase"][] = hay("hook") ? (hay("skill") ? ["skill", "hook"] : ["hook"]) : ["skill"];
	return clases.map((como) => ({ fila: `Mejorar ${como === "hook" ? "el hook" : "la skill"} ${nombre}`, como }));
}

export const textoDePieza = (p: Pieza) => texto(p.ruta);

export function pruebaDe(p: Pieza): string | undefined {
	return ["prueba", "test"].flatMap((t) => ["mjs", "js", "ts"].map((e) => join(dirname(p.ruta), `${p.nombre}.${t}.${e}`))).find((r) => existsSync(r));
}

export const carpetaDe = (p: Pieza) => (p.clase === "skill" ? dirname(p.ruta) : p.ruta);

export function prenderPieza(p: Pieza, si: boolean): Pieza {
	if (p.origen === "nzc" || p.apagada === !si) return p;
	const destino = p.clase === "skill" ? join(dirname(p.ruta), si ? FICHA : FICHA_APAGADA) : si ? p.ruta.slice(0, -HOOK_APAGADO.length) : `${p.ruta}${HOOK_APAGADO}`;
	if (existsSync(destino)) throw new Error(`ya existe ${basename(destino)} en esa carpeta`);
	renameSync(p.ruta, destino);
	return { ...p, ruta: destino, apagada: !si };
}

const archivoAnterior = (p: Pick<Pieza, "clase" | "ruta">) =>
	p.clase === "skill" ? join(dirname(p.ruta), FICHA_ANTERIOR) : `${p.ruta.endsWith(HOOK_APAGADO) ? p.ruta.slice(0, -HOOK_APAGADO.length) : p.ruta}${HOOK_ANTERIOR}`;

export const mismaRuta = (a: string, b: string) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

export function guardarVersionAnterior(p: Pick<Pieza, "clase" | "ruta">, antes: string): boolean {
	if (!existsSync(p.ruta) || readFileSync(p.ruta, "utf8") === antes) return false;
	writeFileSync(archivoAnterior(p), antes, "utf8");
	return true;
}

export const tieneVersionAnterior = (p: Pieza) => p.origen !== "nzc" && existsSync(archivoAnterior(p));

export function volverAVersionAnterior(p: Pieza): void {
	const anterior = archivoAnterior(p);
	const ahora = readFileSync(p.ruta, "utf8");
	writeFileSync(p.ruta, readFileSync(anterior, "utf8"), "utf8");
	writeFileSync(anterior, ahora, "utf8");
}

export const archivoDeUsos = (agente: string) => join(agente, "skills-usos.json");

export function leerUsos(archivo: string): Usos {
	try {
		const u = JSON.parse(readFileSync(archivo, "utf8")) as Usos;
		return u && typeof u === "object" && !Array.isArray(u) ? u : {};
	} catch {
		return {};
	}
}

export function contarUso(archivo: string, skill: string, ahora = new Date()): void {
	const u = leerUsos(archivo);
	u[skill] = { usos: (u[skill]?.usos ?? 0) + 1, ultimo: ahora.toISOString() };
	const temporal = `${archivo}.${process.pid}.tmp`;
	writeFileSync(temporal, JSON.stringify(u, null, 2), "utf8");
	renameSync(temporal, archivo);
}

export function skillLeida(ruta: string | undefined): string | undefined {
	const r = (ruta ?? "").replace(/\\/g, "/");
	return r.endsWith(`/${FICHA}`) ? basename(dirname(r)) : undefined;
}

const POR_QUE: Record<string, (t: string) => string> = {
	"enlace-roto": (t) => `nombra un archivo que ya no existe: ${t}`,
	"modelo-viejo": (t) => `nombra un modelo viejo: ${t}`,
	"frase-de-historia": (t) => `cuenta su historia en vez de la regla de hoy: «${t}»`,
	ficha: () => "su ficha tiene un error",
};

export function porRevisar(p: Pieza, usos: Usos, aprendido: readonly Aprendido[], ahora = Date.now()): string[] {
	if (p.origen === "nzc" || p.apagada) return [];
	const salida: string[] = [];
	const fallas = aprendido.filter((a) => a.estado === "abierto" && a.skill === p.nombre);
	if (fallas.length) salida.push(`${fallas.length === 1 ? "hubo un error" : `hubo ${fallas.length} errores`} al usarla: ${fallas.map((a) => a.tema).join(", ")}`);
	if (p.clase === "skill") {
		const vistos = new Set<string>();
		for (const h of revisarCalidad(dirname(p.ruta)) as { regla: string; archivo: string; texto: string; detalle: string }[]) {
			if (h.archivo === FICHA_ANTERIOR) continue;
			const linea = h.regla === "ficha" ? `${POR_QUE.ficha!("")}: ${h.detalle}` : (POR_QUE[h.regla]?.(h.texto) ?? h.detalle);
			if (!vistos.has(linea)) salida.push(linea);
			vistos.add(linea);
		}
		const desde = Math.max(Date.parse(usos[p.nombre]?.ultimo ?? "") || 0, statSync(p.ruta).mtimeMs);
		const dias = Math.floor((ahora - desde) / DIA);
		if (dias >= DIAS_SIN_USO) salida.push(`no se usa hace ${dias} días`);
	}
	return salida;
}
