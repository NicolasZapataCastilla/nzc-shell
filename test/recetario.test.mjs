import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { guardarReceta, nombreValido, notaRepetido, pedidosDe, pedidosRepetidos, recetaEnMarkdown, recetas } from "../lib/recetario.ts";

const pedido = (texto, conversacion, momento = 1) => ({ texto, conversacion, momento });

test("un pedido parecido repetido 3 veces en 2 conversaciones se sugiere; lo demás no", () => {
	const r = pedidosRepetidos([
		pedido("Resume las ventas de la semana en una tabla", "a", 3),
		pedido("resume las ventas de esta semana en una tabla por día", "b", 2),
		pedido("Resume ventas de la semana en tabla", "b", 1),
		pedido("Escribe el correo de cobranza para el cliente", "a", 4),
		pedido("Escribe el correo de cobranza para el cliente", "a", 5),
		pedido("Escribe el correo de cobranza para el cliente", "a", 6),
		pedido("sí, procede", "c", 7),
		pedido("sí, procede", "d", 8),
		pedido("sí, procede", "e", 9),
		pedido("/ayuda", "c", 10),
	]);
	assert.equal(r.length, 1, "el correo repetido en una sola conversación no cuenta, ni las aprobaciones ni los comandos");
	assert.equal(r[0].veces, 3);
	assert.equal(r[0].conversaciones, 2);
	assert.match(r[0].ejemplo, /^Resume las ventas/);
	assert.match(notaRepetido(r[0]), /not an instruction[\s\S]*recetario[\s\S]*crear-skill/);
});

test("el mismo pedido copiado al mover o bifurcar una conversación cuenta una sola vez", () => {
	const copias = ["antes", "monolitico", "modular"].map((c) => pedido("Me llamo Ana y organizo eventos para empresas chicas", c, 50));
	assert.deepEqual(pedidosRepetidos(copias), []);
});

test("guardar un comando: nombre válido, sin pisar uno que existe y con su cabecera", () => {
	const carpeta = join(mkdtempSync(join(tmpdir(), "recetario-")), "prompts");
	assert.equal(nombreValido("ventas-semana"), true);
	assert.equal(nombreValido("Ventas semana"), false);
	const md = recetaEnMarkdown({ descripcion: "Resume las ventas de la semana", pedido: "Resume las ventas de $1 en una tabla.", argumento: "[semana]" });
	assert.equal(guardarReceta(carpeta, "ventas-semana", md), undefined);
	assert.match(readFileSync(join(carpeta, "ventas-semana.md"), "utf8"), /^---\ndescription: "Resume las ventas de la semana"\nargument-hint: "\[semana\]"\n---\nResume las ventas de \$1 en una tabla\.\n$/);
	assert.match(guardarReceta(carpeta, "ventas-semana", md) ?? "", /already exists/);
	assert.equal(guardarReceta(carpeta, "ventas-semana", md, true), undefined);
	assert.match(guardarReceta(carpeta, "Mal Nombre", md) ?? "", /not a valid/);
	assert.deepEqual(recetas(carpeta), [{ nombre: "ventas-semana", descripcion: "Resume las ventas de la semana" }]);
});

test("los pedidos de una conversación: solo los de la persona y desde la fecha", () => {
	const lineas = [
		JSON.stringify({ type: "session", id: "x" }),
		JSON.stringify({ type: "message", timestamp: "2026-12-01T10:00:00Z", message: { role: "user", content: [{ type: "text", text: "viejo" }] } }),
		JSON.stringify({ type: "message", timestamp: "2026-12-10T10:00:00Z", message: { role: "user", content: [{ type: "text", text: "nuevo pedido" }] } }),
		JSON.stringify({ type: "message", timestamp: "2026-12-10T10:01:00Z", message: { role: "assistant", content: [{ type: "text", text: "respuesta" }] } }),
	].join("\n");
	const r = pedidosDe(lineas, "c1", Date.parse("2026-12-05T00:00:00Z"));
	assert.deepEqual(r.map((p) => p.texto), ["nuevo pedido"]);
});
