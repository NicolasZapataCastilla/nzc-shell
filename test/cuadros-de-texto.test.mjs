import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const RAIZ = join(import.meta.dirname, "..");
const CARPETAS = ["extensions", "lib", join("memoriam", "pi")];

function archivosTs(dir) {
	const salida = [];
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		if (e.name === "node_modules" || e.name === "test") continue;
		const ruta = join(dir, e.name);
		if (e.isDirectory()) salida.push(...archivosTs(ruta));
		else if (e.name.endsWith(".ts")) salida.push(ruta);
	}
	return salida;
}

test("ningún cuadro para escribir llama a ctx.ui.input directo: pasa por pedirTexto, que muestra la ayuda", () => {
	const directos = [];
	for (const c of CARPETAS)
		for (const f of archivosTs(join(RAIZ, c))) {
			if (f.endsWith(join("lib", "selector.ts"))) continue;
			readFileSync(f, "utf8").split("\n").forEach((l, i) => {
				if (/\bui\.input\(/.test(l)) directos.push(`${relative(RAIZ, f)}:${i + 1}`);
			});
		}
	assert.deepEqual(directos, []);
});

test("pedirTexto pone la ayuda debajo del título", () => {
	const fuente = readFileSync(join(RAIZ, "lib", "selector.ts"), "utf8");
	assert.match(fuente, /export function pedirTexto\(/);
	assert.match(fuente, /`\$\{titulo\}\\n\$\{ayuda\}`/);
});

test("el nombre del guardado muestra el sugerido", () => {
	const fuente = readFileSync(join(RAIZ, "extensions", "puntos.ts"), "utf8");
	assert.match(fuente, /Sugerido: «\$\{propuesto\}»/);
});
