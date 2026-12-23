import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = join(import.meta.dirname, "..");
const ENTORNO = pathToFileURL(join(RAIZ, "test", "pantalla", "entorno-invisible.mjs")).href;
const BORRAR = pathToFileURL(join(RAIZ, "lib", "borrar.ts")).href;
const HERRAMIENTAS = existsSync(join(RAIZ, "config", "revision", "node_modules", "node-pty"));

const GUION = `
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { abrirEntorno } = await import(${JSON.stringify(ENTORNO)});
const { borrar } = await import(${JSON.stringify(BORRAR)});
const dir = mkdtempSync(join(tmpdir(), "nzc-arranque-fallido-"));
execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
writeFileSync(join(dir, "x.md"), "x\\n");
let error = "";
try { await abrirEntorno(dir, { arranque: 3000 }); } catch (e) { error = String(e.message).split("\\n")[0]; }
let borrada = true;
try { borrar(dir, { carpeta: true }); } catch { borrada = false; }
console.log(JSON.stringify({ error, borrada: borrada && !existsSync(dir) }));
process.exit(0);
`;

test("un arranque que no termina cierra Pi y deja borrar la carpeta del escenario", { skip: process.platform !== "win32" || !HERRAMIENTAS, timeout: 90_000 }, () => {
	const salida = execFileSync(process.execPath, ["--input-type=module", "-e", GUION], { cwd: RAIZ, encoding: "utf8", timeout: 80_000 });
	const r = JSON.parse(salida.trim().split("\n").at(-1));
	assert.match(r.error, /No apareció "ARCHIVOS"/, "el arranque tenía que fallar");
	assert.equal(r.borrada, true, "la carpeta seguía tomada: Pi quedó vivo");
});
