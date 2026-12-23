import assert from "node:assert/strict";
import { test } from "node:test";
import { esDelTaller } from "../lib/git.ts";

test("HISTORIAL muestra el trabajo guardado y no las notas que el taller guarda solo", () => {
	for (const m of ["Nota de estado: Página web", "Nota de estado culminada: Página web", "Nota de estado al día antes de unir: proposito-web", "Nota de estado: vuelta atrás con deshacer", "Propósito Página web: en proceso", "Propósito Página web: sin iniciar", "Propósito Página web: culminado"]) assert.equal(esDelTaller(m), true, m);
	for (const m of ["Inicio del proyecto", "Crear la página web", "Propósito del local en la portada", "Nota de crédito: total corregido", "Unir Página web", "Estado: corregir"]) assert.equal(esDelTaller(m), false, m);
});
