import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { crearNota } from "../memoriam/pi/estado/nota.ts";
import { abrirEnCarpeta, unirConPrincipal } from "../lib/puntos.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8" }).trim();
async function parteConRama() {
  const c = mkdtempSync(join(tmpdir(), "union-notas-"));
  const parte = join(c, "1 Principal");
  execFileSync("git", ["init", "-q", "-b", "main", parte]);
  writeFileSync(join(parte, "inicio.txt"), "x");
  git(parte, "add", "-A"); git(parte, "commit", "-q", "-m", "inicio");
  git(parte, "branch", "proposito-precios");
  const aparte = await abrirEnCarpeta(parte, "proposito-precios", "Precios");
  const { ruta } = crearNota(aparte, { id: "precios", nombre: "Precios", rama: "proposito-precios" });
  writeFileSync(join(aparte, "precios.md"), "arroz 4.50");
  git(aparte, "add", "-A"); git(aparte, "commit", "-q", "-m", "trabajo");
  return { c, parte, aparte, ruta };
}

test("unir: la nota con su Registro sin guardar se guarda sola y la unión pasa", async () => {
  const { c, parte, ruta } = await parteConRama();
  try {
    writeFileSync(ruta, readFileSync(ruta, "utf8") + "\n- 19/11 14:59 · precios.md\n");
    const r = await unirConPrincipal(parte, "proposito-precios", false);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(existsSync(join(parte, "precios.md")));
    assert.match(readFileSync(join(parte, ".memoriam", "propositos", "precios", "nota.md"), "utf8"), /19\/11 14:59 · precios\.md/, "el Registro llegó a main");
  } finally { borrar(c, { carpeta: true }); }
});

test("unir: un archivo de trabajo sin guardar en la rama sigue frenando la unión", async () => {
  const { c, parte, aparte } = await parteConRama();
  try {
    writeFileSync(join(aparte, "precios.md"), "arroz 5.00");
    const r = await unirConPrincipal(parte, "proposito-precios", false);
    assert.equal(r.ok, false);
    assert.equal(r.motivo, "sin-guardar-rama");
    assert.equal(readFileSync(join(aparte, "precios.md"), "utf8"), "arroz 5.00", "el trabajo sin guardar no se tocó");
  } finally { borrar(c, { carpeta: true }); }
});
