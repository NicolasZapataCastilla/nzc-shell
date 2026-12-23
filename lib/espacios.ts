import { SessionManager } from "@earendil-works/pi-coding-agent";
import { literalDePowerShell } from "./literal-powershell.ts";
import { lanzarSuelto } from "./lanzar.ts";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { FICHA_DE_PROYECTO } from "../memoriam/pi/capa/memoria.ts";
import { nombreDeCarpeta } from "./puntos.ts";
import { asegurarComun } from "./comun.ts";
import { agregarParte } from "./partes.ts";
import { agregarEspacio, esCarpetaProtegida, espaciosDeProyectos, leerEspacios, MODULAR, PARTE_SUGERIDA, parteValida, raicesDe, siguienteCodigo, type Espacios } from "./espacios-lista.ts";
import { darDeAltaEnSitio, darDeAltaMonolitico, MOTIVO_REPO_AJENO, motivoParaNoSerTrabajo, PEDIDO_DE_MAPA } from "./alta-en-sitio.ts";

export { agregarEspacio, darDeAltaEnSitio, darDeAltaMonolitico, esCarpetaProtegida, espaciosDeProyectos, MOTIVO_REPO_AJENO, leerEspacios, motivoParaNoSerTrabajo, PARTE_SUGERIDA, PEDIDO_DE_MAPA, parteValida, siguienteCodigo, type Espacios };

const CARPETA_ENTORNO = join(homedir(), ".organizacion-agentica");
const ARCHIVO_RECIENTES = join(CARPETA_ENTORNO, "carpetas-recientes.json");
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

export { asegurarDivisiones, discosDelEquipo, estaOculto, fueraDeLosEspacios, ocultarProyecto, opcionesDeEspacio, vistaDeProyectos } from "./espacios-lista.ts";

export type DatosProyecto = { nombre: string; parte: string; espacio: string; perfil?: string };
export type { Alta } from "./alta-en-sitio.ts";
import type { Alta } from "./alta-en-sitio.ts";

export async function darDeAlta(datos: DatosProyecto, fecha = new Date()): Promise<Alta> {
	const nombre = datos.nombre.trim().replace(/\s+/g, " ");
	if (!nombre) throw new Error("El proyecto necesita un nombre.");
	const nombreParte = datos.parte.trim().replace(/\s+/g, " ");
	if (!parteValida(nombreParte)) throw new Error(`"${datos.parte}" no sirve como nombre de la primera parte.`);
	const espacio = resolve(datos.espacio);
	const modular = join(espacio, MODULAR);
	mkdirSync(modular, { recursive: true });
	const codigo = siguienteCodigo(raicesDe([...new Set([...espaciosDeProyectos(), espacio])]), fecha);
	const id = `${codigo} ${nombreDeCarpeta(nombre)}`;
	const carpetaProyecto = join(modular, id);
	if (existsSync(carpetaProyecto)) throw new Error(`Ya existe la carpeta ${carpetaProyecto}.`);
	mkdirSync(carpetaProyecto);
	escribirJson(join(carpetaProyecto, FICHA_DE_PROYECTO), { nombre: id, codigo, creado: fecha.getTime(), ubicacion: resolve(carpetaProyecto) });
	await asegurarComun(carpetaProyecto, id, fecha);
	const parte = await agregarParte(carpetaProyecto, { nombre: nombreParte, perfil: datos.perfil });
	return { carpetaProyecto, parte, id };
}

export function escribirSesionEn(cwd: string, entradas: { tipo: string; datos: unknown }[]): string {
	const sm = SessionManager.create(cwd);
	const archivo = sm.getSessionFile();
	const cabecera = sm.getHeader();
	if (!archivo || !cabecera) throw new Error("Pi no dio la ruta de la sesión nueva.");
	mkdirSync(dirname(archivo), { recursive: true });
	let padre: string | null = null;
	const lineas = [JSON.stringify(cabecera)];
	for (const e of entradas) {
		const id = randomBytes(4).toString("hex");
		lineas.push(JSON.stringify({ type: "custom", id, parentId: padre, timestamp: new Date().toISOString(), customType: e.tipo, data: e.datos }));
		padre = id;
	}
	writeFileSync(archivo, lineas.join("\n") + "\n", "utf8");
	return archivo;
}

export function ponerReciente(ruta: string, origen?: string): void {
	const quitar = origen && !esCarpetaProtegida(origen) && (!existsSync(origen) || vacia(origen)) ? origen : undefined;
	const limpio = (r: string) => resolve(r).replace(/\\+$/, "").toLowerCase();
	const lista = (leerJson<string[]>(ARCHIVO_RECIENTES) ?? []).filter((r) => typeof r === "string" && limpio(r) !== limpio(ruta) && (!quitar || limpio(r) !== limpio(quitar)));
	escribirJson(ARCHIVO_RECIENTES, [resolve(ruta), ...lista].slice(0, 8));
}

export function quitarReciente(ruta: string): void {
	const limpio = (r: string) => resolve(r).replace(/\\+$/, "").toLowerCase();
	const lista = (leerJson<string[]>(ARCHIVO_RECIENTES) ?? []).filter((r) => typeof r === "string");
	const queda = lista.filter((r) => limpio(r) !== limpio(ruta));
	if (queda.length !== lista.length) escribirJson(ARCHIVO_RECIENTES, queda);
}

function vacia(ruta: string): boolean {
	try {
		return statSync(ruta).isDirectory() && readdirSync(ruta).length === 0;
	} catch {
		return false;
	}
}

export function borrarOrigenSiVacio(origen: string): "borrada" | "al-cerrar" | "se-queda" {
	if (esCarpetaProtegida(origen) || !vacia(origen)) return "se-queda";
	try {
		rmdirSync(origen);
		if (!existsSync(origen)) return "borrada";
	} catch {
	}
	const q = literalDePowerShell;
	const guion = [
		`$p = ${q(origen)}`,
		`$ids = @(${process.ppid})`,
		`$abuelo = (Get-CimInstance Win32_Process -Filter "ProcessId=${process.ppid}" -ErrorAction SilentlyContinue).ParentProcessId`,
		`if ($abuelo) { $ids += $abuelo }`,
		`Wait-Process -Id $ids -ErrorAction SilentlyContinue`,
		`for ($i = 0; $i -lt 30; $i++) { if (-not (Test-Path -LiteralPath $p)) { break }; if (@(Get-ChildItem -LiteralPath $p -Force).Count -gt 0) { break }; Remove-Item -LiteralPath $p -ErrorAction SilentlyContinue; Start-Sleep -Seconds 2 }`,
	].join("; ");
	const vigilante = Buffer.from(guion, "utf16le").toString("base64");
	const neutra = CARPETA_ENTORNO;
	const lanzador = `Start-Process powershell -WindowStyle Hidden -WorkingDirectory ${q(neutra)} -ArgumentList '-NoProfile','-WindowStyle','Hidden','-EncodedCommand','${vigilante}'`;
	void lanzarSuelto("powershell", ["-NoProfile", "-EncodedCommand", Buffer.from(lanzador, "utf16le").toString("base64")], { detached: false, cwd: neutra });
	return "al-cerrar";
}
