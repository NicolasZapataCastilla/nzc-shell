import test from "node:test";
import assert from "node:assert/strict";
import { crearOferta, NO, respuestaDe, SI } from "../lib/ofrecer-memoria.ts";

test("se ofrece guardar como mucho una vez por pedido", () => {
	const o = crearOferta();
	assert.equal(o.tomar(), true);
	assert.equal(o.tomar(), false);
	o.nuevoPedido();
	assert.equal(o.tomar(), true);
});

test("la respuesta dice al agente qué hacer con sí, no o la ventana cerrada", () => {
	assert.match(respuestaDe(SI), /Save it now with mem_save/);
	assert.match(respuestaDe(NO), /Do not save it/);
	assert.match(respuestaDe(undefined), /closed the question/);
});
