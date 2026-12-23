import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { carpetaDelRevisor, datosDelPython, instalarRevisor, pythonDelRevisor, revisorListo } from "../config/skills/instalar-skillspector.mjs";
import { PIEZAS } from "../config/instalacion/desinstalar.mjs";

const lugar = () => join(mkdtempSync(join(tmpdir(), "revisor-")), "revisor");
const bajar = async ({ destino }) => {
	mkdirSync(destino, { recursive: true });
	writeFileSync(join(destino, "python.exe"), "");
	return { ok: true, mensaje: "bien" };
};

test("vive fuera de la carpeta de la versión y se quita al desinstalar", () => {
	assert.equal(carpetaDelRevisor({ NZC_SHELL_CARPETA: join("C:", "nzc") }), join("C:", "nzc", "revisor"));
	assert.ok(PIEZAS.includes("revisor"));
});

test("Python viene con su huella y de una dirección con versión fija", () => {
	const d = datosDelPython();
	assert.match(d.sha256, /^[0-9a-f]{64}$/);
	assert.ok(d.url.includes(d.version));
	assert.ok(d.megas > 0 && d.disco > d.megas);
});

test("queda listo solo si todo salió bien, y la segunda vez no baja nada", { skip: process.platform !== "win32" }, async () => {
	const carpeta = lugar();
	assert.equal(revisorListo(carpeta), false);
	assert.equal((await instalarRevisor({ carpeta, bajar, paquetes: async () => {} })).ok, true);
	assert.equal(revisorListo(carpeta), true);
	assert.equal((await instalarRevisor({ carpeta, bajar: () => assert.fail("no se baja de nuevo") })).ok, true);
	writeFileSync(join(carpeta, ".revisor-listo"), "otra versión\n");
	assert.equal(revisorListo(carpeta), false, "con otra versión se instala de nuevo");
});

test("si fallan sus paquetes no queda a medias y dice por qué", { skip: process.platform !== "win32" }, async () => {
	const carpeta = lugar();
	const r = await instalarRevisor({ carpeta, bajar, paquetes: async () => { throw Object.assign(new Error("x"), { stderr: "ERROR: THESE PACKAGES DO NOT MATCH THE HASHES" }); } });
	assert.equal(r.ok, false);
	assert.match(r.mensaje, /HASHES/);
	assert.equal(existsSync(pythonDelRevisor(carpeta)), false);
});
