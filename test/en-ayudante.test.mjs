import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (ruta) => readFileSync(join(raiz, ruta), "utf8");

test("toda prueba que arma una extensión que se apaga en los ayudantes borra OA_SUBAGENTE antes", () => {
	const faltan = [];
	for (const archivo of readdirSync(join(raiz, "test")).filter((a) => a.endsWith(".test.mjs"))) {
		const prueba = leer(join("test", archivo));
		if (!/\(\s*\{\s*on\s*:/.test(prueba)) continue;
		const extensiones = [...new Set([...prueba.matchAll(/extensions\/([\w-]+)\.ts/g)].map((m) => m[1]))];
		const seApagan = extensiones.filter((e) => /process\.env\.OA_SUBAGENTE === "1"\) return/.test(leer(join("extensions", `${e}.ts`))));
		if (seApagan.length && !prueba.includes("delete process.env.OA_SUBAGENTE")) faltan.push(`${archivo} (${seApagan.join(", ")})`);
	}
	assert.deepEqual(faltan, [], "Estas pruebas fallarían dentro del verificador; borra la variable al inicio");
});
