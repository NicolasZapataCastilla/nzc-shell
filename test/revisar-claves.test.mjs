import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buscarClaves, rangosDePush } from "../config/git-hooks/revisar-claves.mjs";

const HOOKS = fileURLToPath(new URL("../config/git-hooks", import.meta.url));
const claveFalsa = () => "sk-" + "Ab1".repeat(11);

const git = (cwd, ...a) => execFileSync("git", ["-c", `core.hooksPath=${HOOKS}`, "-c", "user.name=Prueba", "-c", "user.email=prueba@local", ...a], { cwd, encoding: "utf8" });
const gitSinFallar = (cwd, ...a) => spawnSync("git", ["-c", `core.hooksPath=${HOOKS}`, "-c", "user.name=Prueba", "-c", "user.email=prueba@local", ...a], { cwd, encoding: "utf8" });

function repoNuevo() {
	const dir = mkdtempSync(join(tmpdir(), "claves-"));
	execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
	return dir;
}

test("buscarClaves encuentra la clave en las líneas agregadas, con archivo y línea, sin mostrarla", () => {
	const clave = claveFalsa();
	const diferencia = ["diff --git a/x.txt b/x.txt", "+++ b/x.txt", "@@ -0,0 +1,2 @@", "+hola", `+DEEPSEEK=${clave}`].join("\n");
	const h = buscarClaves(diferencia);
	assert.equal(h.length, 1);
	assert.equal(h[0].archivo, "x.txt");
	assert.equal(h[0].linea, 2);
	assert.ok(!h[0].muestra.includes(clave));
});

test("buscarClaves no mira las líneas quitadas ni el texto normal", () => {
	const diferencia = ["+++ b/x.txt", "@@ -1 +1 @@", `-DEEPSEEK=${claveFalsa()}`, "+La clave: revisar antes de cerrar."].join("\n");
	assert.deepEqual(buscarClaves(diferencia), []);
});

test("rangosDePush arma el rango de cada rama y salta las ramas que se borran", () => {
	const ceros = "0".repeat(40);
	const a = "a".repeat(40);
	const b = "b".repeat(40);
	assert.deepEqual(rangosDePush(`refs/heads/main ${a} refs/heads/main ${b}\nrefs/heads/x ${ceros} refs/heads/x ${b}\nrefs/heads/n ${a} refs/heads/n ${ceros}\n`), [
		[`${b}..${a}`],
		[a, "--not", "--remotes"],
	]);
});

test("el pre-commit bloquea un guardado con clave y deja pasar uno sin clave", () => {
	const dir = repoNuevo();
	try {
		writeFileSync(join(dir, "ok.txt"), "texto sin claves\n");
		git(dir, "add", "ok.txt");
		git(dir, "commit", "-q", "-m", "sin claves");
		writeFileSync(join(dir, "config.txt"), `DEEPSEEK_API_KEY=${claveFalsa()}\n`);
		git(dir, "add", "config.txt");
		const r = gitSinFallar(dir, "commit", "-q", "-m", "con clave");
		assert.notEqual(r.status, 0);
		assert.match(r.stderr, /lleva una clave/);
		assert.match(r.stderr, /config\.txt:1/);
		assert.ok(!r.stderr.includes(claveFalsa()), "no muestra la clave");
		assert.equal(git(dir, "log", "--oneline").trim().split("\n").length, 1);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("el pre-push bloquea subir un guardado que ya tiene una clave", () => {
	const dir = repoNuevo();
	const remoto = mkdtempSync(join(tmpdir(), "claves-remoto-"));
	try {
		execFileSync("git", ["init", "-q", "--bare", "-b", "main"], { cwd: remoto });
		git(dir, "remote", "add", "origin", remoto);
		writeFileSync(join(dir, "ok.txt"), "texto\n");
		git(dir, "add", "ok.txt");
		git(dir, "commit", "-q", "-m", "inicio");
		git(dir, "push", "-q", "origin", "main");
		writeFileSync(join(dir, "config.txt"), `token = ${claveFalsa()}\n`);
		execFileSync("git", ["add", "config.txt"], { cwd: dir });
		execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@local", "commit", "-q", "--no-verify", "-m", "con clave"], { cwd: dir });
		const r = gitSinFallar(dir, "push", "origin", "main");
		assert.notEqual(r.status, 0);
		assert.match(r.stderr, /Esta subida lleva una clave/);
		const remotoMain = execFileSync("git", ["rev-parse", "main"], { cwd: remoto, encoding: "utf8" }).trim();
		const localPrimero = execFileSync("git", ["rev-parse", "main~1"], { cwd: dir, encoding: "utf8" }).trim();
		assert.equal(remotoMain, localPrimero, "el remoto se quedó en el guardado sin clave");
	} finally {
		borrar(dir, { carpeta: true });
		borrar(remoto, { carpeta: true });
	}
});

test("el pre-push deja subir guardados sin claves", () => {
	const dir = repoNuevo();
	const remoto = mkdtempSync(join(tmpdir(), "claves-remoto-"));
	try {
		execFileSync("git", ["init", "-q", "--bare", "-b", "main"], { cwd: remoto });
		git(dir, "remote", "add", "origin", remoto);
		writeFileSync(join(dir, "ok.txt"), "texto\n");
		git(dir, "add", "ok.txt");
		git(dir, "commit", "-q", "-m", "inicio");
		const r = gitSinFallar(dir, "push", "origin", "main");
		assert.equal(r.status, 0, r.stderr);
	} finally {
		borrar(dir, { carpeta: true });
		borrar(remoto, { carpeta: true });
	}
});
