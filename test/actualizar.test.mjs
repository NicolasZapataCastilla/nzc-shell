import "./sin-instalacion-aislada.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { actualizar, compararVersiones, repositorioDeNzc, ultimaVersionPublicada } from "../config/instalacion/actualizar.mjs";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

function carpeta(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-actualizar-"));
	t.after(() => borrarCarpeta(c, { reintentos: 5 }));
	return c;
}

function repositorio(c, etiquetas) {
	const repo = join(c, "repo José");
	mkdirSync(repo);
	const git = (...args) => execFileSync("git", ["-C", repo, "-c", "user.name=Prueba", "-c", "user.email=prueba@ejemplo.com", ...args], { encoding: "utf8" });
	git("init", "-q", "-b", "main");
	for (const etiqueta of etiquetas) {
		writeFileSync(join(repo, "instalar.ps1"), `\uFEFF[IO.File]::WriteAllText($env:NZC_PRUEBA_SALIDA, "${etiqueta}|$PSScriptRoot")\r\nexit 0\r\n`);
		git("add", ".");
		git("commit", "-q", "-m", etiqueta);
		git("tag", etiqueta);
	}
	writeFileSync(join(repo, "instalar.ps1"), "exit 5\r\n");
	git("commit", "-q", "-am", "main va más adelante que la última versión");
	return pathToFileURL(repo).href;
}

test("las versiones se comparan por número, no por letras", () => {
	assert.ok(compararVersiones("0.10.0", "0.9.0") > 0);
	assert.ok(compararVersiones("1.0.0", "1.0.0") === 0);
	assert.ok(compararVersiones("1.2.3", "1.10.0") < 0);
});

test("el repositorio sale del package.json; NZC_REPOSITORIO lo cambia", () => {
	assert.match(repositorioDeNzc({}), /^https:\/\/github\.com\/.+\/nzc-shell\.git$/);
	assert.equal(repositorioDeNzc({ NZC_REPOSITORIO: "file:///C:/otro" }), "file:///C:/otro");
});

test("la última versión publicada es la etiqueta vX.Y.Z más alta; otras etiquetas no cuentan", (t) => {
	const c = carpeta(t);
	const repo = repositorio(c, ["v0.9.0", "v0.10.0", "prueba", "v0.2.0"]);
	assert.equal(ultimaVersionPublicada(repo), "0.10.0");
	assert.equal(ultimaVersionPublicada(pathToFileURL(join(c, "no-existe")).href), undefined);
});

test("actualizar trae la última versión publicada, corre su instalador y no deja el clon; con la última ya puesta no hace nada", { skip: process.platform !== "win32" }, (t) => {
	const c = carpeta(t);
	const repo = repositorio(c, ["v0.9.0", "v0.10.0"]);
	const nzc = join(c, "nzc shell");
	const salida = join(c, "salida.txt");
	const env = { ...process.env, NZC_PRUEBA_SALIDA: salida };
	const r = actualizar({ carpeta: nzc, actual: "0.9.0", repo, env, mostrar: () => {} });
	assert.equal(r.codigo, 0, r.mensaje);
	const [etiqueta, desde] = readFileSync(salida, "utf8").split("|");
	assert.equal(etiqueta, "v0.10.0", "la versión publicada, no main");
	assert.ok(desde.toLowerCase().startsWith(join(nzc, "cache").toLowerCase()), desde);
	assert.deepEqual(readdirSync(join(nzc, "cache")), [], "sin el clon");
	const igual = actualizar({ carpeta: nzc, actual: "0.10.0", repo, env, mostrar: () => {} });
	assert.equal(igual.codigo, 0);
	assert.match(igual.mensaje, /ya tienes la última versión publicada \(0\.10\.0\)/);
});

test("sin conexión al repositorio, lo dice y no cambia nada", (t) => {
	const c = carpeta(t);
	const nzc = join(c, "nzc");
	const r = actualizar({ carpeta: nzc, actual: "0.9.0", repo: pathToFileURL(join(c, "no-existe")).href, mostrar: () => {} });
	assert.equal(r.codigo, 1);
	assert.match(r.mensaje, /no pude leer las versiones publicadas/);
	assert.equal(existsSync(nzc), false);
});
