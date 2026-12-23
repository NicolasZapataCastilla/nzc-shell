#!/usr/bin/env node

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { borrarTodo } from "../instalacion/borrar.mjs";
import { ambienteLimpio, bajarZip } from "../instalacion/programas.mjs";
import { carpetaDeNzc } from "../lanzador/aislado.mjs";

const AQUI = join(dirname(fileURLToPath(import.meta.url)), "skillspector");
const REQUISITOS = join(AQUI, "requisitos.txt");
export const VERSION_SKILLSPECTOR = "2.13.8";
const FICHA = ".revisor-listo";
const TOPE_MS = 20 * 60 * 1000;
const ejecutar = promisify(execFile);

export const datosDelPython = () => JSON.parse(readFileSync(join(AQUI, "python.json"), "utf8"));
export const carpetaDelRevisor = (env = process.env) => join(carpetaDeNzc(env), "revisor");
export const pythonDelRevisor = (carpeta = carpetaDelRevisor()) => join(carpeta, "python.exe");

export const ARRANCAR_REVISOR = ["-I", "-c", "from skillspector.cli_entry import app; app()"];

export const huellaDelRevisor = () => createHash("sha256").update(datosDelPython().sha256).update(readFileSync(REQUISITOS, "utf8").replace(/\r\n/g, "\n")).digest("hex");

export function revisorListo(carpeta = carpetaDelRevisor()) {
	try {
		return existsSync(pythonDelRevisor(carpeta)) && readFileSync(join(carpeta, FICHA), "utf8").trim() === huellaDelRevisor();
	} catch {
		return false;
	}
}

async function instalarPaquetes(python) {
	const opciones = ["--no-input", "--disable-pip-version-check", "--no-warn-script-location", "--no-compile", "--no-cache-dir", "--require-hashes", "--only-binary=:all:"];
	await ejecutar(python, ["-I", "-m", "pip", "install", ...opciones, "-r", REQUISITOS], { encoding: "utf8", windowsHide: true, timeout: TOPE_MS, maxBuffer: 64 * 1024 * 1024, env: ambienteLimpio(process.env) });
	await ejecutar(python, ["-I", "-m", "compileall", "-q", "-j", "0", join(dirname(python), "Lib")], { windowsHide: true, timeout: 5 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 }).catch(() => {});
	const { stdout } = await ejecutar(python, [...ARRANCAR_REVISOR, "--version"], { encoding: "utf8", windowsHide: true, timeout: 2 * 60 * 1000 });
	if (!stdout.includes(VERSION_SKILLSPECTOR)) throw new Error(`se esperaba SkillSpector ${VERSION_SKILLSPECTOR} y respondió «${stdout.trim()}»`);
}

export async function instalarRevisor({ carpeta = carpetaDelRevisor(), bajar = bajarZip, paquetes = instalarPaquetes, avisar = () => {} } = {}) {
	if (revisorListo(carpeta)) return { ok: true, mensaje: "el revisor ya está" };
	if (process.platform !== "win32") return { ok: false, mensaje: "el revisor se instala solo en Windows; en otro sistema, nombra su programa en NZC_SKILLSPECTOR" };
	const { version, url, sha256, carpetaDelZip } = datosDelPython();
	borrarTodo(carpeta);
	avisar(`Bajando Python ${version}, solo para el revisor…`);
	const r = await bajar({ id: "revisor", url, sha256, carpetaDelZip, destino: carpeta, cache: join(dirname(carpeta), "cache") });
	if (!r.ok) return { ok: false, mensaje: r.mensaje };
	avisar("Instalando SkillSpector y sus paquetes, con versiones y huellas fijas…");
	try {
		await paquetes(pythonDelRevisor(carpeta));
	} catch (error) {
		borrarTodo(carpeta);
		const motivo = `${error.stderr ?? ""}`.trim().split(/\r?\n/).filter((l) => /error/i.test(l)).at(-1) ?? error.message;
		return { ok: false, mensaje: `revisor: no se pudieron instalar sus paquetes (${String(motivo).slice(0, 300)})` };
	}
	writeFileSync(join(carpeta, FICHA), `${huellaDelRevisor()}\n`);
	return { ok: true, mensaje: "revisor: instalado, huellas comprobadas" };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const r = await instalarRevisor({ avisar: console.log });
	console.log(r.mensaje);
	process.exitCode = r.ok ? 0 : 1;
}
