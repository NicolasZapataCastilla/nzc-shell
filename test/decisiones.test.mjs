import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { abiertas, anotarDecision, carpetaDeDecisiones, listarDecisiones, marcarEntregada, mensajeDeRespuesta, porEntregar, responderDecision } from "../lib/decisiones.ts";

const conCarpeta = (f) => {
	const base = mkdtempSync(join(tmpdir(), "decisiones José Peña-"));
	try {
		return f(base);
	} finally {
		borrar(base, { carpeta: true });
	}
};
const OPCIONES = [{ etiqueta: "Tabla (recomendada)", detalle: "Se lee de un vistazo" }, { etiqueta: "Lista" }];
const t1 = new Date(2026, 11, 17, 19, 30, 0);
const t2 = new Date(2026, 11, 17, 19, 45, 0);

test("en un proyecto, la cola va dentro de .propositos sin parecer un propósito; fuera, en la carpeta general", () => {
	assert.equal(carpetaDeDecisiones("C:\\P\\mi proyecto", "C:\\casa"), join("C:\\P\\mi proyecto", ".propositos", "_decisiones"));
	assert.equal(carpetaDeDecisiones(undefined, "C:\\casa"), join("C:\\casa", "decisiones"));
});

test("anotar: queda abierta con su pregunta, opciones y lo que bloquea; la misma pregunta de la misma conversación no se repite", () =>
	conCarpeta((base) => {
		const c = join(base, "cola");
		const a = anotarDecision(c, { pregunta: " ¿Tabla o lista? ", opciones: OPCIONES, bloquea: "el informe", sesion: "s1", proposito: "Caja" }, t1);
		assert.equal(a.nueva, true);
		assert.equal(a.decision.pregunta, "¿Tabla o lista?");
		assert.deepEqual(a.decision.opciones, OPCIONES);
		assert.equal(a.decision.bloquea, "el informe");
		const otra = anotarDecision(c, { pregunta: "¿tabla  o lista?", opciones: OPCIONES, sesion: "s1" }, t2);
		assert.equal(otra.nueva, false);
		assert.equal(otra.decision.id, a.decision.id);
		assert.equal(anotarDecision(c, { pregunta: "¿Tabla o lista?", opciones: OPCIONES, sesion: "s2" }, t2).nueva, true, "otra conversación sí la anota");
		assert.equal(abiertas(listarDecisiones(c)).length, 2);
	}));

test("responder: guarda la respuesta una sola vez; la conversación que la anotó la recibe una vez", () =>
	conCarpeta((c) => {
		const { decision } = anotarDecision(c, { pregunta: "¿Tabla o lista?", opciones: OPCIONES, sesion: "s1" }, t1);
		assert.deepEqual(porEntregar(c, "s1"), []);
		const r = responderDecision(c, decision.id, "Lista", t2);
		assert.equal(r.respuesta, "Lista");
		assert.equal(responderDecision(c, decision.id, "Tabla").respuesta, "Lista", "una respondida no cambia");
		assert.equal(abiertas(listarDecisiones(c)).length, 0);
		assert.deepEqual(porEntregar(c, "s2").length, 0, "no le llega a otra conversación");
		const [pendiente] = porEntregar(c, "s1");
		assert.equal(pendiente.id, decision.id);
		assert.match(mensajeDeRespuesta(pendiente), /«¿Tabla o lista\?»: Lista\./);
		marcarEntregada(c, decision.id);
		assert.deepEqual(porEntregar(c, "s1"), []);
	}));

test("una respuesta vacía o una decisión que no existe no cambian nada", () =>
	conCarpeta((c) => {
		const { decision } = anotarDecision(c, { pregunta: "¿Sí?", opciones: OPCIONES, sesion: "s1" });
		assert.equal(responderDecision(c, decision.id, "   ").respuesta, undefined);
		assert.equal(responderDecision(c, "no-existe", "Lista"), undefined);
		assert.equal(abiertas(listarDecisiones(c)).length, 1);
	}));

test("un archivo roto o a medias no frena la lista, y no quedan archivos temporales", () =>
	conCarpeta((c) => {
		anotarDecision(c, { pregunta: "¿Sí?", opciones: OPCIONES, sesion: "s1" });
		writeFileSync(join(c, "roto.json"), "{ a medias");
		mkdirSync(join(c, "carpeta.json"));
		assert.equal(listarDecisiones(c).length, 1);
		assert.ok(readdirSync(c).every((a) => !a.endsWith(".tmp")));
		assert.deepEqual(listarDecisiones(join(c, "no-existe")), []);
		assert.ok(!existsSync(join(c, "no-existe")), "leer no crea la carpeta");
	}));
