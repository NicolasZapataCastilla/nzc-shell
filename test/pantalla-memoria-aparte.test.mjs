import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = join(import.meta.dirname, "..");
const PANTALLA = join(RAIZ, "test", "pantalla");
const { ambienteDePi, revisarAmbienteDeMemoria } = await import(pathToFileURL(join(PANTALLA, "entorno-invisible.mjs")).href);

test("el arnés frena las variables de Engram para la memoria y deja pasar las de Memoriam", () => {
	for (const clave of ["ENGRAM_DATA_DIR", "ENGRAM_PORT", "ENGRAM_URL", "ENGRAM_SOCKET", "engram_data_dir"]) {
		assert.throws(() => revisarAmbienteDeMemoria({ [clave]: "C:\\Users\\José Peña\\memoria" }), /MEMORIAM_/, clave);
		assert.throws(() => revisarAmbienteDeMemoria({ [clave]: null }), /MEMORIAM_/, clave);
	}
	assert.doesNotThrow(() => revisarAmbienteDeMemoria({ MEMORIAM_DATA_DIR: "C:\\Users\\José Peña\\memoria", MEMORIAM_PORT: null, OA_DISCOS: "C:\\x" }));
	assert.doesNotThrow(() => revisarAmbienteDeMemoria(undefined));
});

test("el ambiente de Pi aparta la memoria con MEMORIAM_*, también si la batería corre dentro de un Pi", () => {
	const dePi = { Path: "C:\\Windows", MEMORIAM_AMBIENTE: "1", ENGRAM_DATA_DIR: "C:\\Proyectos\\26_12_N01 Ejemplo\\0_Memoria\\.memoria", engram_server_mode: "session-owned", MEMORIAM_URL: "http://127.0.0.1:7437", GH_TOKEN: "ghp_clave" };
	const agente = "C:\\Temp\\pantalla José\\agent";
	const env = ambienteDePi({ agente, puerto: 7612, base: dePi, extra: { OA_DISCOS: "C:\\x", WT_SESSION: null } });
	assert.equal(env.MEMORIAM_DATA_DIR, join(agente, "memoria"));
	assert.equal(env.MEMORIAM_PORT, "7612");
	assert.equal(env.PI_CODING_AGENT_DIR, agente);
	assert.equal(env.MEMORIAM_AMBIENTE, undefined, "sin la marca, la capa del Pi de la prueba toma la memoria de la prueba");
	assert.deepEqual(Object.keys(env).filter((k) => /^ENGRAM_/i.test(k)), []);
	assert.equal(env.MEMORIAM_URL, undefined, "ni el servidor de Memoriam de la persona");
	assert.equal(env.OA_DISCOS, "C:\\x");
	assert.equal(env.GH_TOKEN, "ghp_clave");
	assert.ok(!("WT_SESSION" in env));
	assert.ok(!("MEMORIAM_PORT" in ambienteDePi({ agente, puerto: 7612, base: dePi, extra: { MEMORIAM_PORT: null } })));
	assert.throws(() => ambienteDePi({ agente, puerto: 7612, base: dePi, extra: { ENGRAM_PORT: null } }), /MEMORIAM_PORT/);
});

test("ningún escenario arma el ambiente de Pi con ENGRAM_*", () => {
	const archivos = [join(PANTALLA, "ensayo.mjs"), ...readdirSync(join(PANTALLA, "escenarios")).filter((n) => n.endsWith(".mjs")).map((n) => join(PANTALLA, "escenarios", n))];
	for (const archivo of archivos) {
		const texto = readFileSync(archivo, "utf8");
		const ambientes = texto.match(/(?:export const entorno = \{|Object\.assign\(entorno, \{|^const env = \{ USERPROFILE)[^\n]*/gm) ?? [];
		for (const linea of ambientes) assert.doesNotMatch(linea, /ENGRAM_/i, `${archivo}: ${linea}`);
	}
});
