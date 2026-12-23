import test from "node:test";
import assert from "node:assert/strict";
import { estilosDeLinea, lineasQueSiguen } from "../lib/colores-de-codigo.ts";

const AZUL = "\u001b[38;2;105;173;208m";
const GRIS = "\u001b[38;2;157;165;169m";

test("cada letra recibe el color que le dio el resaltado, y las demás quedan sin color", () => {
	const estilos = estilosDeLinea(`${AZUL}const\u001b[39m a = 1;`, "const a = 1;");
	assert.deepEqual(estilos?.slice(0, 5), Array(5).fill(AZUL));
	assert.deepEqual(estilos?.slice(5), Array(7).fill(undefined));
});

test("los estilos se suman y se cierran como en la terminal", () => {
	const estilos = estilosDeLinea(`${GRIS}a\u001b[1mb\u001b[22mc\u001b[0md`, "abcd");
	assert.equal(estilos?.[0], GRIS);
	assert.equal(estilos?.[1], "\u001b[38;2;157;165;169;1m");
	assert.equal(estilos?.[2], GRIS);
	assert.equal(estilos?.[3], undefined);
});

test("una línea cuyo texto no es el del archivo queda sin color", () => {
	assert.equal(estilosDeLinea(`${AZUL}const\u001b[39m b`, "const a"), undefined);
	assert.equal(estilosDeLinea("\u001b]8;;https://x\u0007a\u001b]8;;\u0007", "a"), undefined);
});

test("un emoji (dos partes) lleva el mismo color en sus dos partes", () => {
	const estilos = estilosDeLinea(`${AZUL}😀\u001b[39m`, "😀");
	assert.deepEqual(estilos, [AZUL, AZUL]);
});

test("al agregar una línea, las de arriba y las de abajo siguen valiendo; la nueva no", () => {
	const antes = ["uno", "dos", "tres", "cuatro"];
	assert.deepEqual(lineasQueSiguen(antes, ["uno", "dos", "nueva", "tres", "cuatro"]), [0, 1, -1, 2, 3]);
	assert.deepEqual(lineasQueSiguen(antes, ["uno", "dos cambiada", "tres", "cuatro"]), [0, -1, 2, 3]);
	assert.deepEqual(lineasQueSiguen(antes, ["uno", "cuatro"]), [0, 3]);
	assert.deepEqual(lineasQueSiguen(antes, antes), [0, 1, 2, 3]);
	assert.deepEqual(lineasQueSiguen(["a", "a"], ["a", "a", "a"]), [0, 1, -1]);
});
