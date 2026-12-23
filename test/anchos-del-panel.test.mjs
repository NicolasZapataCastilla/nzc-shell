import test from "node:test";
import assert from "node:assert/strict";
import { anchosDelPanel } from "../lib/anchos-del-panel.ts";

test("con la letra grande (menos columnas), el panel se angosta para dejar el chat legible, y sigue a la vista", () => {
	assert.deepEqual(anchosDelPanel(220, { izq: 46, der: 64 }), { izq: 46, der: 64, conPanel: true, conVisor: true });
	assert.deepEqual(anchosDelPanel(96, { izq: 46, der: 64 }), { izq: 46, der: 64, conPanel: true, conVisor: false }, "a 96 columnas el panel ya no desaparece");
	assert.deepEqual(anchosDelPanel(76, { izq: 46, der: 64 }), { izq: 35, der: 64, conPanel: true, conVisor: false }, "se angosta y deja 40 columnas al chat");
	assert.equal(anchosDelPanel(60, { izq: 46, der: 64 }).conPanel, false, "sin lugar para panel y chat, queda solo el chat");
});

test("el ancho elegido no se pierde: al volver la letra normal, el panel vuelve a su ancho", () => {
	const elegidos = { izq: 46, der: 64 };
	anchosDelPanel(76, elegidos);
	assert.deepEqual(elegidos, { izq: 46, der: 64 }, "no toca lo elegido");
	assert.equal(anchosDelPanel(220, elegidos).izq, 46);
});

test("el chat con visor se achica sin dejar el visor por debajo de su mínimo", () => {
	assert.deepEqual(anchosDelPanel(160, { izq: 46, der: 90 }), { izq: 46, der: 81, conPanel: true, conVisor: true });
});
