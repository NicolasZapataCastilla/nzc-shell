import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const casa = realpathSync.native(mkdtempSync(join(tmpdir(), "nzc-abierta-")));
Object.assign(process.env, { USERPROFILE: casa, HOME: casa });
test.after(() => borrarCarpeta(casa, { reintentos: 3 }));
const abriendo = join(casa, ".organizacion-agentica", "sesiones", "abriendo");
const carpeta = join(casa, "Proyecto");

const comoConfiguracion = await import("../lib/sesiones.ts?copia=configuracion");
const comoInicio = await import("../lib/sesiones.ts?copia=inicio");

const marcar = (c) => {
	mkdirSync(abriendo, { recursive: true });
	writeFileSync(join(abriendo, `${Date.now()}-1.json`), JSON.stringify({ carpeta: c, de: 1 }), "utf8");
};

test("las extensiones del mismo arranque reciben la misma respuesta, aunque la primera consuma la marca", () => {
	marcar(carpeta);
	assert.equal(comoConfiguracion.abiertaPorOtra(carpeta, "conversacion-1"), true, "configuracion.ts pregunta primero");
	assert.deepEqual(readdirSync(abriendo), [], "la marca se consumió");
	assert.equal(comoInicio.abiertaPorOtra(carpeta, "conversacion-1"), true, "inicio.ts también sabe que la abrió otro agente");
	assert.equal(comoInicio.abiertaPorOtra(carpeta.toUpperCase(), "conversacion-1"), true, "sin distinguir mayúsculas");
});

test("otra conversación en la misma pestaña (+ Nueva) ya es de la persona: la marca se usó una vez", () => {
	assert.equal(comoConfiguracion.abiertaPorOtra(carpeta, "conversacion-2"), false);
	assert.equal(comoInicio.abiertaPorOtra(carpeta, "conversacion-2"), false);
});

test("sin marca, la pestaña es de la persona en todas las extensiones", () => {
	const otra = join(casa, "Otra");
	assert.equal(comoConfiguracion.abiertaPorOtra(otra, "conversacion-3"), false);
	marcar(otra);
	assert.equal(comoInicio.abiertaPorOtra(otra, "conversacion-3"), false, "una marca que llega después no cambia la respuesta de ese arranque");
});
