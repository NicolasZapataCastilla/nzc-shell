import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const LIB = pathToFileURL(join(import.meta.dirname, "..", "lib", "lanzar.ts")).href;
const BORRAR = pathToFileURL(join(import.meta.dirname, "..", "lib", "borrar.ts")).href;

test("un programa que no existe no deja una excepción suelta y dice por qué no arrancó", () => {
	const guion = `
process.on("uncaughtException", (e) => { console.log(JSON.stringify({ suelta: e.message })); process.exit(3); });
const { lanzarSuelto } = await import(${JSON.stringify(LIB)});
const r = await lanzarSuelto("C:/no/existe/programa.exe", ["--algo"]);
await new Promise((ok) => setTimeout(ok, 300));
console.log(JSON.stringify(r));
process.exit(0);`;
	const salida = execFileSync(process.execPath, ["--input-type=module", "-e", guion], { encoding: "utf8" }).trim().split("\n").at(-1);
	const r = JSON.parse(salida);
	assert.equal(r.suelta, undefined, `quedó una excepción suelta: ${r.suelta}`);
	assert.equal(r.ok, false);
	assert.match(r.motivo, /ENOENT|no se encontró/i);
});

test("el dictado con Handy borrado no cierra la sesión (alternarDictado)", { skip: process.platform !== "win32" }, () => {
	const dictado = pathToFileURL(join(import.meta.dirname, "..", "lib", "dictado.ts")).href;
	const guion = `
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const madre = mkdtempSync(join(tmpdir(), "dictado-sin-handy-"));
const carpeta = join(madre, "agent");
const pi = "data:text/javascript," + encodeURIComponent("export const getAgentDir = () => " + JSON.stringify(carpeta) + ";");
(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (e === "@earendil-works/pi-coding-agent" ? { url: pi, shortCircuit: true } : sig(e, c)) });
process.on("uncaughtException", (e) => { console.log(JSON.stringify({ suelta: e.message })); process.exit(3); });
const { alternarDictado } = await import(${JSON.stringify(dictado)});
const { borrar } = await import(${JSON.stringify(BORRAR)});
alternarDictado();
await new Promise((ok) => setTimeout(ok, 500));
borrar(madre, { carpeta: true });
console.log(JSON.stringify({ suelta: null }));
process.exit(0);`;
	const salida = execFileSync(process.execPath, ["--input-type=module", "-e", guion], { encoding: "utf8" }).trim().split("\n").at(-1);
	assert.equal(JSON.parse(salida).suelta, null, `quedó una excepción suelta: ${salida}`);
});

test("un programa que existe arranca y se suelta", async () => {
	const { lanzarSuelto } = await import(LIB);
	const r = await lanzarSuelto(process.execPath, ["-e", "setTimeout(() => {}, 200)"]);
	assert.deepEqual(r, { ok: true });
});
