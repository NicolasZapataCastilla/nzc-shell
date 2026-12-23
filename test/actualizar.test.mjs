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
		writeFileSync(join(repo, "instalar.ps1"), `\uFEFF[IO.File]::WriteAllText($env:NZC_PRUEBA_SALIDA, "${etiqueta}|$PSScriptRoot")\r\nif ($env:NZC_PRUEBA_ACTIVAR) { [IO.File]::WriteAllText($env:NZC_PRUEBA_ACTIVAR, "${etiqueta.slice(1)}") }\r\nexit 0\r\n`);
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

const responde = (...respuestas) => async () => respuestas.shift() ?? "";

test("actualizar trae la última versión publicada, corre su instalador y no deja el clon; con la última ya puesta no hace nada", { skip: process.platform !== "win32" }, async (t) => {
	const c = carpeta(t);
	const repo = repositorio(c, ["v0.9.0", "v0.10.0"]);
	const nzc = join(c, "nzc shell");
	const salida = join(c, "salida.txt");
	const env = { ...process.env, NZC_PRUEBA_SALIDA: salida, NZC_PRUEBA_ACTIVAR: join(nzc, "actual.txt") };
	const r = await actualizar({ carpeta: nzc, actual: "0.9.0", repo, env, mostrar: () => {}, preguntar: responde("1") });
	assert.equal(r.codigo, 0, r.mensaje);
	assert.match(r.mensaje, /nzc-shell 0\.10\.0 instalada/);
	const [etiqueta, desde] = readFileSync(salida, "utf8").split("|");
	assert.equal(etiqueta, "v0.10.0", "la versión publicada, no main");
	assert.ok(desde.toLowerCase().startsWith(join(nzc, "cache").toLowerCase()), desde);
	assert.deepEqual(readdirSync(join(nzc, "cache")), [], "sin el clon");
	const igual = await actualizar({ carpeta: nzc, actual: "0.10.0", repo, env, mostrar: () => {}, preguntar: responde() });
	assert.equal(igual.codigo, 0);
	assert.match(igual.mensaje, /ya tienes la última versión publicada \(0\.10\.0\)/);
});

test("sin conexión al repositorio, lo dice y no cambia nada", async (t) => {
	const c = carpeta(t);
	const nzc = join(c, "nzc");
	const r = await actualizar({ carpeta: nzc, actual: "0.9.0", repo: pathToFileURL(join(c, "no-existe")).href, mostrar: () => {}, preguntar: responde() });
	assert.equal(r.codigo, 1);
	assert.match(r.mensaje, /no pude leer las versiones publicadas/);
	assert.equal(existsSync(nzc), false);
});

test("si el instalador termina sin activar la versión nueva (la persona dijo que no), no dice que quedó instalada", { skip: process.platform !== "win32" }, async (t) => {
	const c = carpeta(t);
	const repo = repositorio(c, ["v0.10.0"]);
	const nzc = join(c, "nzc shell");
	const env = { ...process.env, NZC_PRUEBA_SALIDA: join(c, "salida.txt"), NZC_PRUEBA_ACTIVAR: "" };
	const r = await actualizar({ carpeta: nzc, actual: "0.9.0", repo, env, mostrar: () => {}, preguntar: responde("1") });
	assert.equal(r.codigo, 1);
	assert.match(r.mensaje, /no se instaló la 0\.10\.0; sigue la 0\.9\.0/);
});

test("antes de instalar pregunta actualizar o instalar limpio; con n no cambia nada", async (t) => {
	const c = carpeta(t);
	const repo = repositorio(c, ["v0.10.0"]);
	const nzc = join(c, "nzc shell");
	const dicho = [];
	const r = await actualizar({ carpeta: nzc, actual: "0.9.0", repo, mostrar: (l) => dicho.push(l), preguntar: responde("n") });
	assert.equal(r.codigo, 0);
	assert.equal(r.mensaje, "no se cambió nada");
	assert.ok(dicho.some((l) => l.includes("1. Actualizar")) && dicho.some((l) => l.includes("2. Instalar limpio")));
	assert.equal(existsSync(join(nzc, "cache")), false, "ni siquiera trae la versión");
});

test("instalar limpio se niega si nzc-shell sigue abierto, y no borra nada", async (t) => {
	const c = carpeta(t);
	const repo = repositorio(c, ["v0.10.0"]);
	const casa = join(c, "casa");
	mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
	const r = await actualizar({ carpeta: join(c, "nzc"), actual: "0.9.0", repo, casa, mostrar: () => {}, preguntar: responde("2", "s"), procesos: () => [{ pid: 1, nombre: "memoriam.exe" }] });
	assert.equal(r.codigo, 1);
	assert.match(r.mensaje, /cierra nzc-shell en todas sus ventanas.*memoriam\.exe/);
	assert.equal(existsSync(join(casa, ".organizacion-agentica")), true);
});

test("instalar limpio borra tus datos antes de instalar y quita la versión anterior", { skip: process.platform !== "win32" }, async (t) => {
	const c = carpeta(t);
	const repo = repositorio(c, ["v0.10.0"]);
	const nzc = join(c, "nzc shell");
	const casa = join(c, "casa");
	const datos = join(casa, ".organizacion-agentica");
	mkdirSync(join(datos, "agent"), { recursive: true });
	writeFileSync(join(datos, "agent", "auth.json"), "{}");
	mkdirSync(join(nzc, "versiones", "0.9.0"), { recursive: true });
	writeFileSync(join(nzc, "actual.txt"), "0.9.0\n");
	const env = { ...process.env, NZC_PRUEBA_SALIDA: join(c, "salida.txt"), NZC_PRUEBA_ACTIVAR: join(nzc, "actual.txt") };
	writeFileSync(join(nzc, "anterior.txt"), "0.9.0\n");
	const programados = [];
	const r = await actualizar({ carpeta: nzc, actual: "0.9.0", repo, env, casa, mostrar: () => {}, preguntar: responde("2", "s"), procesos: () => [], programar: (x) => programados.push(x) });
	assert.equal(r.codigo, 0, r.mensaje);
	assert.match(r.mensaje, /instalada desde cero/);
	assert.equal(existsSync(datos), false, "sin tus datos de antes");
	assert.equal(existsSync(join(nzc, "anterior.txt")), false, "sin versión a la que volver");
	assert.equal(existsSync(join(nzc, "versiones", "0.9.0")), false, "la versión anterior se borró");
	assert.deepEqual(programados, []);
});
