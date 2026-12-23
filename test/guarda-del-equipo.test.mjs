import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { vigilarElEquipo } from "./pantalla/guarda-del-equipo.mjs";

test("las pruebas de pantalla no dejan carpetas temporales en la lista de recientes ni en los espacios del equipo", () => {
	const raiz = mkdtempSync(join(tmpdir(), "guarda-equipo-"));
	try {
		const carpeta = join(raiz, "casa", ".organizacion-agentica");
		const temporal = join(raiz, "temp");
		mkdirSync(carpeta, { recursive: true });
		writeFileSync(join(carpeta, "carpetas-recientes.json"), JSON.stringify(["E:\\Proyectos\\Uno"]));
		writeFileSync(join(carpeta, "espacios.json"), JSON.stringify({ proyectos: ["E:\\Proyectos"], trabajos: [] }));
		const revisar = vigilarElEquipo({ carpeta, temporal });
		assert.deepEqual(revisar(), [], "sin cambios no avisa");
		writeFileSync(join(carpeta, "carpetas-recientes.json"), JSON.stringify([join(temporal, "nzc-pantalla-x", "proyecto"), "E:\\Proyectos\\Dos", "E:\\Proyectos\\Uno"]));
		writeFileSync(join(carpeta, "espacios.json"), JSON.stringify({ proyectos: ["E:\\Proyectos", join(temporal, "espacio")], trabajos: [join(temporal, "trabajo")] }));
		writeFileSync(join(carpeta, "accesos.json"), JSON.stringify({ [join(temporal, "trabajo").toLowerCase()]: 1, "e:\\proyectos\\uno": 2 }));
		assert.deepEqual(revisar(), ["carpetas-recientes.json", "espacios.json", "accesos.json"]);
		assert.deepEqual(JSON.parse(readFileSync(join(carpeta, "accesos.json"), "utf8")), { "e:\\proyectos\\uno": 2 });
		assert.deepEqual(JSON.parse(readFileSync(join(carpeta, "carpetas-recientes.json"), "utf8")), ["E:\\Proyectos\\Dos", "E:\\Proyectos\\Uno"], "lo que la persona sumó se queda");
		assert.deepEqual(JSON.parse(readFileSync(join(carpeta, "espacios.json"), "utf8")), { proyectos: ["E:\\Proyectos"], trabajos: [] });
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("las pruebas de pantalla cargan el código del repositorio, no el de la versión instalada en el equipo", async () => {
	const { paquetesDelRepositorio } = await import("./pantalla/entorno-invisible.mjs");
	const instalados = [
		"C:/Users/X/AppData/Local/nzc-shell/versiones/0.11.3/claude/node_modules/pi-claude-bridge",
		"C:/Users/X/AppData/Local/nzc-shell/versiones/0.11.3/nzc-shell/memoriam/pi",
		"C:/Users/X/AppData/Local/nzc-shell/versiones/0.11.3/nzc-shell",
		"C:/Users/X/AppData/Local/nzc-shell/versiones/0.11.3/web/node_modules/pi-web-access",
	];
	assert.deepEqual(paquetesDelRepositorio(instalados, "E:\\repo"), [instalados[0], join("E:\\repo", "memoriam", "pi"), "E:\\repo", instalados[3]]);
	assert.deepEqual(paquetesDelRepositorio(["E:\\organizacion-agentica\\memoriam\\pi", "E:\\organizacion-agentica"], "E:\\repo"), [join("E:\\repo", "memoriam", "pi"), "E:\\repo"]);
});
