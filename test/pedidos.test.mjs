import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const { textoDelPedido } = await import("../lib/sesiones.ts");

test("en una sesión que trabaja en una versión paralela, el pedido le recuerda pedir la unión antes de responder", () => {
	const t = textoDelPedido("① Textos", 1, "Escribe tercero.md con un párrafo.", true);
	assert.match(t, /pedir_union/);
	assert.match(t, /antes de (dar )?tu respuesta final/i);
	assert.ok(t.indexOf("pedir_union") > t.indexOf("Escribe tercero.md"), "el recordatorio va después del pedido");
});

test("en una sesión sin versión paralela, el pedido sigue igual: el pedido y que la respuesta vuelve sola", () => {
	const t = textoDelPedido("① Textos", 1, "Escribe tercero.md con un párrafo.", false);
	assert.doesNotMatch(t, /pedir_union/);
	assert.match(t, /^📨 Pedido de la sesión ① Textos:\n\nEscribe tercero\.md con un párrafo\.\n\n/);
	assert.match(t, /tu última respuesta se le envía sola a la sesión ①/);
});
