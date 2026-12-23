import "./sin-instalacion-aislada.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estadoEnEspanol, nombreVisible, renglonMemoria } from "../lib/integraciones.ts";
import { renglonesMcp } from "../lib/mcp.ts";

const cwd = "E:\\Proyectos\\26_11_N01 Ejemplo\\1 Principal";

test("nombre del proyecto con las mayúsculas de su carpeta, también desde una parte o una rama", () => {
  assert.equal(nombreVisible("26_11_n01 ejemplo", cwd), "26_11_N01 Ejemplo");
  assert.equal(nombreVisible("26_11_n01 ejemplo", cwd + "\\worktrees\\Precios"), "26_11_N01 Ejemplo");
  assert.equal(nombreVisible("ejemplo", cwd + "\\Tienda"), "26_11_N01 Ejemplo");
  assert.equal(nombreVisible("otro-proyecto", cwd), "otro-proyecto");
});

test("renglón completo: Memoriam, barra, solo el nombre del proyecto y estado en español", () => {
  assert.equal(renglonMemoria("🧠 26_11_n01 ejemplo · ready", cwd), "🧠 Memoriam | Ejemplo · listo");
  assert.equal(renglonMemoria("🧠 26_11_n01 ejemplo · offline", cwd), "🧠 Memoriam | Ejemplo · sin conexión");
  assert.equal(renglonMemoria("🧠 organizacion-agentica · ready", "E:\\organizacion-agentica"), "🧠 Memoriam | organizacion-agentica · listo");
  assert.equal(renglonMemoria("🧠 memory disabled", cwd), "🧠 Memoriam | apagada");
  assert.equal(renglonMemoria("otro aviso", cwd), "otro aviso");
});

test("estados mientras trabaja y resultados", () => {
  assert.equal(estadoEnEspanol("search…"), "buscando…");
  assert.equal(estadoEnEspanol("judge many…"), "trabajando…");
  assert.equal(estadoEnEspanol("✓ saved #12"), "✓ guardado");
  assert.equal(estadoEnEspanol("✓ 3 results"), "✓ 3 resultados");
  assert.equal(estadoEnEspanol("✓ 1 result"), "✓ 1 resultado");
  assert.equal(estadoEnEspanol("✓ 0 results"), "✓ 0 resultados");
  assert.equal(estadoEnEspanol("✗ could not reach the Engram HTTP server"), "✗ error");
});

test("MCP con dos puntos, solo el nombre si está listo y sin contar herramientas", () => {
  const tema = { fg: (_r, t) => t };
  assert.deepEqual(
    renglonesMcp([{ nombre: "navegador", herramientas: 33, apagado: false }, { nombre: "otro", herramientas: 0, apagado: false }, { nombre: "viejo", herramientas: 0, apagado: true }], tema, () => ""),
    [{ texto: "MCP: navegador" }, { texto: "MCP: otro · sin conexión" }, { texto: "MCP: viejo · apagado" }],
  );
});

test("cada MCP dice para qué sirve a la derecha, en pocas palabras", () => {
  const tema = { fg: (_r, t) => t };
  const para = { navegador: "probar páginas web", context7: "documentación de librerías" };
  assert.deepEqual(
    renglonesMcp([{ nombre: "context7", herramientas: 0, apagado: true }, { nombre: "navegador", herramientas: 33, apagado: false }, { nombre: "otro", herramientas: 2, apagado: false }], tema, (n) => para[n] ?? ""),
    [{ texto: "MCP: context7 · apagado", derecha: "documentación de librerías" }, { texto: "MCP: navegador", derecha: "probar páginas web" }, { texto: "MCP: otro" }],
  );
  const base = JSON.parse(readFileSync(new URL("../config/pi/mcp-base.json", import.meta.url), "utf8")).mcpServers;
  for (const [nombre, s] of Object.entries(base)) assert.ok(s.etiqueta && s.etiqueta.split(" ").length <= 3, `${nombre}: etiqueta de 1 a 3 palabras`);
});

test("estado en español: sin códigos internos (rel-…, #id) ni palabras en inglés de los juicios", () => {
  assert.equal(estadoEnEspanol("✓ judged rel-9dee3e72561c1d7e"), "✓ revisado");
  assert.equal(estadoEnEspanol("✓ judged"), "✓ revisado");
  assert.equal(estadoEnEspanol("✓ rel-021d36799668c55d"), "✓ comparado");
  assert.equal(estadoEnEspanol("✓ compared"), "✓ comparado");
  assert.equal(estadoEnEspanol("✓ saved #12"), "✓ guardado");
  assert.equal(estadoEnEspanol("✓ observation #7"), "✓ nota");
  assert.equal(estadoEnEspanol("✓ 2 need review"), "✓ 2 por revisar");
  assert.equal(estadoEnEspanol("✓ reviewed #4"), "✓ revisado");
});
