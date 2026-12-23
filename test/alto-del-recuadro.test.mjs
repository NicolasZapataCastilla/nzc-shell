import test from "node:test";
import assert from "node:assert/strict";
import { altoDeAbajo, ventanaDeFilas } from "../lib/alto-del-recuadro.ts";

test("con pocas filas, el recuadro de abajo crece hasta mostrar todas sus secciones si arriba sobra lugar", () => {
	assert.equal(altoDeAbajo(30, 18, 7), 18, "a 30 filas caben las 18 que pide MAIN y las 7 de arriba");
	assert.equal(altoDeAbajo(30, 25, 7), 20, "si no caben todas, arriba quedan 9 filas más la separadora");
});

test("si arriba y abajo no caben juntos, se reparten la mitad cada uno, para que MEMORIA no quede en tres filas", () => {
	assert.equal(altoDeAbajo(29, 18, 16), 14);
	assert.equal(altoDeAbajo(29, 10, 16), 10, "abajo toma solo lo que necesita y arriba se queda con el resto");
	assert.equal(altoDeAbajo(29, 18, 6), 18, "si arriba pide poco, abajo crece");
});

test("lo que ya funcionaba sigue igual: el alto arrastrado manda", () => {
	assert.equal(altoDeAbajo(30, 18, 40, 8), 8, "el alto que la persona arrastró no se cambia");
	assert.equal(altoDeAbajo(30, 18, 40, 2), 5, "nunca menos que el mínimo");
});

test("si las filas no caben, la última dice cuántas faltan, y al bajar dice cuántas quedaron arriba", () => {
	assert.deepEqual(ventanaDeFilas(12, 12, 0), { desde: 0, hasta: 12, aviso: undefined });
	assert.deepEqual(ventanaDeFilas(20, 8, 0), { desde: 0, hasta: 7, aviso: "▾ 13 más · rueda o clic para ver" });
	assert.deepEqual(ventanaDeFilas(20, 8, 50), { desde: 13, hasta: 20, aviso: "▴ 13 arriba · rueda o clic para volver" });
	assert.deepEqual(ventanaDeFilas(20, 8, 5), { desde: 5, hasta: 12, aviso: "▾ 8 más · rueda o clic para ver" });
});

test("con el panel angosto, el aviso queda en su forma corta para no cortarse", () => {
	assert.equal(ventanaDeFilas(20, 8, 0, 27).aviso, "▾ 13 más");
	assert.equal(ventanaDeFilas(20, 8, 50, 27).aviso, "▴ 13 arriba");
	assert.equal(ventanaDeFilas(20, 8, 0, 46).aviso, "▾ 13 más · rueda o clic para ver");
});
