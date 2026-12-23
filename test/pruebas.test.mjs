import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { conRegla, faltaChrome, reglaPruebas, resumenEnTexto, resumir, textoConfiguracion } from "../lib/pruebas.ts";

const proyecto = "E:\\Proyectos\\26_11_N01 Ejemplo\\2 Documentos";

const reporte = {
  stats: { duration: 2812.4, expected: 3, unexpected: 1, skipped: 0, flaky: 0 },
  suites: [
    {
      title: "caja.spec.mjs", file: "caja.spec.mjs",
      specs: [
        { title: "la página abre y dice ok", file: "caja.spec.mjs", line: 5, tests: [{ status: "expected", results: [{ status: "passed" }] }] },
        {
          title: "cobrar registra la venta", file: "caja.spec.mjs", line: 12,
          tests: [{ status: "unexpected", results: [{
            status: "failed",
            error: { message: "\x1b[31mError: expect(locator).toHaveText(expected) failed\x1b[39m\n\nExpected: \"vendido\"\nReceived: \"ok\"\n\nCall log:\n  - waiting" },
            attachments: [{ name: "screenshot", contentType: "image/png", path: proyecto + "\\test-results\\caja-cobrar\\test-failed-1.png" }],
          }] }],
        },
      ],
      suites: [{ title: "Arqueo", specs: [{ title: "cuadra al cerrar", file: "caja.spec.mjs", line: 30, tests: [{ status: "expected", results: [{ status: "passed" }] }, { status: "expected", results: [{ status: "passed" }] }] }] }],
    },
  ],
};

test("resumen: cuántas pasaron, y de la falla qué esperaba, qué encontró y su captura", () => {
  const r = resumir(reporte, proyecto);
  assert.equal(r.total, 4);
  assert.equal(r.pasaron, 3);
  assert.equal(r.fallaron, 1);
  assert.equal(r.segundos, 2.8);
  assert.equal(r.fallas.length, 1);
  assert.equal(r.fallas[0].titulo, "cobrar registra la venta");
  assert.equal(r.fallas[0].linea, 12);
  assert.match(r.fallas[0].error, /Expected: "vendido"\nReceived: "ok"/);
  assert.doesNotMatch(r.fallas[0].error, /\x1b|Call log/);
  assert.equal(r.fallas[0].captura, "test-results\\caja-cobrar\\test-failed-1.png");
  const texto = resumenEnTexto(r);
  assert.match(texto, /^3 of 4 recipes passed in 2\.8 s, 1 failed\./);
  assert.match(texto, /pruebas\/caja\.spec\.mjs:12/);
});

test("resumen sin fallas es una sola línea", () => {
  const r = resumir({ stats: { duration: 1800, expected: 3, unexpected: 0 }, suites: [] }, proyecto);
  assert.equal(resumenEnTexto(r), "3 of 3 recipes passed in 1.8 s.");
});

