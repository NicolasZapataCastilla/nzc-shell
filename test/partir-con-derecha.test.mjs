import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const PI = rutaDePi();
let partirConDerecha;
if (PI) {
	const tui = pathToFileURL(join(PI, "..", "..", "..", "node_modules", "@earendil-works", "pi-tui", "dist", "index.js")).href;
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (e === "@earendil-works/pi-tui" ? { url: tui, shortCircuit: true } : sig(e, c)) });
	({ partirConDerecha } = await import("../lib/partir-con-derecha.ts"));
}
const conPi = { skip: !PI && "Pi no está instalado" };
const ancho = (p) => p.izquierda.length + (p.derecha ? p.derecha.length + 2 : 0);

test("con el panel angosto, el título de una sección sigue en la línea de abajo en vez de cortarse con …", conPi, () => {
	const partes = partirConDerecha(" ", "▾ WIKI · lo que se sabe y lo que falta", "1", 34);
	assert.ok(partes.length > 1, "ocupa más de una línea");
	assert.equal(partes[0].derecha, "1", "el número queda en la primera línea");
	assert.ok(partes.slice(1).every((p) => p.derecha === ""));
	assert.ok(partes.every((p) => ancho(p) <= 34), "ninguna línea pasa el ancho");
	assert.equal(partes.map((p) => p.izquierda.trim()).join(" "), "▾ WIKI · lo que se sabe y lo que falta", "no se pierde texto");
	assert.ok(!partes.some((p) => p.izquierda.includes("…")));
});

test("lo que ya entraba queda en una sola línea, igual que antes", conPi, () => {
	assert.deepEqual(partirConDerecha("   ", "Te acompaño dejándote fluir", "cambiar", 60), [{ izquierda: "   Te acompaño dejándote fluir", derecha: "cambiar" }]);
	assert.deepEqual(partirConDerecha(" ", "Proyecto: Práctica integral", "", 46), [{ izquierda: " Proyecto: Práctica integral", derecha: "" }]);
});

test("si lo de la derecha no cabe junto al texto, baja a su propia línea y nada se sale del panel", conPi, () => {
	const partes = partirConDerecha("   ", "● ChatGPT", "5h 0% · 7d 0% (sin probar)", 27);
	assert.ok(partes.every((p) => ancho(p) <= 27), JSON.stringify(partes));
	assert.equal(partes[0].izquierda, "   ● ChatGPT", "el nombre se lee entero en la primera línea");
	const todo = partes.map((p) => `${p.izquierda} ${p.derecha}`).join(" ").replace(/\s+/g, " ");
	assert.ok(todo.includes("5h 0% · 7d 0%") && todo.includes("(sin probar)"), "el uso se lee entero");
	assert.ok(!partes.some((p) => (p.izquierda + p.derecha).includes("…")));
	const corto = partirConDerecha("   ", "● DeepSeek", "saldo 1.72 USD", 27);
	assert.ok(corto.every((p) => ancho(p) <= 27));
	assert.ok(corto.some((p) => p.derecha === "saldo 1.72 USD"), "lo que cabe a la derecha sigue a la derecha");
});

test("un nombre que no entra junto a lo de la derecha no se parte por la mitad: lo de la derecha baja", conPi, () => {
	assert.deepEqual(partirConDerecha("   ", "▸ Verificador", "conversación", 29), [
		{ izquierda: "   ▸ Verificador", derecha: "" },
		{ izquierda: "", derecha: "conversación" },
	]);
	assert.deepEqual(partirConDerecha("   ", "▸ Explorador", "conversación", 29), [{ izquierda: "   ▸ Explorador", derecha: "conversación" }], "si entra, sigue en una línea");
});

test("en PROYECTOS, una sesión o un proyecto que entra solo en su línea no se parte: su estado baja a la línea de abajo", conPi, () => {
	assert.deepEqual(partirConDerecha(" ", "  ① tienda-de-barrio", "● libre", 29), [
		{ izquierda: "   ① tienda-de-barrio", derecha: "" },
		{ izquierda: "", derecha: "● libre" },
	]);
	assert.deepEqual(partirConDerecha(" ", "▸ Tienda de la esquina", "sin sesiones", 29), [
		{ izquierda: " ▸ Tienda de la esquina", derecha: "" },
		{ izquierda: "", derecha: "sin sesiones" },
	]);
	const titulo = partirConDerecha(" ", "▸ PUESTOS · iguales para todos", "11", 29);
	assert.equal(titulo[0].derecha, "11", "un título largo sigue partiéndose con su número al lado");
});

