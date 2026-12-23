import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { escribirSeguro } from "../lib/escribir.ts";

const LIB = pathToFileURL(join(import.meta.dirname, "..", "lib", "escribir.ts")).href;

test("escribe el texto entero y no deja temporales", () => {
	const dir = mkdtempSync(join(tmpdir(), "escribir-"));
	try {
		const ruta = join(dir, "settings.json");
		writeFileSync(ruta, "{}");
		escribirSeguro(ruta, '{"packages":["uno"]}\n');
		assert.equal(readFileSync(ruta, "utf8"), '{"packages":["uno"]}\n');
		escribirSeguro(join(dir, "nuevo.json"), "{}");
		assert.equal(existsSync(join(dir, "nuevo.json")), true, "también crea el archivo si no estaba");
		assert.deepEqual(readdirSync(dir).filter((n) => n.endsWith(".tmp")), []);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("otra pestaña que lee mientras se escribe nunca ve el archivo cortado", { timeout: 30_000 }, async () => {
	const dir = mkdtempSync(join(tmpdir(), "escribir-"));
	try {
		const ruta = join(dir, "settings.json");
		const texto = JSON.stringify({ packages: Array.from({ length: 4000 }, (_, i) => `paquete-${i}`) }, null, 2);
		writeFileSync(ruta, texto);
		writeFileSync(join(dir, "fuente.txt"), texto);
		const guion = `const { escribirSeguro } = await import(${JSON.stringify(LIB)});
const { readFileSync } = await import("node:fs");
const texto = readFileSync(${JSON.stringify(join(dir, "fuente.txt"))}, "utf8");
const fin = Date.now() + 2000;
while (Date.now() < fin) escribirSeguro(${JSON.stringify(ruta)}, texto);`;
		const escritor = spawn(process.execPath, ["--input-type=module", "-e", guion], { stdio: "ignore" });
		const termino = new Promise((ok) => escritor.on("exit", ok));
		let lecturas = 0;
		let cortadas = 0;
		const motivos = new Set();
		const fin = Date.now() + 2000;
		while (Date.now() < fin) {
			try {
				JSON.parse(readFileSync(ruta, "utf8"));
			} catch (e) {
				if (e.code !== "EBUSY" && e.code !== "EPERM") {
					cortadas++;
					motivos.add(e.code ?? String(e.message).slice(0, 60));
				}
			}
			lecturas++;
			await new Promise((ok) => setImmediate(ok));
		}
		await termino;
		assert.ok(lecturas > 50, `pocas lecturas (${lecturas})`);
		assert.equal(cortadas, 0, `${cortadas} de ${lecturas} lecturas vieron el archivo cortado (${[...motivos].join("; ")})`);
		assert.equal(JSON.parse(readFileSync(ruta, "utf8")).packages.length, 4000);
		assert.deepEqual(readdirSync(dir).filter((n) => n.endsWith(".tmp")), []);
	} finally {
		borrar(dir, { carpeta: true });
	}
});
