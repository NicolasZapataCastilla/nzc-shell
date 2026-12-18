#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ejecutableSkillSpector } from "./revisar-skill.mjs";

const CARPETA = join(dirname(fileURLToPath(import.meta.url)), "skillspector");
const VENV = join(CARPETA, ".venv");
const VERSION = "2.13.8";
const ejecutar = (programa, argumentos, opciones = {}) => execFileSync(programa, argumentos, { encoding: "utf8", windowsHide: true, ...opciones });

function versionDe(programa) {
	try {
		return ejecutar(programa, ["-c", "import sys; print('%d.%d' % sys.version_info[:2])"], { stdio: ["ignore", "pipe", "ignore"] }).trim();
	} catch {
		return null;
	}
}

const ejecutable = ejecutableSkillSpector();
if (existsSync(ejecutable)) {
	const instalada = ejecutar(ejecutable, ["--version"]).trim();
	if (instalada.includes(VERSION)) {
		console.log(`SkillSpector ${VERSION} ya está instalado.`);
		process.exit(0);
	}
	console.log(`Hay otra versión de SkillSpector (${instalada}). Borra ${VENV} y vuelve a correr este instalador.`);
	process.exit(1);
}

const candidatos = process.env.NZC_PYTHON ? [process.env.NZC_PYTHON] : ["python", "python3"];
const python = candidatos.find((p) => ["3.12", "3.13"].includes(versionDe(p)));
if (!python) {
	const hallados = candidatos.map((p) => `${p}: ${versionDe(p) ?? "no está"}`).join(", ");
	console.log(`Falta Python 3.12 o 3.13 (${hallados}). Instálalo desde https://www.python.org/downloads/ y vuelve a correr este instalador.`);
	process.exit(1);
}

console.log(`Creando el entorno de Python en ${VENV}…`);
ejecutar(python, ["-m", "venv", VENV], { stdio: "inherit" });
const pythonDelEntorno = process.platform === "win32" ? join(VENV, "Scripts", "python.exe") : join(VENV, "bin", "python");
console.log("Instalando SkillSpector y sus paquetes, con versiones y huellas fijas…");
ejecutar(pythonDelEntorno, ["-m", "pip", "install", "--no-input", "--disable-pip-version-check", "--require-hashes", "--only-binary=:all:", "-r", join(CARPETA, "requisitos.txt")], { stdio: "inherit" });
console.log(`Listo: ${ejecutar(ejecutable, ["--version"]).trim()}. Revisa una skill con: node config/skills/revisar-skill.mjs <carpeta>`);
