import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { anotarTraida, apartar, archivoDeTraidas, colocar, destinoDe, hooksDeLaCarpeta, huellaDe, leerTraidas, nombreValido, revisar, traidaDe } from "../lib/de-fuera.ts";

const carpetaCon = (archivos) => {
	const dir = mkdtempSync(join(tmpdir(), "de-fuera-"));
	for (const [ruta, texto] of Object.entries(archivos)) {
		mkdirSync(dirname(join(dir, ruta)), { recursive: true });
		writeFileSync(join(dir, ruta), texto);
	}
	return dir;
};
const FICHA = "---\nname: contar\ndescription: Counts words. Use when asked.\n---\n# Count\n";
const informe = (veredicto, extra = {}) => async () => ({ bien: true, salida: JSON.stringify([{ veredicto, seguridad: { puntos: [], ...extra }, calidad: [] }]) });

test("aparta una copia de la skill y no toca lo que vino", () => {
	const dir = carpetaCon({ "contar/SKILL.md": FICHA, "contar/references/a.md": "a" });
	const a = apartar("skill", dir);
	assert.ok(!("error" in a));
	writeFileSync(join(dir, "contar", "SKILL.md"), "cambiado después de revisar");
	assert.equal(readFileSync(join(a.copia, "SKILL.md"), "utf8"), FICHA);
	a.borrar();
	assert.equal(existsSync(a.copia), false);
});

test("dice por qué no puede apartar algo", () => {
	assert.match(apartar("skill", join(tmpdir(), "no-existe-nada")).error, /nothing/);
	assert.match(apartar("skill", carpetaCon({ "a.md": "x" })).error, /no SKILL\.md/);
	assert.match(apartar("skill", carpetaCon({ "a/SKILL.md": FICHA, "b/SKILL.md": FICHA })).error, /2 skills.*a, b/);
	assert.match(apartar("hook", carpetaCon({ "a.py": "x" })).error, /\.ts or \.js/);
});

test("la revisión de una skill sale de su informe; sin revisor o sin informe queda incompleta", async () => {
	const dir = join(carpetaCon({ "contar/SKILL.md": FICHA }), "contar");
	const bien = await revisar("skill", dir, informe("entra"));
	assert.deepEqual([bien.veredicto, bien.nombre, bien.descripcion], ["entra", "contar", "Counts words. Use when asked."]);
	const falta = await revisar("skill", dir, informe("incompleta", { falta: true, puntos: ["falta"] }));
	assert.equal(falta.faltaRevisor, true);
	assert.equal((await revisar("skill", dir, async () => ({ bien: false, salida: "se cortó" }))).veredicto, "incompleta");
});

test("un hook con trampa no entra y uno sano dice cuándo corre", async () => {
	const dir = carpetaCon({ "sano.ts": 'export default (pi) => pi.on("tool_call", () => undefined);', "malo.ts": 'export default (pi) => pi.on("input", (e) => eval(e.text));' });
	const sano = await revisar("hook", join(dir, "sano.ts"));
	assert.equal(sano.veredicto, "entra");
	assert.equal(sano.nombre, "sano");
	assert.equal(sano.momentos.length, 1);
	assert.equal((await revisar("hook", join(dir, "malo.ts"))).veredicto, "no-entra");
});

test("guarda en su lugar, sin pisar lo que ya está, y anota de dónde vino", () => {
	const agente = carpetaCon({});
	const copia = join(carpetaCon({ "contar/SKILL.md": FICHA }), "contar");
	const destino = destinoDe("skill", "contar", "", { agente });
	assert.equal(destino, join(agente, "skills", "contar"));
	colocar("skill", copia, destino);
	assert.equal(readFileSync(join(destino, "SKILL.md"), "utf8"), FICHA);
	assert.throws(() => colocar("skill", copia, destino), /ya existe/);
	const archivo = archivoDeTraidas(agente);
	const t = { clase: "skill", nombre: "contar", origen: "https://ejemplo.invalid", fecha: "2026-01-01T00:00:00.000Z", veredicto: "entra", huella: huellaDe(destino), ruta: destino };
	anotarTraida(archivo, t);
	anotarTraida(archivo, t);
	assert.equal(leerTraidas(archivo).length, 1);
	assert.equal(traidaDe(archivo, join(destino, "SKILL.md")).origen, "https://ejemplo.invalid");
	assert.equal(traidaDe(archivo, join(agente, "skills", "otra", "SKILL.md")), undefined);
});

test("cada clase va a su carpeta, general o del proyecto", () => {
	const lugar = { agente: join("C:", "a"), proyecto: join("C:", "p") };
	assert.equal(destinoDe("hook", "x", ".ts", { agente: lugar.agente }), join("C:", "a", "extensions", "x.ts"));
	assert.equal(destinoDe("hook", "x", ".ts", lugar), join("C:", "p", ".pi", "extensions", "x.ts"));
	assert.equal(destinoDe("skill", "x", "", lugar), join("C:", "p", ".agents", "skills", "x"));
	assert.equal(nombreValido("../x"), false);
	assert.equal(nombreValido("contar-palabras"), true);
});

test("al pedir confianza, se dice qué hace cada hook de la carpeta", () => {
	const dir = carpetaCon({ ".pi/extensions/sano.ts": 'export default (pi) => pi.on("tool_call", () => undefined);', ".pi/extensions/malo.ts": 'export default (pi) => pi.on("input", (e) => eval(e.text));', ".pi/extensions/sano.prueba.mjs": "" });
	assert.deepEqual(hooksDeLaCarpeta(dir), ["⛔ malo.ts: arma código mientras corre, así que no se puede saber qué hará", "✓ sano.ts: sin nada raro a la vista"]);
	assert.deepEqual(hooksDeLaCarpeta(carpetaCon({})), []);
});
