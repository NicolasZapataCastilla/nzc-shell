import assert from "node:assert/strict";
import { test } from "node:test";
import { mensajeDeLaRama } from "../lib/proyectos.ts";

test("el guardado de una versión paralela lleva un título corto y el resumen entero abajo", () => {
	const largo = "En index.html quedó la frase exacta de portada y se añadió el cuarto recuadro con el horario. Se conservaron los otros tres recuadros y el resto del contenido.";
	const [titulo, vacia, ...cuerpo] = mensajeDeLaRama("Reparto", largo).split("\n");
	assert.ok(titulo.length <= 72 && titulo.startsWith("Reparto: En index.html quedó") && titulo.endsWith("…"), titulo);
	assert.equal(vacia, "");
	assert.equal(cuerpo.join("\n"), largo);
	assert.equal(mensajeDeLaRama("Reparto", "Precios al día"), "Reparto: Precios al día");
});
