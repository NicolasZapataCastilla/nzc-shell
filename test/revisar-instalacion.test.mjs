import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { lugaresDe, piFijo, versionDelRepo } from "../config/lanzador/aislado.mjs";
import { renglonesDe, resumenDe, revisarInstalacion } from "../config/instalacion/revisar.mjs";
import { borrar } from "../lib/borrar.ts";

const poner = (ruta, texto = "") => {
	mkdirSync(dirname(ruta), { recursive: true });
	writeFileSync(ruta, texto);
};
const correr = (programa) => (programa === "git" ? "git version 2.47.1" : undefined);

function equipo(t) {
	const base = mkdtempSync(join(tmpdir(), "nzc-revisar-"));
	t.after(() => borrar(base, { carpeta: true }));
	const carpeta = join(base, "nzc");
	const casa = join(base, "José Pérez");
	const lugares = lugaresDe(carpeta, versionDelRepo());
	poner(lugares.node);
	poner(join(lugares.pi, "package.json"), JSON.stringify({ version: piFijo(), bin: { pi: "cli.js" } }));
	poner(join(lugares.pi, "cli.js"));
	poner(join(lugares.web, "pi-web-access", "package.json"), "{}");
	poner(join(lugares.bin, process.platform === "win32" ? "rg.exe" : "rg"));
	mkdirSync(join(carpeta, "bin"));
	const agente = join(casa, ".organizacion-agentica", "agent");
	poner(join(agente, "settings.json"), JSON.stringify({ packages: [lugares.web, "npm:otro@1.0.0"] }));
	poner(join(agente, "auth.json"), '{"x":{"tipo":"prueba"}}');
	poner(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [base], trabajos: [] }));
	const env = { PATH: ["C:\\Windows", join(carpeta, "bin")].join(delimiter) };
	return { base, carpeta, casa, agente, lugares, ver: () => revisarInstalacion({ carpeta, casa, env, correr }) };
}
const de = (puntos, nombre) => puntos.find((p) => p.nombre === nombre);
const fotoDe = (carpeta) => createHash("sha256").update(readdirSync(carpeta, { recursive: true, withFileTypes: true }).map((d) => {
	const ruta = join(d.parentPath, d.name);
	return `${ruta}|${d.isFile() ? `${readFileSync(ruta, "hex")}|${statSync(ruta).mtimeMs}` : ""}`;
}).sort().join("\n")).digest("hex");

test("dice cada falla en un renglón con su arreglo, y no cambia nada", (t) => {
	const e = equipo(t);
	const antes = fotoDe(e.base);
	const puntos = e.ver();
	assert.equal(fotoDe(e.base), antes, "solo mira");
	assert.deepEqual(puntos.filter((p) => p.estado !== "bien").map((p) => p.nombre), ["La memoria"], "lo único que falta es el programa de la memoria");
	assert.equal(de(puntos, "La memoria").que, "falta su programa");
	for (const p of puntos.filter((x) => x.estado !== "bien")) assert.ok(p.arreglo, p.nombre);
	assert.match(resumenDe(puntos), /^1 por arreglar, de \d+ cosas revisadas\.$/);
	assert.ok(renglonesDe(puntos).some((r) => r.startsWith("  Qué hacer: corre otra vez el instalador")));
});

test("reconoce lo que suele romperse", (t) => {
	const e = equipo(t);
	poner(e.lugares.memoriam, "otro programa");
	poner(join(e.lugares.pi, "package.json"), JSON.stringify({ version: "0.0.1" }));
	poner(join(e.agente, "reparto.json"), "{ roto");
	poner(join(e.agente, "auth.json"), "{}");
	poner(join(e.agente, "settings.json"), JSON.stringify({ packages: [join(e.base, "ya-no-esta")], shellPath: join(e.base, "bash.exe") }));
	poner(join(e.casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [join(e.base, "disco-ajeno")] }));
	const puntos = e.ver();
	assert.equal(de(puntos, "La memoria").que, "su programa no es el de esta versión");
	assert.equal(de(puntos, "Pi, el programa de base").estado, "falla");
	assert.match(de(puntos, "Un archivo de ajustes").que, /reparto\.json/);
	assert.match(de(puntos, "Las piezas que carga").que, /ya-no-esta/);
	assert.equal(de(puntos, "La consola de la IA").estado, "falla");
	assert.equal(de(puntos, "Las cuentas de IA").estado, "aviso");
	assert.match(de(puntos, "Tus proyectos").que, /disco-ajeno/);
});

test("un archivo de claves roto no se abre ni se nombra", (t) => {
	const e = equipo(t);
	poner(join(e.agente, "auth.json"), "{ secreto roto");
	assert.equal(renglonesDe(e.ver()).join("\n").includes("auth.json"), false);
});

test("sin instalar o sin datos, lo dice sin fallar", (t) => {
	const base = mkdtempSync(join(tmpdir(), "nzc-revisar-"));
	t.after(() => borrar(base, { carpeta: true }));
	const puntos = revisarInstalacion({ carpeta: join(base, "nada"), casa: base, env: {}, correr });
	assert.equal(de(puntos, "La instalación").estado, "aviso");
	assert.equal(de(puntos, "Tus datos").estado, "aviso");
	assert.equal(puntos.some((p) => p.estado === "falla"), false);
});

test("una carpeta donde iba un programa se dice como falta, sin caerse", (t) => {
	const e = equipo(t);
	mkdirSync(e.lugares.memoriam, { recursive: true });
	borrar(e.lugares.bin, { carpeta: true });
	mkdirSync(e.lugares.bin);
	const puntos = e.ver();
	assert.equal(de(puntos, "La memoria").que, "falta su programa");
	assert.match(de(puntos, "Las demás piezas").que, /búsqueda en archivos/);
});
