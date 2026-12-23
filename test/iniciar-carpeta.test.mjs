import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";

const INICIO = readFileSync(join(import.meta.dirname, "..", "config", "windows-terminal", "iniciar.ps1"), "utf8");
const funcion = (nombre) => {
	const m = new RegExp(`function ${nombre} \\{[\\s\\S]*?\\r?\\n\\}`).exec(INICIO);
	assert.ok(m, `iniciar.ps1 tiene la función ${nombre}`);
	return m[0];
};

function carpetaInicial(casa) {
	const guion = ["$carpetaEntorno = Join-Path $env:USERPROFILE '.organizacion-agentica'", "$archivoRecientes = Join-Path $carpetaEntorno 'carpetas-recientes.json'", funcion("Leer-Recientes"), funcion("Carpeta-Inicial"), "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8", "Carpeta-Inicial"].join("\n");
	return execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(guion, "utf16le").toString("base64")], { env: { ...process.env, USERPROFILE: casa, PSModuleAnalysisCachePath: join(casa, "powershell-cache") }, encoding: "utf8" }).trim();
}

test("«Buscar otra carpeta…» abre en la carpeta de proyectos; sin ella, en la última reciente; sin nada, en la carpeta personal", { skip: process.platform !== "win32" }, () => {
	const casa = mkdtempSync(join(tmpdir(), "nzc-inicial-"));
	try {
		const entorno = join(casa, ".organizacion-agentica");
		mkdirSync(entorno);
		assert.equal(carpetaInicial(casa), casa, "sin nada, la carpeta personal");
		const reciente = join(casa, "Escritorio", "Evento");
		mkdirSync(reciente, { recursive: true });
		writeFileSync(join(entorno, "carpetas-recientes.json"), JSON.stringify([reciente]));
		assert.equal(carpetaInicial(casa), reciente, "sin carpeta de proyectos, la última reciente");
		const proyectos = join(casa, "Mis Proyectos ñ");
		writeFileSync(join(entorno, "espacios.json"), JSON.stringify({ proyectos: [join(casa, "no existe"), proyectos] }));
		assert.equal(carpetaInicial(casa), reciente, "una carpeta de proyectos que no existe no cuenta");
		mkdirSync(proyectos);
		assert.equal(carpetaInicial(casa), proyectos, "con carpeta de proyectos, esa, aunque haya recientes");
	} finally {
		borrar(casa, { carpeta: true });
	}
});
