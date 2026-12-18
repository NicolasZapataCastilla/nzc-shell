import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { confiarEnRepo, raizRepo, repoAjeno } from "../lib/puntos.ts";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

function preparar(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-ajeno-"));
	const repo = join(c, "Práctica con partes");
	mkdirSync(join(repo, "Semana 1"), { recursive: true });
	execFileSync("git", ["init", "-q", "-b", "main", repo]);
	writeFileSync(join(repo, "notas.md"), "hola\n");
	execFileSync("git", ["-C", repo, "add", "."]);
	execFileSync("git", ["-C", repo, "-c", "user.name=Prueba", "-c", "user.email=prueba@local", "commit", "-q", "-m", "inicio"]);
	const global = join(c, "gitconfig-global");
	writeFileSync(global, "");
	const antes = { dueno: process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER, global: process.env.GIT_CONFIG_GLOBAL };
	process.env.GIT_CONFIG_GLOBAL = global;
	t.after(() => {
		for (const [clave, valor] of [["GIT_TEST_ASSUME_DIFFERENT_OWNER", antes.dueno], ["GIT_CONFIG_GLOBAL", antes.global]]) {
			if (valor === undefined) delete process.env[clave];
			else process.env[clave] = valor;
		}
		borrarCarpeta(c, { reintentos: 5 });
	});
	return { c, repo, global, carpetaBarras: repo.replace(/\\/g, "/") };
}

test("en una carpeta propia, con Git o sin él, no hay nada ajeno", async (t) => {
	const p = preparar(t);
	assert.equal(await repoAjeno(p.repo), undefined);
	assert.equal(await repoAjeno(p.c), undefined, "una carpeta sin Git no es ajena");
	assert.ok(await raizRepo(p.repo));
});

test("si Git la rechaza por ser de otro usuario, dice qué carpeta, también desde una subcarpeta", async (t) => {
	const p = preparar(t);
	process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER = "1";
	assert.equal(await raizRepo(p.repo), undefined, "Git no la abre");
	assert.equal((await repoAjeno(p.repo))?.toLowerCase(), p.carpetaBarras.toLowerCase());
	assert.equal((await repoAjeno(join(p.repo, "Semana 1")))?.toLowerCase(), p.carpetaBarras.toLowerCase());
});

test("con el sí de la persona, queda como carpeta de confianza solo esa, y Git la vuelve a abrir con su historia", async (t) => {
	const p = preparar(t);
	process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER = "1";
	const ajeno = await repoAjeno(p.repo);
	assert.ok(ajeno);
	await confiarEnRepo(ajeno);
	assert.ok(await raizRepo(p.repo), "Git la abre");
	assert.equal(await repoAjeno(p.repo), undefined);
	assert.equal(execFileSync("git", ["-C", p.repo, "log", "--format=%s"], { encoding: "utf8" }).trim(), "inicio", "sigue su historia");
	const anotadas = execFileSync("git", ["config", "--global", "--get-all", "safe.directory"], { encoding: "utf8" }).trim().split(/\r?\n/);
	assert.deepEqual(anotadas, [ajeno], "solo esa carpeta, sin comodín");
	assert.ok(!readFileSync(p.global, "utf8").includes("*"));
	await confiarEnRepo(ajeno);
	assert.equal(execFileSync("git", ["config", "--global", "--get-all", "safe.directory"], { encoding: "utf8" }).trim().split(/\r?\n/).length, 1, "no se repite");
});
