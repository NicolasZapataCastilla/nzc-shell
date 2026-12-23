import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { abrirEnCarpeta, unirConPrincipal } from "../lib/puntos.ts";
import { motivoDeUnionFallida, sinLasNotas } from "../lib/proyectos.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8" }).trim();
async function parteConRama() {
  const c = mkdtempSync(join(tmpdir(), "union-motivos-"));
  const parte = join(c, "1 Principal");
  execFileSync("git", ["init", "-q", "-b", "main", parte]);
  writeFileSync(join(parte, "inicio.txt"), "x");
  git(parte, "add", "-A"); git(parte, "commit", "-q", "-m", "inicio");
  git(parte, "branch", "proposito-precios");
  const aparte = await abrirEnCarpeta(parte, "proposito-precios", "Precios");
  writeFileSync(join(aparte, "precios.md"), "arroz 4.50");
  git(aparte, "add", "-A"); git(aparte, "commit", "-q", "-m", "trabajo");
  return { c, parte, aparte };
}

test("unir: lo sin guardar en la carpeta principal se nombra, archivo por archivo", async () => {
  const { c, parte } = await parteConRama();
  try {
    writeFileSync(join(parte, "inicio.txt"), "y");
    const r = await unirConPrincipal(parte, "proposito-precios", false);
    assert.equal(r.ok, false);
    assert.equal(r.motivo, "sin-guardar-principal");
    assert.deepEqual(r.archivos, ["inicio.txt"]);
  } finally { borrar(c, { carpeta: true }); }
});

test("unir: lo sin guardar en la rama se nombra, archivo por archivo", async () => {
  const { c, parte, aparte } = await parteConRama();
  try {
    writeFileSync(join(aparte, "precios.md"), "arroz 5.00");
    const r = await unirConPrincipal(parte, "proposito-precios", false);
    assert.equal(r.motivo, "sin-guardar-rama");
    assert.deepEqual(r.archivos, ["precios.md"]);
  } finally { borrar(c, { carpeta: true }); }
});

test("unir: si Git no puede unir sin que haya choque, no se presenta como choque", async () => {
  const { c, parte } = await parteConRama();
  const candado = join(parte, ".git", "index.lock");
  try {
    writeFileSync(candado, "");
    const r = await unirConPrincipal(parte, "proposito-precios", false);
    assert.equal(r.ok, false);
    assert.equal(r.motivo, "git", JSON.stringify(r));
    assert.match(r.detalle ?? "", /^fatal: .*index/i, "el mensaje de Git, tal cual");
  } finally { if (existsSync(candado)) borrar(candado); borrar(c, { carpeta: true }); }
});

test("el aviso de una unión fallida: solo se le cobra a la rama lo que la rama puede arreglar", () => {
  const rama = motivoDeUnionFallida({ ok: false, motivo: "sin-guardar-rama", archivos: ["precios.md"] }, "Precios");
  assert.match(rama.paraLaRama ?? "", /precios\.md/);
  assert.match(rama.paraTi, /Se le avisó a su sesión/);

  const choque = motivoDeUnionFallida({ ok: false, motivo: "conflicto", archivos: ["a.md"] }, "Precios");
  assert.match(choque.paraLaRama ?? "", /a\.md/);
  assert.match(choque.paraTi, /cambiaron lo mismo en a\.md/);
  assert.doesNotMatch(choque.paraTi, /git merge/, "a la persona no le llegan instrucciones de Git");

  const principal = motivoDeUnionFallida({ ok: false, motivo: "sin-guardar-principal", archivos: ["inicio.txt"] }, "Precios");
  assert.equal(principal.paraLaRama, undefined);
  assert.match(principal.paraTi, /tu carpeta/);
  assert.match(principal.paraTi, /inicio\.txt/);
  assert.match(principal.paraTi, /sigue esperando/);

  const ocupado = motivoDeUnionFallida({ ok: false, motivo: "git", detalle: "Unable to create index.lock" }, "Precios");
  assert.equal(ocupado.paraLaRama, undefined);
  assert.match(ocupado.paraTi, /index\.lock/);
  assert.match(ocupado.paraTi, /sigue esperando/);
});

test("lo que cambia una versión paralela se muestra sin las notas del taller, salvo que solo traiga notas", () => {
  const nota = { ruta: ".memoriam/propositos/precios/nota.md", estado: "A", mas: 9, menos: 0 };
  const trabajo = { ruta: "precios.md", estado: "M", mas: 1, menos: 1 };
  assert.deepEqual(sinLasNotas([nota, trabajo]), [trabajo]);
  assert.deepEqual(sinLasNotas([nota]), [nota]);
});
