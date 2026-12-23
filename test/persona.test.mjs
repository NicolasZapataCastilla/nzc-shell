import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const carpeta = mkdtempSync(join(tmpdir(), "persona-"));
process.env.PI_CODING_AGENT_DIR = carpeta;
const { ACOMPANAR, bloquePersona, cambiarAcompanamiento, conTextoDePersona, leerPersona, preguntarSiFalta, textoDelAcompanamiento } = await import("../lib/persona.ts");
test.after(() => borrar(carpeta, { carpeta: true }));

const BASE = "<odd>\nlos siete pasos\n</odd>";

const reglasComunes = (bloque) => {
	assert.match(bloque, /^<persona>[\s\S]*<\/persona>$/);
	assert.match(bloque, /Short by default/);
	assert.match(bloque, /at most one question at a time, then stop/);
	assert.match(bloque, /Offer options only when/);
	assert.match(bloque, /Do not agree without checking/);
	assert.match(bloque, /neutral Spanish without regional slang, with «tú» forms and never «vos»/);
	assert.match(bloque, /not what you build/);
};

test("sin respuesta, el agente recibe las reglas de cómo hablar, sin lo de alguien nuevo", () => {
	assert.deepEqual(leerPersona(), {});
	reglasComunes(bloquePersona());
	assert.doesNotMatch(bloquePersona(), /new to this kind of work|jargon/);
	assert.equal(conTextoDePersona(BASE, ""), BASE);
	assert.equal(textoDelAcompanamiento(), "Te acompaño dejándote fluir");
});

test("un ayudante no habla con la persona: no recibe el bloque", () => {
	process.env.OA_SUBAGENTE = "1";
	try {
		assert.equal(bloquePersona(), "");
	} finally {
		delete process.env.OA_SUBAGENTE;
	}
});

test("la pregunta se hace una sola vez y se recuerda; con experiencia, el agente recibe solo las reglas comunes", async () => {
	const preguntas = [];
	const elegir = async (titulo, opciones) => {
		preguntas.push({ titulo, opciones });
		return opciones[1];
	};
	assert.equal(await preguntarSiFalta(elegir), true);
	assert.equal(await preguntarSiFalta(elegir), false, "ya respondida, no vuelve a preguntar");
	assert.equal(preguntas.length, 1);
	assert.deepEqual(preguntas[0].opciones, [ACOMPANAR.nuevo, ACOMPANAR.fluir]);
	assert.deepEqual(JSON.parse(readFileSync(join(carpeta, "persona.json"), "utf8")), { acompanar: "fluir" });
	reglasComunes(bloquePersona());
	assert.doesNotMatch(bloquePersona(), /new to this kind of work|jargon/);
});

test("cerrar la pregunta sin elegir cuenta como dejar fluir y no se vuelve a preguntar", async () => {
	borrar(join(carpeta, "persona.json"));
	assert.equal(await preguntarSiFalta(async () => undefined), true);
	assert.deepEqual(leerPersona(), { acompanar: "fluir" });
	assert.equal(await preguntarSiFalta(async () => ACOMPANAR.nuevo), false);
});

test("alguien nuevo: el agente recibe un bloque que orienta sin cambiar el método ni sumar preguntas", async () => {
	await cambiarAcompanamiento(async () => ACOMPANAR.nuevo);
	const bloque = bloquePersona();
	reglasComunes(bloque);
	assert.match(bloque, /Keep the method's steps exactly as they are/);
	assert.match(bloque, /Ask only the questions the method already asks/);
	assert.match(bloque, /No technical jargon/);
	assert.match(bloque, /"guardar"/);
	assert.match(bloque, /already shows/);
	assert.equal(textoDelAcompanamiento(), "Te acompaño como a alguien nuevo");
	const conBloque = conTextoDePersona(BASE, bloque);
	assert.equal(conBloque, `${BASE}\n\n${bloque}`);
	assert.equal(conTextoDePersona(conBloque, bloque), conBloque, "cada pedido lo arma igual: no se duplica");
	assert.equal(conTextoDePersona(conBloque, ""), BASE, "el bloque viejo se quita entero antes de poner el nuevo");
});

test("la extensión de contexto pone el bloque de la persona una vez y al final, y lo cambia con la opción", async () => {
	const { default: contexto } = await import("../extensions/contexto.ts");
	const manejadores = new Map();
	contexto({ on: (nombre, fn) => manejadores.set(nombre, fn) });
	const pedido = (previo) => {
		const evento = { systemPromptOptions: { appendSystemPrompt: previo } };
		manejadores.get("before_agent_start")(evento);
		return evento.systemPromptOptions.appendSystemPrompt;
	};
	await cambiarAcompanamiento(async () => ACOMPANAR.fluir);
	const deHoy = pedido(undefined);
	const sinPersona = conTextoDePersona(deHoy, "");
	assert.match(sinPersona, /<odd>[\s\S]*<\/odd>$/, "antes del bloque de la persona, los siete pasos");
	assert.equal(deHoy, `${sinPersona}\n\n${bloquePersona()}`, "con experiencia, al final las reglas comunes");
	assert.doesNotMatch(deHoy, /jargon/);
	assert.equal(pedido(deHoy), deHoy, "el siguiente pedido lo arma igual");
	await cambiarAcompanamiento(async () => ACOMPANAR.nuevo);
	const nuevo = pedido(deHoy);
	assert.equal(nuevo, `${sinPersona}\n\n${bloquePersona()}`);
	assert.match(nuevo, /jargon/);
	assert.equal(nuevo.match(/<persona>/g).length, 1, "no se duplica");
	assert.equal(pedido(nuevo), nuevo, "no se duplica");
	await cambiarAcompanamiento(async () => ACOMPANAR.fluir);
	assert.equal(pedido(nuevo), deHoy, "al volver a dejar fluir, quedan solo las reglas comunes");
});

test("cambiar desde SOBRE TI: cerrar sin elegir deja lo que había", async () => {
	await cambiarAcompanamiento(async () => ACOMPANAR.fluir);
	assert.deepEqual(leerPersona(), { acompanar: "fluir" });
	await cambiarAcompanamiento(async () => undefined);
	assert.deepEqual(leerPersona(), { acompanar: "fluir" });
});
