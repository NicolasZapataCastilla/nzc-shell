import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { dejarFuera, hayQueAvisar, MINIMO_POR_CARPETA, noPreguntar, recordarNoPreguntar, sinSeguimiento, UMBRAL_SIN_SEGUIMIENTO } from "../lib/sin-seguimiento.ts";
import { iniciarGit } from "../lib/puntos.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "-c", "core.hooksPath=", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function archivos(carpeta, cuantos, extension = "js") {
	mkdirSync(carpeta, { recursive: true });
	for (let i = 0; i < cuantos; i++) writeFileSync(join(carpeta, `f${i}.${extension}`), `${i}\n`);
}

function repositorio() {
	const d = mkdtempSync(join(tmpdir(), "nzc-sin-seguimiento-"));
	git(d, "init", "-q", "-b", "main");
	writeFileSync(join(d, ".gitignore"), "dist/\n");
	mkdirSync(join(d, "app"));
	writeFileSync(join(d, "app", "index.js"), "1\n");
	git(d, "add", "-A");
	git(d, "commit", "-q", "-m", "inicio");
	archivos(join(d, "bajado", "a"), 100);
	archivos(join(d, "bajado", "b"), 50);
	archivos(join(d, "app", "node_modules", "paquete"), 120);
	archivos(join(d, "notas"), 5, "md");
	writeFileSync(join(d, "suelto.txt"), "x\n");
	archivos(join(d, "dist"), 3);
	return d;
}

test("cuenta los archivos sin seguimiento y las carpetas grandes que los juntan, sin lo ignorado", async () => {
	const d = repositorio();
	try {
		const r = await sinSeguimiento(d);
		assert.equal(r.total, 150 + 120 + 5 + 1, "todos los nuevos que Git no sigue, sin los de dist/");
		assert.deepEqual(r.carpetas, [
			{ relativa: "bajado/", archivos: 150 },
			{ relativa: "app/node_modules/", archivos: 120 },
		], `solo las de ${MINIMO_POR_CARPETA} archivos o más, la más grande primero`);
	} finally {
		borrar(d, { carpeta: true });
	}
});

test("sin carpetas nuevas no lista archivos uno por uno", async () => {
	const d = mkdtempSync(join(tmpdir(), "nzc-sin-seguimiento-"));
	try {
		git(d, "init", "-q", "-b", "main");
		writeFileSync(join(d, "a.md"), "1\n");
		assert.deepEqual(await sinSeguimiento(d), { total: 1, carpetas: [] });
	} finally {
		borrar(d, { carpeta: true });
	}
});

test("avisa desde el umbral y solo si hay una carpeta grande que dejar fuera", () => {
	const carpetas = [{ relativa: "bajado/", archivos: 900 }];
	assert.equal(hayQueAvisar({ total: UMBRAL_SIN_SEGUIMIENTO - 1, carpetas }), false);
	assert.equal(hayQueAvisar({ total: UMBRAL_SIN_SEGUIMIENTO, carpetas }), true);
	assert.equal(hayQueAvisar({ total: 5000, carpetas: [] }), false, "miles de archivos sueltos: no hay carpeta que ofrecer");
});

test("dejar fuera anota las carpetas en .gitignore desde la raíz, conserva lo que había y después ya no cuentan", async () => {
	const d = repositorio();
	try {
		assert.equal(dejarFuera(d, ["bajado/", "app/node_modules/"], new Date(2026, 11, 14)), true);
		const ignorar = readFileSync(join(d, ".gitignore"), "utf8");
		assert.match(ignorar, /^dist\/$/m, "lo que había sigue");
		assert.match(ignorar, /^# .*14\/12\/2026.*$/m, "con un comentario y la fecha");
		assert.match(ignorar, /^\/bajado\/$/m);
		assert.match(ignorar, /^\/app\/node_modules\/$/m);
		assert.deepEqual(await sinSeguimiento(d), { total: 6, carpetas: [] }, "quedan notas/ y el suelto");
		assert.equal(dejarFuera(d, ["bajado/"]), false, "lo ya anotado no se repite");
	} finally {
		borrar(d, { carpeta: true });
	}
});

test("el «no vuelvas a preguntar» queda en el repositorio, no en otros", async () => {
	const a = mkdtempSync(join(tmpdir(), "nzc-sin-seguimiento-"));
	const b = mkdtempSync(join(tmpdir(), "nzc-sin-seguimiento-"));
	try {
		git(a, "init", "-q", "-b", "main");
		git(b, "init", "-q", "-b", "main");
		assert.equal(await noPreguntar(a), false);
		await recordarNoPreguntar(a);
		assert.equal(await noPreguntar(a), true);
		assert.equal(await noPreguntar(b), false);
	} finally {
		borrar(a, { carpeta: true });
		borrar(b, { carpeta: true });
	}
});

test("un proyecto nuevo deja fuera las claves y las carpetas conocidas de dependencias y archivos generados", async () => {
	const madre = mkdtempSync(join(tmpdir(), "nzc-sin-seguimiento-"));
	const d = join(madre, "proyecto");
	mkdirSync(d);
	try {
		const p = await iniciarGit(d);
		assert.equal(p.estado, "iniciado");
		const lineas = readFileSync(join(d, ".gitignore"), "utf8").split("\n");
		for (const l of [".env", ".env.*", "node_modules/", "dist/", "build/", ".cache/"]) assert.ok(lineas.includes(l), `lo de antes: ${l}`);
		for (const l of [".venv/", "venv/", "__pycache__/", ".next/", ".nuxt/", "coverage/"]) assert.ok(lineas.includes(l), `lo nuevo: ${l}`);
	} finally {
		borrar(madre, { carpeta: true });
	}
});
