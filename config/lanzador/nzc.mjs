#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isatty } from "node:tty";
import { basename, delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { actualizar, repositorioDeNzc } from "../instalacion/actualizar.mjs";
import { ordenDesinstalar } from "../instalacion/desinstalar.mjs";
import { ordenRevisar } from "../instalacion/revisar.mjs";
import { volver } from "../instalacion/versiones.mjs";
import { carpetaDeMemoriaGeneral, llevarMemoriaGeneral } from "./memoria-general.mjs";
import { RAIZ, ajustarAjustes, ambienteAislado, bashDeGit, carpetaDeNzc, carpetaPiDelEntorno, estaInstalada, lugaresDe, npmPropio, piDeLaVersion, piFijo, versionDelRepo } from "./aislado.mjs";

const PAQUETE = join("node_modules", "@earendil-works", "pi-coding-agent");

function arranqueDe(carpetaPaquete) {
	try {
		const datos = JSON.parse(readFileSync(join(carpetaPaquete, "package.json"), "utf8"));
		const bin = typeof datos.bin === "string" ? datos.bin : datos.bin?.pi;
		if (!bin) return undefined;
		const ruta = join(carpetaPaquete, bin);
		return existsSync(ruta) ? ruta : undefined;
	} catch {
		return undefined;
	}
}

export function buscarPi(path = process.env.PATH ?? process.env.Path ?? "") {
	for (const carpeta of path.split(delimiter).filter(Boolean)) {
		const junto = arranqueDe(join(carpeta, PAQUETE));
		if (junto) return junto;
		const enlace = join(carpeta, "pi");
		if (process.platform !== "win32" && existsSync(enlace)) {
			try {
				const real = realpathSync(enlace);
				const marca = "/node_modules/@earendil-works/pi-coding-agent/";
				const i = real.lastIndexOf(marca);
				if (i >= 0 && arranqueDe(real.slice(0, i + marca.length - 1))) return real;
			} catch {
			}
		}
	}
	return undefined;
}

export function variablesDelEntorno(base = process.env, casa = homedir()) {
	return { ...base, PI_CODING_AGENT_DIR: join(casa, ".organizacion-agentica", "agent"), PI_SKIP_VERSION_CHECK: "1" };
}

export function elegirArranque(env = process.env, { casa = homedir(), bash = bashDeGit, memoria = llevarMemoriaGeneral } = {}) {
	const arranque = arranqueDePi(env, { casa, bash });
	return arranque.error ? arranque : { ...arranque, env: conMemoriaGeneral(arranque.env, { casa, memoria }) };
}

function conMemoriaGeneral(env, { casa, memoria }) {
	if (env.MEMORIAM_DATA_DIR) return env;
	let r;
	try {
		r = memoria({ casa });
	} catch (e) {
		process.stderr.write(`nzc: no pude llevar la memoria general a su carpeta (${e.message}); sigo con la de antes.\n`);
		return env;
	}
	if (r.estado === "despues") return env;
	if (r.estado === "llevada") process.stderr.write(`nzc: la memoria general ahora está en ${r.hasta}; la de antes queda igual en ${r.desde}.\n`);
	return { ...env, MEMORIAM_DATA_DIR: carpetaDeMemoriaGeneral(casa) };
}

function arranqueDePi(env, { casa, bash }) {
	const lugares = lugaresDe(carpetaDeNzc(env), versionDelRepo());
	if (estaInstalada(lugares)) {
		const pi = piDeLaVersion(lugares);
		if (pi.error) return { error: pi.error };
		try {
			ajustarAjustes(carpetaPiDelEntorno(casa), lugares, { bash: bash(), npmCommand: npmPropio(lugares), raiz: RAIZ });
		} catch (e) {
			process.stderr.write(`nzc: no pude poner al día los ajustes de Pi de nzc-shell (${e.message}); abro igual.\n`);
		}
		return { node: lugares.node, cli: pi.cli, env: ambienteAislado(env, lugares, casa) };
	}
	const cli = env.NZC_PI_CLI || buscarPi(env.PATH ?? env.Path ?? "");
	if (!cli) return { error: "nzc: no encontré Pi. Corre el instalador de nzc-shell (instalar.ps1), cierra y abre la terminal, y vuelve a probar." };
	return { node: process.execPath, cli, env: variablesDelEntorno(env, casa) };
}

export const PERFIL_DEL_ENTORNO = "{b1397b5e-5baf-5d01-8f83-69ba80a084c3}";

export function vaEnPestanaNueva(env = process.env, argumentos = process.argv.slice(2), plataforma = process.platform) {
	if (plataforma !== "win32" || argumentos.length > 0) return false;
	if (!env.WT_SESSION || !env.WT_PROFILE_ID || env.TERM_PROGRAM === "vscode") return false;
	return env.WT_PROFILE_ID.toLowerCase() !== PERFIL_DEL_ENTORNO;
}

export function vaEnVentanaPortatil(env = process.env, argumentos = process.argv.slice(2), portatil = wtPortatil(env), plataforma = process.platform) {
	if (plataforma !== "win32" || argumentos.length > 0 || !portatil) return false;
	return !env.WT_SESSION && env.TERM_PROGRAM !== "vscode";
}

function wtPortatil(env = process.env) {
	const wt = join(lugaresDe(carpetaDeNzc(env), versionDelRepo()).terminal, "wt.exe");
	return existsSync(wt) ? wt : undefined;
}

function abrirPestana(carpeta, wt = "wt.exe") {
	const r = spawnSync(wt, ["-w", "0", "nt", "-p", PERFIL_DEL_ENTORNO, "-d", carpeta.replace(/;/g, "\\;")], { windowsHide: true, timeout: 10000 });
	return !r.error && r.status === 0;
}

export function comprobarEstaVersion(env = process.env) {
	const lugares = lugaresDe(carpetaDeNzc(env), versionDelRepo());
	if (!estaInstalada(lugares)) return { ok: false, mensaje: `nzc: falta el Node de la versión ${lugares.version} en ${lugares.node}` };
	const pi = piDeLaVersion(lugares);
	if (pi.error) return { ok: false, mensaje: pi.error };
	const r = spawnSync(lugares.node, [pi.cli, "--version"], { env: ambienteAislado(env, lugares), encoding: "utf8", windowsHide: true, timeout: 30_000 });
	const respuesta = (r.stdout ?? "").trim();
	if (r.status !== 0 || respuesta !== piFijo()) return { ok: false, mensaje: `nzc: Pi no respondió su versión (${respuesta || (r.stderr ?? "").trim() || r.status})` };
	return { ok: true, mensaje: `nzc-shell ${lugares.version} lista: Pi ${respuesta}` };
}

function ordenPropia(argumentos = process.argv.slice(2), env = process.env) {
	if (argumentos[0] === "desinstalar") return ordenDesinstalar(argumentos.slice(1), { carpeta: resolve(carpetaDeNzc(env)), casa: homedir() });
	if (argumentos.length !== 1) return undefined;
	if (argumentos[0] === "--nzc-comprobar") {
		const r = comprobarEstaVersion(env);
		(r.ok ? console.log : console.error)(r.mensaje);
		return r.ok ? 0 : 1;
	}
	if (argumentos[0] === "revisar") return ordenRevisar({ env });
	if (argumentos[0] === "actualizar") {
		return actualizar({ carpeta: resolve(carpetaDeNzc(env)), actual: versionDelRepo(), repo: repositorioDeNzc(env), env }).then((r) => {
			(r.codigo === 0 ? console.log : console.error)(`nzc: ${r.mensaje}`);
			return r.codigo;
		});
	}
	if (argumentos[0] === "volver") {
		const r = volver(resolve(carpetaDeNzc(env)), env);
		(r.ok ? console.log : console.error)(`nzc: ${r.mensaje}`);
		return r.ok ? 0 : 1;
	}
	return undefined;
}

function principal() {
	const propia = ordenPropia();
	if (propia !== undefined) {
		Promise.resolve(propia).then((codigo) => process.exit(codigo));
		return;
	}
	if (vaEnPestanaNueva() && abrirPestana(process.cwd())) {
		console.log("nzc: nzc-shell se abrió en una pestaña nueva.");
		return;
	}
	const portatil = wtPortatil();
	if (vaEnVentanaPortatil(process.env, process.argv.slice(2), portatil) && abrirPestana(process.cwd(), portatil)) {
		console.log("nzc: nzc-shell se abrió en su ventana.");
		return;
	}
	const arranque = elegirArranque();
	if (arranque.error) {
		console.error(arranque.error);
		process.exit(1);
	}
	process.on("SIGINT", () => {});
	void abrirHastaQueCargue(arranque).then((codigo) => process.exit(codigo));
}

async function abrirHastaQueCargue(arranque) {
	for (;;) {
		const { codigo, errores } = await abrirPi(arranque);
		if (codigo === 0) return 0;
		const piezas = piezasQueNoCargan(errores);
		if (!piezas.length) return codigo;
		const lineas = explicacion(piezas);
		const apartables = piezas.every((p) => sePuedeApartar(p.ruta));
		if (!apartables || !isatty(0) || !isatty(1)) {
			const salida = apartables ? "Escribe nzc en una terminal para abrir sin ella con un clic." : "No es un archivo suelto que se pueda apartar: revisa la instalación (docs/instalacion.md) o pide ayuda.";
			process.stderr.write(`\n${[...lineas, "", salida].join("\n")}\n`);
			return codigo;
		}
		const carpeta = carpetaDeApartadas();
		const una = piezas.length === 1;
		const la = una ? "la" : "las";
		const pregunta = [...lineas, "", `Puedo apartar${la} y abrir nzc-shell sin ${una ? "ella" : "ellas"}. ${una ? "Queda" : "Quedan"} en`, `  ${carpeta}`, `en una carpeta con la fecha y un LEEME que dice cómo devolver${la}.`];
		const opciones = [una ? "Abrir sin ella" : "Abrir sin ellas", "Salir"];
		if (preguntar(pregunta, opciones) !== 0) {
			process.stderr.write(`nzc: no abrí nzc-shell; ${una ? "la pieza sigue" : "las piezas siguen"} donde ${una ? "estaba" : "estaban"}.\n`);
			return codigo;
		}
		const destino = apartar(piezas.map((p) => p.ruta), carpeta);
		process.stdout.write(`nzc: ${una ? "apartada" : "apartadas"} en ${destino}. Abriendo nzc-shell…\n`);
	}
}

function abrirPi({ node, cli, env }) {
	return new Promise((listo) => {
		const pi = spawn(node, [cli, ...process.argv.slice(2)], { stdio: ["inherit", "inherit", "pipe"], env });
		let errores = "";
		pi.stderr.on("data", (d) => {
			process.stderr.write(d);
			errores = (errores + d.toString("utf8")).slice(-64 * 1024);
		});
		pi.on("error", (e) => {
			console.error(`nzc: no se pudo abrir Pi (${e.message}).`);
			listo({ codigo: 1, errores: "" });
		});
		pi.on("close", (codigo) => listo({ codigo: codigo ?? 1, errores }));
	});
}

export function piezasQueNoCargan(texto) {
	const piezas = [];
	const patron = /Error: Failed to load extension "([^"]+)": ([\s\S]*?)(?=\r?\n(?:Error: |Warning: |Hint: )|\s*$)/g;
	for (const m of texto.replace(/\x1b\[[0-9;]*m/g, "").matchAll(patron)) piezas.push({ ruta: m[1], error: m[2].replace(/^Failed to load extension: /, "").trim() });
	return piezas;
}