test("configuración: Chrome instalado, recetas en ./pruebas y la página que se levanta sola solo si hay comando", () => {
  const con = textoConfiguracion("http://localhost:3000", "npm run dev");
  assert.match(con, /channel: "chrome"/);
  assert.match(con, /testDir: "\.\/pruebas"/);
  assert.match(con, /webServer: \{ command: "npm run dev", url: "http:\/\/localhost:3000", reuseExistingServer: true/);
  assert.doesNotMatch(textoConfiguracion("http://localhost:3000"), /webServer/);
});

test("sin Chrome dice qué falta: correr acepta Google Chrome o Chrome for Testing; grabar, solo Google Chrome", { skip: process.platform !== "win32" }, () => {
	assert.equal(faltaChrome("correr", {}, "C:/Chrome/chrome.exe"), undefined);
	assert.equal(faltaChrome("grabar", {}, "C:/Chrome/chrome.exe"), undefined);
	assert.equal(faltaChrome("correr", { NZC_CHROME: "C:/nzc/chrome/chrome.exe" }, ""), undefined);
	assert.match(faltaChrome("grabar", { NZC_CHROME: "C:/nzc/chrome/chrome.exe" }, "") ?? "", /grabador necesita Google Chrome/);
	assert.match(faltaChrome("correr", {}, "") ?? "", /Falta Chrome[\s\S]*instalar\.ps1[\s\S]*navegador del agente/);
});

test("regla: sin Playwright sugiere en simple y pide permiso; con Playwright, completa; nunca se repite", () => {
  const corta = reglaPruebas(false);
  const completa = reglaPruebas(true);
  assert.ok(corta.length < 650, "la sugerencia va en todas las conversaciones: debe ser corta");
  assert.ok(corta.length < completa.length);
  assert.match(corta, /suggest once, in plain Spanish/);
  assert.match(corta, /¿Las preparo\?/);
  assert.match(corta, /Only if they agree, use the pruebas tool \(accion preparar\)/);
  assert.match(completa, /fix the code, not the recipe/);
  let texto = conRegla("<otra>regla</otra>", corta);
  texto = conRegla(texto, completa);
  texto = conRegla(texto, completa);
  assert.equal(texto.match(/<pruebas>/g).length, 1);
  assert.match(texto, /^<otra>regla<\/otra>\n\n<pruebas>/);
  assert.match(texto, /fix the code/);
});

test("vista: renglón del panel y resultado para el visor, con la lista de recetas", async () => {
  const { lineaResultado, resultadoEnMarkdown } = await import("../lib/pruebas.ts");
  const r = { proyecto, hora: Date.now(), resumen: resumir(reporte, proyecto) };
  assert.deepEqual(lineaResultado(r), { texto: "✗ 1 de 4 falló", bien: false });
  const md = resultadoEnMarkdown(r);
  assert.match(md, /\* ✓ la página abre y dice ok · `pruebas\/caja\.spec\.mjs:5`/);
  assert.match(md, /\* ✗ cobrar registra la venta/);
  assert.match(md, /\* ✓ Arqueo › cuadra al cerrar/);
  assert.match(md, /## Lo que falló[\s\S]*Expected: "vendido"/);
  assert.deepEqual(lineaResultado({ proyecto, hora: 0, error: "x" }), { texto: "✗ no se pudieron correr", bien: false });
  assert.equal(lineaResultado({ proyecto, hora: 0, resumen: resumir({ stats: { expected: 2 } }, proyecto) }).texto, "✓ 2 de 2 pasaron");
  assert.equal(lineaResultado({ proyecto, hora: 0, filtro: "cobrar", resumen: resumir({ stats: { expected: 1 } }, proyecto) }).texto, "✓ 1 de 1 pasaron (solo una parte)");
});

const PROYECTO_REAL = (await import("node:path")).join(import.meta.dirname, "proyecto-playwright");
const hayPlaywright = (await import("node:fs")).existsSync((await import("node:path")).join(PROYECTO_REAL, "node_modules", "@playwright", "test"));

test("corrida real: test/proyecto-playwright pasa sus recetas y guarda el último resultado", { skip: !hayPlaywright && "falta npm ci en test/proyecto-playwright", timeout: 120_000 }, async () => {
  const { correrRecetas, ultimoResultado, corriendo } = await import("../lib/pruebas.ts");
  const p = PROYECTO_REAL;
  const promesa = correrRecetas(p);
  assert.equal(corriendo(p), true);
  const otra = await correrRecetas(p);
  assert.match(otra.error ?? "", /ya se están corriendo/);
  const r = await promesa;
  assert.equal(corriendo(p), false);
  assert.equal(r.resumen?.fallaron, 0);
  assert.ok(r.resumen.total >= 3);
  assert.equal(ultimoResultado(p)?.hora, r.hora);
});

test("grabación: nombre por fecha, receta vacía detectada, título que dice qué es y datos de la configuración", async () => {
  const { nombreGrabacion, tieneAcciones, retitular, datosConfiguracion } = await import("../lib/pruebas.ts");
  assert.equal(nombreGrabacion(new Date(2026, 10, 20, 18, 5)), "grabada-2026-11-20-1805.spec.mjs");
  const vacia = "import { test, expect } from '@playwright/test';\n\ntest('test', async ({ page }) => {\n  await page.goto('http://localhost:4400/');\n});\n";
  const conPasos = vacia.replace("});\n", "  await page.getByRole('button', { name: 'Cobrar' }).click();\n  await expect(page.getByRole('button')).toHaveText('cobrado');\n});\n");
  assert.equal(tieneAcciones(vacia), false);
  assert.equal(tieneAcciones(conPasos), true);
  assert.match(retitular(conPasos, "receta grabada el 20/11/2026"), /test\("receta grabada el 20\/11\/2026", async/);
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "conf-"));
  try {
    writeFileSync(join(dir, "playwright.config.mjs"), textoConfiguracion("http://localhost:4401", "node servidor.mjs"));
    assert.deepEqual(datosConfiguracion(dir), { url: "http://localhost:4401", servidor: "node servidor.mjs" });
  } finally { borrar(dir, { carpeta: true }); }
});
