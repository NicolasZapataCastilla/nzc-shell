import assert from "node:assert/strict";
import test from "node:test";
import { pieEnEspanol } from "../lib/pie-en-espanol.ts";

test("el pie de las ventanas de texto sale en español y lo demás no se toca", () => {
	const gris = (t) => `\x1b[90m${t}\x1b[39m`;
	assert.equal(pieEnEspanol(`${gris("enter")}${gris(" submit")}  ${gris("escape")}${gris(" cancel")}`), `${gris("enter")}${gris(" aceptar")}  ${gris("escape")}${gris(" cancelar")}`);
	assert.equal(pieEnEspanol("enter submit  shift+enter newline  escape cancel   external editor"), "enter aceptar  shift+enter otra línea  escape cancelar   abrir en otro editor");
	for (const t of ["Nombre del plan", "plan to cancel", "submit the form"]) assert.equal(pieEnEspanol(t), t);
});
