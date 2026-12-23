import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const raiz = join(import.meta.dirname, "..", "docs");
const documentos = [raiz, join(raiz, "manual")].flatMap((d) => readdirSync(d).filter((n) => n.endsWith(".md")).map((n) => join(d, n)));

test("cada documento de docs/ tiene un solo título y un solo enlace de volver", () => {
  const repetidos = [];
  for (const ruta of documentos) {
    const lineas = readFileSync(ruta, "utf8").split(/\r?\n/);
    let enCodigo = false;
    let titulos = 0;
    let volver = 0;
    for (const l of lineas) {
      if (l.startsWith("```")) enCodigo = !enCodigo;
      if (enCodigo) continue;
      if (/^# /.test(l)) titulos++;
      if (l.includes("[← Volver")) volver++;
    }
    if (titulos !== 1 || volver > 1) repetidos.push(`${ruta.slice(raiz.length + 1)}: ${titulos} títulos, ${volver} enlaces de volver`);
  }
  assert.deepEqual(repetidos, []);
});

test("docs/recorrido.md trae las mismas tarjetas que el recorrido del programa", () => {
  const programa = readFileSync(join(raiz, "..", "extensions", "guia.ts"), "utf8");
  const pasos = programa.slice(programa.indexOf("function pasos"), programa.indexOf("function lugar"));
  const documento = readFileSync(join(raiz, "recorrido.md"), "utf8");
  const titulos = [...pasos.matchAll(/titulo: "([^"]+)"/g)].map((m) => m[1]);
  assert.equal(titulos.length, 14);
  for (const [i, t] of titulos.entries()) assert.ok(documento.includes(`| ${i + 1} | **${t}** |`), `falta la tarjeta ${i + 1}: ${t}`);
  for (const [, texto] of pasos.matchAll(/^\s*(?:texto: \[)?("(?:[^"\\]|\\.)+")/gm)) assert.ok(documento.includes(JSON.parse(texto)), `cambió el texto: ${texto}`);
});
