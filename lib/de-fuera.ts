import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { borrarTodo } from "../config/instalacion/borrar.mjs";
import { buscarSkills } from "../config/skills/revisar-skill.mjs";
import { enPalabras, revisarHook } from "../config/skills/senales.mjs";
import { copiarCarpeta } from "./copiar.ts";

export type Clase = "skill" | "hook";
export type Veredicto = "entra" | "mirar" | "no-entra" | "incompleta";
export type Revision = { veredicto: Veredicto; nombre: string; descripcion: string; puntos: string[]; momentos: string[]; faltaRevisor?: boolean };
export type Traida = { clase: Clase; nombre: string; origen: string; fecha: string; veredicto: Veredicto; huella: string; ruta: string };

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REVISAR = join(RAIZ, "config", "skills", "revisar-skill.mjs");
const INSTALAR = join(RAIZ, "config", "skills", "instalar-skillspector.mjs");
const PROBAR_CARGA = join(RAIZ, "skills", "crear-hook", "scripts", "probar-carga.mjs");
const TOPE_REVISION_MS = 5 * 60_000;
const TOPE_INSTALAR_MS = 20 * 60_000;
const TOPE_BYTES = 30 * 1024 * 1024;
const NOMBRE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const megasDelRevisor = (): { megas: number; disco: number } => JSON.parse(readFileSync(join(RAIZ, "config", "skills", "skillspector", "python.json"), "utf8"));

