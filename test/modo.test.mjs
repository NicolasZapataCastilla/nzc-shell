import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const MODO = pathToFileURL(join(import.meta.dirname, "..", "lib", "modo.ts")).href;

const SIMULADO = "data:text/javascript," + encodeURIComponent(
  "export const getSelectListTheme = () => ({}); export class SelectList {}; export const truncateToWidth = (s) => s;" +
  " export const visibleWidth = (s) => s.length; export const wrapTextWithAnsi = (s) => [s];",
);
const SIN_PI = `(await import("node:module")).registerHooks({ resolve: (e, c, sig) => e.startsWith("@earendil-works/") ? { url: ${JSON.stringify(SIMULADO)}, shortCircuit: true } : sig(e, c) });`;

function pestana(carpeta, codigo, extra = {}) {
  const guion = `${SIN_PI} const m = await import(${JSON.stringify(MODO)}); ${codigo}`;
  return execFileSync(process.execPath, ["--input-type=module", "-e", guion], {
    env: { ...process.env, PI_CODING_AGENT_DIR: carpeta, OA_MODO_INICIAL: "", ...extra },
    encoding: "utf8",
  }).trim();
}

test("sin nada guardado arranca en Normal", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "modo-"));
  try {
    assert.equal(pestana(carpeta, "console.log(m.modo())"), "normal");
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("YOLO elegido en una pestaña sigue en la siguiente y tras apagar y prender", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "modo-"));
  try {
    pestana(carpeta, "m.ponerModo('yolo')");
    assert.deepEqual(JSON.parse(readFileSync(join(carpeta, "modo.json"), "utf8")), { modo: "yolo" });
    assert.equal(pestana(carpeta, "console.log(m.modo())"), "yolo");
    assert.equal(pestana(carpeta, "console.log(m.modo())"), "yolo");
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("una pestaña que sigue abierta toma el modo que otra cambió al empezar otra conversación", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "modo-"));
  try {
    const salida = pestana(carpeta, `
      const antes = m.modo();
      (await import("node:fs")).writeFileSync(process.env.PI_CODING_AGENT_DIR + "/modo.json", JSON.stringify({ modo: "plan" }) + "\\n");
      const sinRetomar = m.modo();
      m.retomarModoGuardado();
      console.log([antes, sinRetomar, m.modo()].join(","));`);
    assert.equal(salida, "normal,normal,plan");
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("Normal sin guardar (sesión abierta por otro agente) no pisa lo guardado", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "modo-"));
  try {
    pestana(carpeta, "m.ponerModo('yolo')");
    assert.equal(pestana(carpeta, "m.ponerModo('normal', false); console.log(m.modo())"), "normal");
    assert.equal(pestana(carpeta, "console.log(m.modo())"), "yolo");
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("un subagente de solo lectura arranca en Plan y no toca lo guardado", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "modo-"));
  try {
    pestana(carpeta, "m.ponerModo('yolo')");
    assert.equal(pestana(carpeta, "m.retomarModoGuardado(); m.ponerModo('normal'); console.log(m.modo())", { OA_MODO_INICIAL: "plan" }), "normal");
    assert.equal(pestana(carpeta, "console.log(m.modo())"), "yolo");
  } finally { borrar(carpeta, { carpeta: true }); }
});
