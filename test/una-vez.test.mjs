import test from "node:test";
import assert from "node:assert/strict";
import { conUnaVez, ocupado } from "../lib/una-vez.ts";
import { acciones } from "../lib/acciones.ts";

test("un error en un botón se avisa en pantalla, no se escapa y libera los botones", async () => {
	const avisos = [];
	acciones().avisoEnPantalla = (texto, tipo) => avisos.push({ texto, tipo });
	try {
		await assert.doesNotReject(conUnaVez(async () => {
			throw new Error("no se pudo leer reparto.json");
		}));
		assert.equal(ocupado(), false, "los demás botones vuelven a responder");
		assert.equal(avisos.length, 1);
		assert.equal(avisos[0].tipo, "error");
		assert.match(avisos[0].texto, /no se pudo leer reparto\.json/);
		assert.match(avisos[0].texto, /La sesión sigue abierta/);
	} finally {
		acciones().avisoEnPantalla = undefined;
	}
});

test("sin quién avise, el error igual no se escapa", async () => {
	acciones().avisoEnPantalla = undefined;
	await assert.doesNotReject(conUnaVez(() => {
		throw new Error("falla sin pantalla");
	}));
	assert.equal(ocupado(), false);
});

test("lo que sale bien sigue igual", async () => {
	let corrio = false;
	await conUnaVez(async () => {
		corrio = true;
	});
	assert.equal(corrio, true);
	assert.equal(ocupado(), false);
});
