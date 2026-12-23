import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const { bloqueDeContexto } = await import("../extensions/contexto.ts");

test("después de crear o editar un archivo, el agente lo relee antes de darlo por hecho y cierra con lo comprobado", () => {
	const bloque = bloqueDeContexto();
	const comprobar = /<comprobar>([\s\S]*?)<\/comprobar>/.exec(bloque)?.[1] ?? "";
	assert.ok(comprobar, "el bloque <comprobar> está en el contexto");
	assert.match(comprobar, /read back/i);
	assert.match(comprobar, /before saying it is done/i);
	assert.match(comprobar, /Comprobé:/);
	assert.match(comprobar, /could not check/i, "lo que no se pudo comprobar también se dice");
});

test("la regla de comprobar va antes de los siete pasos, que siguen cerrando el bloque", () => {
	const bloque = bloqueDeContexto();
	assert.ok(bloque.indexOf("<comprobar>") < bloque.indexOf("<odd>"));
	assert.match(bloque, /<\/odd>$/);
});

test("en la carpeta del proyecto los cambios quedan sin guardar: la persona los ve en GIT y decide", () => {
	const guardar = /<guardar>([\s\S]*?)<\/guardar>/.exec(bloqueDeContexto())?.[1] ?? "";
	assert.match(guardar, /leave your changes unsaved/);
	assert.match(guardar, /Commit there only when they ask/);
	assert.match(guardar, /worktrees, commit each task/, "en una versión paralela sí guarda, porque la unión lo necesita");
});
