import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { borrar } from "../lib/borrar.ts";

const PROYECTOS = pathToFileURL(fileURLToPath(new URL("../lib/proyectos.ts", import.meta.url))).href;
const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8", windowsHide: true }).trim();

function armar(raiz) {
	const espacio = join(raiz, "Proyectos");
	const id = "26_12_N01 Prueba";
	const c = join(espacio, id);
	mkdirSync(c, { recursive: true });
	writeFileSync(join(c, "proyecto.json"), JSON.stringify({ nombre: id, codigo: "26_12_N01", creado: 1 }));
	for (let i = 0; i < 3; i++) {
		const parte = join(c, `Parte ${i}`);
		mkdirSync(parte);
		git(parte, "init", "-q", "-b", "main");
		writeFileSync(join(parte, "inicio.txt"), "x");
		git(parte, "add", "-A");
		git(parte, "commit", "-q", "-m", "inicio");
	}
	for (let i = 0; i < 6; i++) {
		const d = join(c, ".propositos", `proposito-${i}`);
		mkdirSync(d, { recursive: true });
		writeFileSync(join(d, "proposito.json"), JSON.stringify({ nombre: `Propósito ${i}`, estado: "en_proceso", creado: i, actualizado: i, parte: `Parte ${i % 3}`, historial: [{ estado: "en_proceso", hora: i, desde: `Parte ${i % 3}` }] }));
	}
	return { espacio, c };
}

const GUION = `
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join, resolve } from "node:path";
const P = await import(process.env.PROYECTOS);
const c = P.proyectoDeCarpeta(join(process.env.CARPETA, "Parte 0"));
P.listarPropositos(c);
await new Promise((r) => setTimeout(r, 500));
const lecturas = {};
const listados = {};
const { readFileSync, readdirSync } = fs;
fs.readFileSync = (ruta, ...resto) => { const k = resolve(String(ruta)); lecturas[k] = (lecturas[k] ?? 0) + 1; return readFileSync(ruta, ...resto); };
fs.readdirSync = (ruta, ...resto) => { const k = resolve(String(ruta)); listados[k] = (listados[k] ?? 0) + 1; return readdirSync(ruta, ...resto); };
syncBuiltinESMExports();
const lista = P.listarPropositos(c);
fs.readFileSync = readFileSync;
fs.readdirSync = readdirSync;
syncBuiltinESMExports();
const propios = Object.entries(lecturas).filter(([k]) => k.includes(".propositos") && k.endsWith("proposito.json"));
console.log(JSON.stringify({ total: lista.length, propios, partes: listados[resolve(process.env.CARPETA)] ?? 0 }));
`;

test("listarPropositos busca las partes una vez y lee cada proposito.json una vez", () => {
	const raiz = mkdtempSync(join(tmpdir(), "listar-propositos-"));
	try {
		const { espacio, c } = armar(raiz);
		const casa = join(raiz, "casa");
		mkdirSync(casa);
		const env = { ...process.env, USERPROFILE: casa, HOME: casa, OA_PROYECTOS: espacio, PROYECTOS, CARPETA: c, GIT_AUTHOR_NAME: "P", GIT_AUTHOR_EMAIL: "p@l", GIT_COMMITTER_NAME: "P", GIT_COMMITTER_EMAIL: "p@l" };
		const salida = execFileSync(process.execPath, ["--input-type=module", "-e", GUION], { env, encoding: "utf8", windowsHide: true, timeout: 60_000 });
		const r = JSON.parse(salida.trim().split(/\r?\n/).pop());
		assert.equal(r.total, 6);
		assert.equal(r.partes, 1, "la carpeta del proyecto se lista una sola vez para buscar sus partes");
		assert.equal(r.propios.length, 6, "se leen los 6 proposito.json");
		assert.deepEqual(r.propios.filter(([, n]) => n > 1), [], "ninguno se lee más de una vez");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

const GUION_ESPEJOS = `
import { readFileSync } from "node:fs";
import { join } from "node:path";
const P = await import(process.env.PROYECTOS);
const c = P.proyectoDeCarpeta(join(process.env.CARPETA, "Parte 0"));
const lista = P.listarPropositos(c);
const local = (id) => JSON.parse(readFileSync(join(process.env.CARPETA, ".propositos", id, "proposito.json"), "utf8"));
console.log(JSON.stringify({ nombres: lista.map((p) => p.nombre), nuevo: lista.find((p) => p.id === "llego-por-git")?.parte, uno: local("proposito-1"), dos: local("proposito-2") }));
`;

test("listarPropositos trae los espejos de Git: crea los nuevos, pone al día los viejos y conserva la unión local", () => {
	const raiz = mkdtempSync(join(tmpdir(), "listar-propositos-"));
	try {
		const { espacio, c } = armar(raiz);
		const espejo = (parte, id, datos) => {
			const d = join(c, parte, ".memoriam", "propositos", id);
			mkdirSync(d, { recursive: true });
			writeFileSync(join(d, "proposito.json"), JSON.stringify(datos));
		};
		espejo("Parte 2", "llego-por-git", { nombre: "Llegó por Git", estado: "en_proceso", creado: 100, actualizado: 100, parte: "Parte 2", historial: [] });
		writeFileSync(join(c, ".propositos", "proposito-1", "proposito.json"), JSON.stringify({ nombre: "Propósito 1", estado: "en_proceso", creado: 1, actualizado: 1, parte: "Parte 1", historial: [], union: { rama: "r", resumen: "s", hora: 1, pid: 1 } }));
		espejo("Parte 1", "proposito-1", { nombre: "Propósito 1", estado: "culminado", creado: 1, actualizado: 50, parte: "Parte 1", historial: [] });
		espejo("Parte 2", "proposito-2", { nombre: "Nombre viejo", estado: "sin_iniciar", creado: 2, actualizado: 0, parte: "Parte 2", historial: [] });
		const casa = join(raiz, "casa");
		mkdirSync(casa);
		const env = { ...process.env, USERPROFILE: casa, HOME: casa, OA_PROYECTOS: espacio, PROYECTOS, CARPETA: c, GIT_AUTHOR_NAME: "P", GIT_AUTHOR_EMAIL: "p@l", GIT_COMMITTER_NAME: "P", GIT_COMMITTER_EMAIL: "p@l" };
		const salida = execFileSync(process.execPath, ["--input-type=module", "-e", GUION_ESPEJOS], { env, encoding: "utf8", windowsHide: true, timeout: 60_000 });
		const r = JSON.parse(salida.trim().split(/\r?\n/).pop());
		assert.deepEqual(r.nombres, ["Propósito 0", "Propósito 1", "Propósito 2", "Propósito 3", "Propósito 4", "Propósito 5", "Llegó por Git"]);
		assert.equal(r.nuevo, join(c, "Parte 2"), "el que llegó por Git se lee con su parte completa");
		assert.equal(r.uno.estado, "culminado", "el espejo más reciente pone al día la copia local");
		assert.equal(r.uno.actualizado, 50);
		assert.deepEqual(r.uno.union, { rama: "r", resumen: "s", hora: 1, pid: 1 }, "el pedido de unión local se conserva");
		assert.equal(r.dos.nombre, "Propósito 2", "un espejo más viejo no pisa la copia local");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});
