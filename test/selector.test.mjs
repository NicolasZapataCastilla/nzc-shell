import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const PI = rutaDePi();
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js" };

test("en una ventana, lo largo sigue en otra línea y Volver no lleva la estrella", { skip: !PI && "Pi no está instalado" }, async () => {
	const raizPi = join(PI, "..", "..", "..");
	registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	const { filasDeOpciones } = await import("../lib/selector.ts");
	const ruta = "C:\\Users\\Ana\\Documentos\\Trabajo\\Proyectos de este año\\Evento de fin de año";
	const opciones = ["‹ Volver", ruta, "Otra"];
	const conRuta = filasDeOpciones(opciones, 1, 0, 3, 30);
	assert.equal(conRuta[1].texto.startsWith("★ "), true);
	const suyas = conRuta.filter((f) => f.opcion === 1);
	assert.ok(suyas.length > 1 && suyas.every((f) => f.texto.length <= 30), "se reparte en líneas que caben");
	assert.equal(suyas.map((f) => f.texto.slice(2)).join("").replace(/ /g, ""), ruta.replace(/ /g, ""), "no se pierde ninguna letra");
	assert.deepEqual(filasDeOpciones(opciones, 0, 0, 1, 30), [{ texto: "→ ‹ Volver", opcion: 0 }]);
	assert.deepEqual(filasDeOpciones(opciones, 2, 2, 3, 30), [{ texto: "★ Otra", opcion: 2 }]);
});
