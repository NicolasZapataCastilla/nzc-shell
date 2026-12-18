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