export function resumenDelError(error) {
	const lineas = error.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
	const primera = (lineas[0] ?? "").replace(/^(\w*Error): [A-Za-z]:\\: /, "$1: ");
	const lugar = error.match(/:(\d+):(\d+)\s*$/m);
	const enLinea = lugar ? ` en la línea ${lugar[1]}` : "";
	const falta = primera.match(/Cannot find (?:module|package) '([^']+)'/);
	if (/^(ParseError|SyntaxError)/.test(primera)) return { simple: `Tiene un error de escritura${enLinea}.`, tecnico: `${primera}${lugar ? ` (línea ${lugar[1]}, columna ${lugar[2]})` : ""}` };
	if (falta) return { simple: `Le falta un archivo que usa: ${falta[1]}.`, tecnico: primera };
	return { simple: `No se pudo cargar${enLinea}.`, tecnico: primera };
}

function explicacion(piezas) {
	const lineas = [`nzc: nzc-shell no abrió porque ${piezas.length === 1 ? "una pieza no carga" : `${piezas.length} piezas no cargan`}.`];
	for (const p of piezas) {
		const { simple, tecnico } = resumenDelError(p.error);
		lineas.push("", `  ${basename(p.ruta)}  (${dirname(p.ruta)})`, `  ${simple}`, `  ${tecnico}`);
	}
	return lineas;
}

