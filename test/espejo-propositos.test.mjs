import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { datosDurables, datosLocales, escribirEspejo, leerEspejos, parteDelProposito, rutaEspejo } from "../lib/espejo-propositos.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8" }).trim();
function proyecto() {
  const c = mkdtempSync(join(tmpdir(), "espejo-"));
  const parte = join(c, "1 Principal");
  mkdirSync(parte);
  git(parte, "init", "-q", "-b", "main");
  writeFileSync(join(parte, "inicio.txt"), "x");
  git(parte, "add", "-A"); git(parte, "commit", "-q", "-m", "inicio");
  return { c, parte };
}
const prop = (c, parte) => ({ nombre: "Descuento por volumen", estado: "en_proceso", creado: 1, actualizado: 2, historial: [{ estado: "en_proceso", hora: 2, desde: parte }], union: { rama: "x", resumen: "y", hora: 3, pid: 9 }, carpeta: join(c, ".propositos", "descuento") });

test("datos durables: sin el pedido de unión ni la carpeta local, con rutas relativas al proyecto", () => {
  const { c, parte } = proyecto();
  try {
    const d = datosDurables(prop(c, parte), c);
    assert.equal(d.union, undefined);
    assert.equal(d.carpeta, undefined);
    assert.equal(d.historial[0].desde, "1 Principal");
    assert.deepEqual(Object.keys(d), ["nombre", "estado", "creado", "actualizado", "historial"]);
    assert.equal(datosLocales(d, c).historial[0].desde, join(c, "1 Principal"));
  } finally { borrar(c, { carpeta: true }); }
});

test("parte del propósito: la de su rama, o la del último trabajo; sin iniciar, ninguna", () => {
  const { c, parte } = proyecto();
  try {
    assert.equal(parteDelProposito({ parte }, [parte]), parte);
    assert.equal(parteDelProposito({ historial: [{ desde: join(parte, "worktrees", "algo") }] }, [parte]), parte);
    assert.equal(parteDelProposito({ historial: [] }, [parte]), undefined);
    assert.equal(parteDelProposito({ historial: [{ desde: c }] }, [parte]), undefined, "la carpeta del proyecto no es una parte");
    assert.equal(parteDelProposito({ parte: join(tmpdir(), "otro-lugar", "1 Principal") }, [parte]), undefined, "una parte de otro lugar nunca se usa");
  } finally { borrar(c, { carpeta: true }); }
});

test("escribir espejo: guarda con un commit que incluye SOLO ese archivo y no toca otros cambios", () => {
  const { c, parte } = proyecto();
  try {
    writeFileSync(join(parte, "trabajo-sin-guardar.md"), "a medias");
    const r = escribirEspejo("descuento", datosDurables(prop(c, parte), c), parte);
    assert.equal(r, "guardado");
    assert.ok(existsSync(rutaEspejo(parte, "descuento")));
    assert.match(git(parte, "log", "-1", "--format=%s"), /^Propósito Descuento por volumen: en proceso$/);
    assert.equal(git(parte, "show", "--name-only", "--format=", "HEAD"), ".memoriam/propositos/descuento/proposito.json");
    assert.match(git(parte, "status", "--porcelain"), /\?\? trabajo-sin-guardar\.md/, "el trabajo de la persona sigue sin guardar");
  } finally { borrar(c, { carpeta: true }); }
});

test("escribir espejo: si no cambió nada, no escribe ni guarda", () => {
  const { c, parte } = proyecto();
  try {
    const d = datosDurables(prop(c, parte), c);
    escribirEspejo("descuento", d, parte);
    const antes = git(parte, "rev-parse", "HEAD");
    assert.equal(escribirEspejo("descuento", d, parte), "igual");
    assert.equal(git(parte, "rev-parse", "HEAD"), antes);
  } finally { borrar(c, { carpeta: true }); }
});

test("escribir espejo: retomarlo en otra sesión del mismo equipo no hace otro guardado; en otro equipo, sí", () => {
  const { c, parte } = proyecto();
  const con = (asignado) => ({ ...datosDurables(prop(c, parte), c), asignado });
  try {
    escribirEspejo("descuento", con({ quien: "Ana · sesión 1", equipo: "PC-ANA", pid: 10, desde: 1 }), parte);
    const antes = git(parte, "rev-parse", "HEAD");
    assert.equal(escribirEspejo("descuento", con({ quien: "Ana · sesión 2", equipo: "PC-ANA", pid: 20, desde: 2 }), parte), "igual");
    assert.equal(git(parte, "rev-parse", "HEAD"), antes);
    assert.equal(git(parte, "status", "--porcelain"), "", "no deja cambios a medias");
    assert.equal(escribirEspejo("descuento", con({ quien: "Luis · sesión 1", equipo: "PC-LUIS", pid: 20, desde: 3 }), parte), "guardado");
    assert.equal(escribirEspejo("descuento", { ...con(undefined), asignado: undefined }, parte), "guardado", "soltarlo también viaja");
  } finally { borrar(c, { carpeta: true }); }
});

test("escribir espejo: sin parte con Git no hace nada", () => {
  const { c } = proyecto();
  try {
    assert.equal(escribirEspejo("x", { nombre: "X" }, undefined), "sin-parte");
    assert.equal(escribirEspejo("x", { nombre: "X" }, c), "sin-parte");
  } finally { borrar(c, { carpeta: true }); }
});

test("leer espejos: encuentra los de todas las partes e ignora carpetas con solo la nota", () => {
  const { c, parte } = proyecto();
  try {
    escribirEspejo("descuento", datosDurables(prop(c, parte), c), parte);
    mkdirSync(join(parte, ".memoriam", "propositos", "solo-nota"), { recursive: true });
    writeFileSync(join(parte, ".memoriam", "propositos", "solo-nota", "nota.md"), "# x");
    const e = leerEspejos([parte]);
    assert.equal(e.length, 1);
    assert.equal(e[0].id, "descuento");
    assert.equal(e[0].datos.nombre, "Descuento por volumen");
  } finally { borrar(c, { carpeta: true }); }
});
