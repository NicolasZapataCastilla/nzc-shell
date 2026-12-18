import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { asegurarComun, PARTE_COMUN } from "../lib/comun.ts";
import { asegurarInstrucciones, crearInstrucciones, PLANTILLA_PARTE, tieneInstrucciones } from "../lib/instrucciones.ts";
import { leerPresupuesto } from "../lib/arranque.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8" }).trim();
const carpeta = () => mkdtempSync(join(tmpdir(), "instrucciones-"));
function parteConGit(base, nombre) {
	const p = join(base, nombre);
	mkdirSync(p, { recursive: true });
	git(p, "init", "-q", "-b", "main");
	writeFileSync(join(p, "nota.md"), "x\n");
	git(p, "add", "-A");
	git(p, "commit", "-q", "--no-verify", "-m", "inicio");
	return p;
}

test("crea solo AGENTS.md, con el nombre de la parte y del lugar (sin CLAUDE.md: ningún proveedor fijo)", () => {
	const c = carpeta();
	try {
		assert.equal(crearInstrucciones(c, PLANTILLA_PARTE, { parte: "1 Principal", lugar: "26_11_N09 Prueba" }), true);
		const agents = readFileSync(join(c, "AGENTS.md"), "utf8");
		assert.match(agents, /^# 1 Principal · 26_11_N09 Prueba\n/);
		assert.doesNotMatch(agents, /\{\{|\r/);
		assert.ok(agents.length < leerPresupuesto().topeArchivoDeContexto);
		assert.ok(!existsSync(join(c, "CLAUDE.md")), "sin CLAUDE.md: Claude Code lee AGENTS.md directo");
	} finally { borrar(c, { carpeta: true }); }
});

test("si la carpeta ya tiene cualquier archivo de instrucciones, no crea ni pisa nada", () => {
	const c = carpeta();
	try {
		writeFileSync(join(c, "CLAUDE.md"), "Reglas de la persona\n");
		assert.equal(tieneInstrucciones(c), true);
		assert.equal(crearInstrucciones(c, PLANTILLA_PARTE, { parte: "1 Principal", lugar: "X" }), false);
		assert.ok(!existsSync(join(c, "AGENTS.md")), "un AGENTS.md nuevo taparía en Pi el CLAUDE.md de la persona");
		assert.equal(readFileSync(join(c, "CLAUDE.md"), "utf8"), "Reglas de la persona\n");
	} finally { borrar(c, { carpeta: true }); }
});

test("en un proyecto que ya existía: cada parte con Git recibe la suya, 0_Memoria la suya, y lo demás nada", () => {
	const c = carpeta();
	try {
		const comun = parteConGit(c, PARTE_COMUN);
		const principal = parteConGit(c, "1 Principal");
		mkdirSync(join(c, ".memoria"));
		mkdirSync(join(c, "Sin Git"));
		const creadas = asegurarInstrucciones(c, "26_11_N09 Prueba").map((p) => p.split(/[\\/]/).pop()).sort();
		assert.deepEqual(creadas, [PARTE_COMUN, "1 Principal"]);
		assert.match(readFileSync(join(comun, "AGENTS.md"), "utf8"), /^# Memoria · 26_11_N09 Prueba\n[\s\S]*wiki\/index\.md/);
		assert.match(readFileSync(join(principal, "AGENTS.md"), "utf8"), /^# 1 Principal · 26_11_N09 Prueba\n/);
		assert.ok(!existsSync(join(c, "AGENTS.md")), "la carpeta del proyecto queda sin archivo");
		assert.ok(!existsSync(join(c, "Sin Git", "AGENTS.md")));
		assert.match(git(principal, "status", "--short"), /\?\? AGENTS\.md/, "queda como cambio por guardar");
		assert.deepEqual(asegurarInstrucciones(c, "26_11_N09 Prueba"), [], "una segunda vez no hace nada");
	} finally { borrar(c, { carpeta: true }); }
});

test("si la persona los borró y guardó ese cambio, no vuelven", () => {
	const c = carpeta();
	try {
		const p = parteConGit(c, "1 Principal");
		asegurarInstrucciones(c, "X");
		git(p, "add", "-A");
		git(p, "commit", "-q", "--no-verify", "-m", "con instrucciones");
		unlinkSync(join(p, "AGENTS.md"));
		git(p, "add", "-A");
		git(p, "commit", "-q", "--no-verify", "-m", "sin instrucciones");
		assert.deepEqual(asegurarInstrucciones(c, "X"), []);
		assert.ok(!existsSync(join(p, "AGENTS.md")));
	} finally { borrar(c, { carpeta: true }); }
});

test("una 0_Memoria nueva trae sus archivos de instrucciones dentro del primer guardado", async () => {
	const c = carpeta();
	try {
		assert.equal(await asegurarComun(c, "26_11_N09 Prueba", new Date(2026, 10, 22, 10, 0)), "creada");
		const parte = join(c, PARTE_COMUN);
		const guardados = git(parte, "ls-files").split("\n");
		assert.ok(guardados.includes("AGENTS.md") && !guardados.includes("CLAUDE.md"));
		assert.ok(!guardados.some((f) => f.includes(".plantilla.")), "la plantilla se copia con su nombre final");
		assert.match(readFileSync(join(parte, "AGENTS.md"), "utf8"), /^# Memoria · 26_11_N09 Prueba\n/);
	} finally { borrar(c, { carpeta: true }); }
});
