import test from "node:test";
import assert from "node:assert/strict";
import { nombreDePestana, tituloDe } from "../lib/sesiones.ts";

const base = { numero: 1, nombre: "1 Principal", estado: "libre" };

test("la pestaña lleva el nombre de la conversación, con el número y el punto de estado", () => {
	assert.equal(tituloDe({ ...base, conversacion: "Ajustes del menú" }), "① Ajustes del menú ⚪");
	assert.equal(tituloDe({ ...base, estado: "trabajando", conversacion: "Ajustes del menú", proyecto: "26_11_N01 Ejemplo" }), "① Ajustes del menú 🟢");
});

test("sin nombre de conversación queda como antes: proyecto y propósito, o la carpeta", () => {
	assert.equal(nombreDePestana({ ...base, proyecto: "26_11_N01 Ejemplo", proposito: "Menú" }), "26_11_N01 Ejemplo · Menú");
	assert.equal(nombreDePestana({ ...base }), "1 Principal");
	assert.equal(nombreDePestana({ ...base, conversacion: "   " }), "1 Principal");
});

test("un nombre largo se recorta a 40 caracteres con puntos suspensivos, y los saltos de línea se juntan", () => {
	const largo = "Revisar con calma todas las opciones del menú de ajustes y sus textos";
	const recortado = nombreDePestana({ ...base, conversacion: largo });
	assert.ok(recortado.length <= 40, recortado);
	assert.ok(recortado.endsWith("…"));
	assert.ok(largo.startsWith(recortado.slice(0, -1)));
	assert.equal(nombreDePestana({ ...base, conversacion: "Dos\n  líneas" }), "Dos líneas");
});

test("en un proyecto con partes la pestaña empieza con la parte y no repite el proyecto", () => {
	const enParte = { ...base, nombre: "Sistema", proyecto: "26_12_N01 Ejemplo", parte: "Sistema" };
	assert.equal(tituloDe(enParte), "① Sistema · Ejemplo ⚪", "sin propósito: la parte y el proyecto sin su código");
	assert.equal(nombreDePestana({ ...enParte, proposito: "Menú" }), "Sistema · Menú");
	assert.equal(nombreDePestana({ ...enParte, conversacion: "26_12_N01 Ejemplo · Menú" }), "Sistema · Menú", "la conversación nombrada por la asociación no repite el proyecto");
	assert.equal(nombreDePestana({ ...enParte, conversacion: "Ajustes del menú" }), "Sistema · Ajustes del menú");
	assert.equal(nombreDePestana({ ...base, proyecto: "26_12_N01 Ejemplo", proposito: "Menú" }), "26_12_N01 Ejemplo · Menú", "sin parte queda como antes");
});