export function sePuedeApartar(ruta) {
	try {
		return basename(dirname(ruta)).toLowerCase() === "extensions" && /\.(ts|js|mjs)$/i.test(ruta) && statSync(ruta).isFile();
	} catch {
		return false;
	}
}

export function carpetaDeApartadas(casa = homedir()) {
	return join(casa, ".organizacion-agentica", "apartadas");
}

export function apartar(rutas, carpeta, fecha = new Date()) {
	const dos = (n) => String(n).padStart(2, "0");
	const nombre = `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())} ${dos(fecha.getHours())}-${dos(fecha.getMinutes())}-${dos(fecha.getSeconds())}`;
	const destino = join(carpeta, nombre);
	mkdirSync(destino, { recursive: true });
	const leeme = [`Piezas apartadas por el lanzador nzc el ${dos(fecha.getDate())}/${dos(fecha.getMonth() + 1)}/${fecha.getFullYear()} a las ${dos(fecha.getHours())}:${dos(fecha.getMinutes())}, porque no cargaban y nzc-shell no abría.`, "Para devolver una, corrígela y muévela de vuelta a su carpeta:", ""];
	for (const ruta of rutas) {
		let final = join(destino, basename(ruta));
		for (let n = 2; existsSync(final); n++) final = join(destino, `${n}-${basename(ruta)}`);
		try {
			renameSync(ruta, final);
		} catch {
			copyFileSync(ruta, final);
			unlinkSync(ruta);
		}
		leeme.push(`* ${basename(final)}  →  ${dirname(ruta)}${basename(final) !== basename(ruta) ? ` (con el nombre ${basename(ruta)})` : ""}`);
	}
	writeFileSync(join(destino, "LEEME.txt"), `${leeme.join("\r\n")}\r\n`, "utf8");
	return destino;
}

function preguntar(lineas, opciones) {
	const script = fileURLToPath(new URL("./pregunta.mjs", import.meta.url));
	const r = spawnSync(process.execPath, [script, JSON.stringify({ lineas, opciones })], { stdio: "inherit" });
	return typeof r.status === "number" && r.status < opciones.length ? r.status : undefined;
}

function esElPrincipal() {
	if (!process.argv[1]) return false;
	try {
		const a = realpathSync(resolve(process.argv[1]));
		const b = realpathSync(fileURLToPath(import.meta.url));
		return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
	} catch {
		return false;
	}
}

if (esElPrincipal()) principal();
