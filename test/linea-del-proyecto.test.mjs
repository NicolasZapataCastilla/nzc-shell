import assert from "node:assert/strict";
import { test } from "node:test";
import { lineaDelProyecto as linea } from "../lib/linea-del-proyecto.ts";

test("la línea del proyecto dice en qué parte trabaja la pestaña", () => {
	assert.equal(linea({ proyecto: "Evento", parte: "Logística", proposito: "Lugar" }), "👤 Evento › Logística · Lugar");
	assert.equal(linea({ proyecto: "Evento", parte: "Logística" }), "👤 Evento › Logística · sin propósito (clic para elegirlo)");
	assert.equal(linea({ proyecto: "Evento" }), "👤 Evento · sin propósito (clic para elegirlo)");
	assert.equal(linea({}), "👤 Sin proyecto (clic para asociar)");
});
