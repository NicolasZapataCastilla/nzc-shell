import assert from "node:assert/strict";
import test from "node:test";
import { temaDeConversacion } from "../lib/tema-de-conversacion.ts";

test("en Historial cada conversación se distingue por su propósito o por lo primero que pediste", () => {
	assert.equal(temaDeConversacion("Tienda", "Ponle  más\ncolor a la portada", "Tienda"), "Ponle más color a la portada");
	assert.equal(temaDeConversacion("Tienda · Delivery", "hola", "Tienda"), "Delivery");
	assert.equal(temaDeConversacion("Precios de enero", "hola", "Tienda"), "Precios de enero", "el nombre que puso la persona manda");
	assert.equal(temaDeConversacion("Tienda", "", "Tienda"), "Tienda");
	assert.equal(temaDeConversacion(undefined, undefined), "(sin texto)");
	assert.equal(temaDeConversacion(undefined, "a".repeat(80)).length, 60);
});