export const correrNode = (args: string[], tope: number) =>
	new Promise<{ bien: boolean; salida: string }>((listo) => {
		execFile(process.execPath, args, { timeout: tope, windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (error, salida, fallo) => listo({ bien: !error, salida: `${salida}${error ? fallo : ""}`.trim() }));
	});

export const instalarRevisor = () => correrNode([INSTALAR], TOPE_INSTALAR_MS);
export const probarCarga = (archivo: string) => correrNode([PROBAR_CARGA, archivo], 60_000);

export function revisarEnlacesYPeso(ruta: string): string | undefined {
	let bytes = 0;
	let enlace: string | undefined;
	const mirar = (r: string) => {
		const d = lstatSync(r);
		if (d.isSymbolicLink()) enlace ??= basename(r);
		else if (d.isDirectory()) for (const n of readdirSync(r)) mirar(join(r, n));
		else bytes += d.size;
	};
	mirar(ruta);
	if (enlace) return `${enlace} es un enlace a otro lugar`;
	return bytes > TOPE_BYTES ? "pesa más de 30 MB" : undefined;
}

export function apartar(clase: Clase, ruta: string): { copia: string; borrar: () => void } | { error: string } {
	if (!ruta || !existsSync(ruta)) return { error: `there is nothing at ${ruta || "(empty path)"}` };
	let desde = resolve(ruta);
	if (clase === "skill") {
		if (basename(desde) === "SKILL.md") desde = dirname(desde);
		if (!statSync(desde).isDirectory()) return { error: "a skill is a folder with its SKILL.md" };
		const halladas = buscarSkills(desde) as string[];
		if (!halladas.length) return { error: "there is no SKILL.md in that folder" };
		if (halladas.length > 1) return { error: `there are ${halladas.length} skills in that folder; choose one: ${halladas.map((h) => basename(h)).slice(0, 30).join(", ")}` };
		desde = halladas[0]!;
	} else if (!/\.(?:ts|js)$/.test(desde) || !statSync(desde).isFile()) return { error: "a hook is one .ts or .js file" };
	const falla = revisarEnlacesYPeso(desde);
	if (falla) return { error: `it does not come in: ${falla}` };
	const trabajo = mkdtempSync(join(tmpdir(), "nzc-de-fuera-"));
	const copia = join(trabajo, basename(desde));
	if (clase === "skill") copiarCarpeta(desde, copia, new Set([".git", "node_modules"]));
	else copyFileSync(desde, copia);
	return { copia, borrar: () => borrarTodo(trabajo) };
}

export function huellaDe(ruta: string): string {
	const h = createHash("sha256");
	const sumar = (r: string, nombre: string) => {
		if (statSync(r).isDirectory()) for (const n of readdirSync(r).sort()) sumar(join(r, n), `${nombre}/${n}`);
		else h.update(nombre).update("\0").update(readFileSync(r));
	};
	sumar(ruta, "");
	return h.digest("hex");
}

const descripcionDe = (copia: string) => (/^description:\s*(.+)$/m.exec(readFileSync(join(copia, "SKILL.md"), "utf8"))?.[1] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2");

type DeSkill = { veredicto: Veredicto; seguridad: { puntos: string[]; falta?: boolean }; calidad: { archivo: string; linea: number; texto: string; detalle: string }[] };

export async function revisar(clase: Clase, copia: string, correr = correrNode): Promise<Revision> {
	if (clase === "hook") {
		const r = revisarHook(copia) as { veredicto: Veredicto; eventos: string[]; hallazgos: Parameters<typeof enPalabras>[0][] };
		return { veredicto: r.veredicto, nombre: basename(copia).replace(/\.(?:ts|js)$/, ""), descripcion: "", puntos: r.hallazgos.map(enPalabras), momentos: r.eventos };
	}
	const base = { nombre: basename(copia), descripcion: descripcionDe(copia), momentos: [] };
	const { salida } = await correr([REVISAR, "--json", copia], TOPE_REVISION_MS);
	let r: DeSkill | undefined;
	try {
		r = (JSON.parse(salida.slice(salida.indexOf("["))) as DeSkill[])[0];
	} catch {
	}
	if (!r) return { ...base, veredicto: "incompleta", puntos: ["la revisión no terminó"] };
	return {
		...base,
		veredicto: r.veredicto,
		faltaRevisor: r.seguridad.falta,
		puntos: [...r.seguridad.puntos, ...r.calidad.map((c) => `${c.archivo}:${c.linea} · ${c.detalle}${c.texto ? `: ${c.texto}` : ""}`)],
	};
}

export function destinoDe(clase: Clase, nombre: string, extension: string, lugar: { agente: string; proyecto?: string }): string {
	if (clase === "skill") return lugar.proyecto ? join(lugar.proyecto, ".agents", "skills", nombre) : join(lugar.agente, "skills", nombre);
	return lugar.proyecto ? join(lugar.proyecto, ".pi", "extensions", `${nombre}${extension}`) : join(lugar.agente, "extensions", `${nombre}${extension}`);
}

export const nombreValido = (nombre: string) => NOMBRE.test(nombre) && nombre.length <= 64;

export function colocar(clase: Clase, copia: string, destino: string): void {
	if (existsSync(destino)) throw new Error("ya existe");
	mkdirSync(dirname(destino), { recursive: true });
	const temporal = `${destino}.trayendo-${process.pid}`;
	try {
		if (clase === "skill") copiarCarpeta(copia, temporal);
		else copyFileSync(copia, temporal);
		renameSync(temporal, destino);
	} catch (e) {
		borrarTodo(temporal);
		throw e;
	}
}

export const archivoDeTraidas = (agente: string) => join(agente, "de-fuera.json");

export function leerTraidas(archivo: string): Traida[] {
	try {
		const l = JSON.parse(readFileSync(archivo, "utf8")) as Traida[];
		return Array.isArray(l) ? l : [];
	} catch {
		return [];
	}
}

export function anotarTraida(archivo: string, t: Traida): void {
	const igual = (x: Traida) => x.ruta.toLowerCase() === t.ruta.toLowerCase();
	const temporal = `${archivo}.${process.pid}.tmp`;
	writeFileSync(temporal, `${JSON.stringify([...leerTraidas(archivo).filter((x) => !igual(x)), t], null, 2)}\n`, "utf8");
	renameSync(temporal, archivo);
}

export const traidaDe = (archivo: string, ruta: string) => leerTraidas(archivo).find((t) => resolve(ruta).toLowerCase().startsWith(resolve(t.ruta).toLowerCase()));

export function hooksDeLaCarpeta(carpeta: string): string[] {
	const dir = join(carpeta, ".pi", "extensions");
	if (!existsSync(dir)) return [];
	const lineas: string[] = [];
	for (const nombre of readdirSync(dir)) {
		if (!/\.(?:ts|js)$/.test(nombre) || /\.(?:prueba|test)\.\w+$/.test(nombre)) continue;
		const r = revisarHook(join(dir, nombre)) as { veredicto: Veredicto; hallazgos: { nivel: Veredicto; que: string }[] };
		const graves = r.hallazgos.filter((h) => h.nivel === "no-entra");
		const que = (graves.length ? graves : r.hallazgos).slice(0, 2).map((h) => h.que).join("; ");
		lineas.push(`${graves.length ? "⛔" : r.veredicto === "mirar" ? "⚠" : "✓"} ${nombre}${que ? `: ${que}` : ": sin nada raro a la vista"}`);
	}
	return lineas;
}
