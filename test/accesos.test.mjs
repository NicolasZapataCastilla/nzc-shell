import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { borrar } from "../lib/borrar.ts";

const lib = (n) => JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "lib", n)).href);

test("abrir un proyecto anota la hora y lo devuelve a la lista si estaba quitado; cerrar solo anota la hora", () => {
	const casa = mkdtempSync(join(tmpdir(), "nzc-accesos-"));
	try {
		const espacio = join(casa, "Proyectos");
		const uno = join(espacio, "Monolítico", "Uno");
		mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
		writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));
		const guion = `
			const A = await import(${lib("accesos.ts")});
			const E = await import(${lib("espacios-lista.ts")});
			const uno = ${JSON.stringify(uno)};
			const p = { carpeta: uno.toUpperCase(), creado: 5 };
			const r = [A.ultimoAcceso(A.leerAccesos(), p)];
			E.ocultarProyecto(uno, true);
			A.anotarAcceso(uno, 70);
			r.push(A.ultimoAcceso(A.leerAccesos(), p), E.estaOculto(uno));
			A.abrirEnLaLista(uno);
			r.push(A.ultimoAcceso(A.leerAccesos(), p) > 70, E.estaOculto(uno), E.espaciosDeProyectos().length);
			console.log(JSON.stringify(r));`;
		const salida = execFileSync(process.execPath, ["--input-type=module", "-e", guion], { env: { ...process.env, USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "" }, encoding: "utf8" });
		assert.deepEqual(JSON.parse(salida.trim().split("\n").pop()), [5, 70, true, true, false, 1]);
	} finally {
		borrar(casa, { carpeta: true });
	}
});
