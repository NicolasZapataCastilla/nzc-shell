import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, parse, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { esParteComun } from "../memoriam/pi/capa/memoria.ts";

const ARCHIVO_ESPACIOS = join(homedir(), ".organizacion-agentica", "espacios.json");

export const PARTE_SUGERIDA = "1 Principal";

export type Espacios = { proyectos?: string[]; trabajos?: string[] };

function leerJson<T>(ruta: string): T | undefined {
	try {
		return JSON.parse(readFileSync(ruta, "utf8").replace(/^\uFEFF/, "")) as T;
	} catch {
		return undefined;
	}
}

function escribirJson(ruta: string, datos: unknown): void {
	mkdirSync(dirname(ruta), { recursive: true });
	writeFileSync(ruta + ".tmp", JSON.stringify(datos, null, 2), "utf8");
	renameSync(ruta + ".tmp", ruta);
}

export function leerEspacios(): Espacios {
	return leerJson<Espacios>(ARCHIVO_ESPACIOS) ?? {};
}

const mismaRuta = (a: string, b: string) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

export function espaciosDeProyectos(): string[] {
	const e = leerEspacios();
	const lista = Array.isArray(e.proyectos) ? e.proyectos.filter((r) => typeof r === "string" && r.trim()) : [];
	return lista.map((r) => resolve(r));
}

export function agregarEspacio(ruta: string): string {
	const final = resolve(ruta.trim());
	mkdirSync(final, { recursive: true });
	const lista = espaciosDeProyectos();
	if (!lista.some((r) => mismaRuta(r, final))) lista.push(final);
	escribirJson(ARCHIVO_ESPACIOS, { ...leerEspacios(), proyectos: lista });
	return final;
}

export function esCarpetaProtegida(ruta: string): boolean {
	const r = resolve(ruta);
	if (r === parse(r).root || r === resolve(homedir())) return true;
	return espaciosDeProyectos().some((e) => {
		const rel = relative(r, resolve(e));
		return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
	});
}

export function trabajosDeUnSoloTrabajo(): string[] {
	const e = leerEspacios();
	const lista = Array.isArray(e.trabajos) ? e.trabajos.filter((r) => typeof r === "string" && r.trim()) : [];
	return lista.map((r) => resolve(r));
}

export function agregarTrabajo(ruta: string): string {
	const final = resolve(ruta.trim());
	const lista = trabajosDeUnSoloTrabajo();
	if (!lista.some((r) => mismaRuta(r, final))) lista.push(final);
	escribirJson(ARCHIVO_ESPACIOS, { ...leerEspacios(), trabajos: lista });
	return final;
}

export function quitarTrabajo(ruta: string): void {
	const lista = trabajosDeUnSoloTrabajo();
	const queda = lista.filter((r) => !mismaRuta(r, ruta));
	if (queda.length !== lista.length) escribirJson(ARCHIVO_ESPACIOS, { ...leerEspacios(), trabajos: queda });
}

const dos = (n: number) => String(n).padStart(2, "0");
const CODIGO = /^(\d\d)_(\d\d)_N(\d\d)(\s|$)/;

export function siguienteCodigo(espacios: string[], fecha = new Date()): string {
	const prefijo = `${dos(fecha.getFullYear() % 100)}_${dos(fecha.getMonth() + 1)}_`;
	let mayor = 0;
	for (const espacio of espacios) {
		for (const nombre of existsSync(espacio) ? readdirSync(espacio) : []) {
			const m = CODIGO.exec(nombre);
			if (m && `${m[1]}_${m[2]}_` === prefijo) mayor = Math.max(mayor, Number(m[3]));
		}
	}
	if (mayor >= 99) throw new Error(`Este mes ya tiene 99 proyectos (${prefijo}N99): el correlativo de dos cifras no alcanza.`);
	return `${prefijo}N${dos(mayor + 1)}`;
}

export const parteValida = (texto: string) => Boolean(texto.trim()) && !/[\\/:*?"<>|]/.test(texto) && !esParteComun(texto.trim());


export function etiquetaDelProyecto(raiz: string, destino: { tipo: string; carpeta?: string; proyecto?: string }): string | undefined {
	if (destino.tipo !== "proyecto" || !destino.carpeta || !destino.proyecto) return undefined;
	return resolve(raiz).toLowerCase() === resolve(destino.carpeta).toLowerCase() ? undefined : destino.proyecto;
}

export function discosDelEquipo(): string[] {
	const fijos = process.env.OA_DISCOS?.split(";").map((d) => d.trim()).filter(Boolean);
	if (fijos?.length) return fijos.map((d) => (d.endsWith("\\") ? d : `${d}\\`));
	const discos: string[] = [];
	for (let c = 67; c <= 90; c++) {
		const raiz = `${String.fromCharCode(c)}:\\`;
		try {
			if (existsSync(raiz)) discos.push(raiz);
		} catch {
		}
	}
	const propio = parse(fileURLToPath(import.meta.url)).root.toUpperCase();
	return [...discos.filter((d) => d === propio), ...discos.filter((d) => d !== propio)];
}
