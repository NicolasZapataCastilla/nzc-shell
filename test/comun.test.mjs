import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { asegurarComun, PARTE_COMUN } from "../lib/comun.ts";

const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();
const nuevoProyecto = () => mkdtempSync(join(tmpdir(), "comun-"));
const fecha = new Date(2026, 10, 19, 13, 0);

test("crea 0_Memoria con la wiki, su Git, el proyecto de memoria y un primer guardado", async () => {
  const c = nuevoProyecto();
  try {
    assert.equal(await asegurarComun(c, "26_11_N09 Prueba", fecha), "creada");
    const parte = join(c, PARTE_COMUN);
    for (const f of ["index.md", "log.md", "gaps.md"]) assert.ok(existsSync(join(parte, "wiki", f)), f);
    const index = readFileSync(join(parte, "wiki", "index.md"), "utf8");
    assert.match(index, /^# Mapa de la wiki de 26_11_N09 Prueba\n/);
    assert.match(index, /\| Página \| Qué contiene \| Actualizada \|/);
    assert.doesNotMatch(index, /\{\{/);
    const log = readFileSync(join(parte, "wiki", "log.md"), "utf8");
    assert.match(log, /\* 19\/11\/2026 a las 13:00 hrs: wiki creada/, "fecha y hora en el registro");
    assert.match(log, /timestamp: 2026-11-19T13:00:00/);
    assert.match(readFileSync(join(parte, "wiki", "gaps.md"), "utf8"), /timestamp: 2026-11-19T13:00:00/);
    assert.equal(JSON.parse(readFileSync(join(parte, ".engram", "config.json"), "utf8")).project_name, "26_11_N09 Prueba");
    assert.equal(git(parte, "branch", "--show-current"), "main");
    assert.equal(git(parte, "log", "--format=%s"), "Inicio del proyecto");
    assert.equal(git(parte, "status", "--short"), "", "todo quedó guardado");
    const guardados = git(parte, "ls-files").split("\n");
    for (const f of [".gitignore", ".engram/config.json", "wiki/index.md", "wiki/log.md", "wiki/gaps.md"]) assert.ok(guardados.includes(f), f);
    assert.equal(PARTE_COMUN, "0_Memoria");
    assert.match(readFileSync(join(parte, ".gitignore"), "utf8"), /^\.memoria\/$/m, "la base de la memoria no entra en Git");
  } finally { borrar(c, { carpeta: true }); }
});

test("si la memoria ya creó su base en 0_Memoria, igual se arma la wiki y el Git, sin guardar la base", async () => {
  const c = nuevoProyecto();
  try {
    const base = join(c, PARTE_COMUN, ".memoria");
    mkdirSync(base, { recursive: true });
    writeFileSync(join(base, "engram.db"), "base");
    assert.equal(await asegurarComun(c, "X", fecha), "creada");
    assert.ok(existsSync(join(c, PARTE_COMUN, "wiki", "index.md")));
    assert.equal(git(join(c, PARTE_COMUN), "status", "--short"), "", "la base queda fuera de Git");
    assert.ok(!git(join(c, PARTE_COMUN), "ls-files").includes(".memoria"));
  } finally { borrar(c, { carpeta: true }); }
});

test("anidada: dentro de una carpeta que ya tiene Git, 0_Memoria igual recibe su propio Git", async () => {
  const c = nuevoProyecto();
  try {
    git(c, "init", "-q", "-b", "main");
    assert.equal(await asegurarComun(c, "Mi trabajo", fecha, { anidada: true }), "creada");
    const parte = join(c, PARTE_COMUN);
    assert.ok(existsSync(join(parte, ".git")), "su propio repositorio");
    assert.equal(git(parte, "rev-parse", "--show-toplevel").replace(/\//g, "\\").toLowerCase(), parte.toLowerCase());
    assert.equal(git(parte, "log", "--format=%s"), "Inicio del proyecto");
  } finally { borrar(c, { carpeta: true }); }
});

test("una segunda vez no repite nada", async () => {
  const c = nuevoProyecto();
  try {
    await asegurarComun(c, "X", fecha);
    assert.equal(await asegurarComun(c, "X", fecha), "ya-existe");
    assert.equal(git(join(c, PARTE_COMUN), "rev-list", "--count", "HEAD"), "1");
  } finally { borrar(c, { carpeta: true }); }
});

test("dos llamadas a la vez crean una sola 0_Memoria con un solo guardado", async () => {
  const c = nuevoProyecto();
  try {
    const r = await Promise.all([asegurarComun(c, "X", fecha), asegurarComun(c, "X", fecha)]);
    assert.deepEqual(r.sort(), ["creada", "ya-existe"]);
    assert.equal(git(join(c, PARTE_COMUN), "rev-list", "--count", "HEAD"), "1");
  } finally { borrar(c, { carpeta: true }); }
});

test("si la carpeta del proyecto no existe, devuelve error sin crear nada", async () => {
  const c = join(nuevoProyecto(), "no-existe");
  try {
    assert.equal(await asegurarComun(c, "X", fecha), "error");
    assert.ok(!existsSync(c));
  } finally { borrar(join(c, ".."), { carpeta: true }); }
});
