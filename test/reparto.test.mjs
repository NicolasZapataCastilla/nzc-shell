import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ARCHIVO_CARPETA, archivoReparto, cadena, escribirArchivoReparto, esLocal, esSensible, familiaDe, filaDelPuesto, leerArchivoReparto, repartoInicialClaude, repartoVigente } from "../lib/reparto.ts";

const carpeta = (prefijo) => mkdtempSync(join(tmpdir(), prefijo));

test("el archivo: se lee lo bien escrito e ignora lo malo; sin archivo, nada", () => {
	const dir = carpeta("reparto-");
	try {
		assert.equal(leerArchivoReparto(dir), undefined);
		writeFileSync(archivoReparto(dir), JSON.stringify({
			activo: "A",
			repartos: { A: { Explorador: { ocupa: "p/m1", esfuerzo: "low", respaldo: [{ ocupa: "p/m2" }, { ocupa: "sin-barra" }], tope: 50 }, roto: { ocupa: 3 }, otro: { ocupa: "p/m3", esfuerzo: "muchisimo", tope: -1 } } },
			familias: { "p/m1": "propia", mala: 4 },
		}));
		const a = leerArchivoReparto(dir);
		assert.deepEqual(a.repartos.A.explorador, { ocupa: "p/m1", esfuerzo: "low", respaldo: [{ ocupa: "p/m2", esfuerzo: undefined }], tope: 50 }, "el nombre del puesto en minúsculas; un paso sin proveedor se ignora");
		assert.equal(a.repartos.A.roto, undefined);
		assert.deepEqual(a.repartos.A.otro, { ocupa: "p/m3", esfuerzo: undefined, respaldo: [], tope: undefined }, "esfuerzo y tope inválidos se ignoran");
		assert.deepEqual(a.familias, { "p/m1": "propia" });
		escribirArchivoReparto(dir, repartoInicialClaude());
		assert.deepEqual(leerArchivoReparto(dir).repartos["Un proveedor"].explorador.ocupa, "claude-bridge/claude-sonnet-5-6");
		writeFileSync(archivoReparto(dir), "{ roto");
		assert.equal(leerArchivoReparto(dir), undefined);
	} finally { borrar(dir, { carpeta: true }); }
});

test("el reparto vigente: el fijado a la carpeta (o a una de arriba, el más cercano) o el activo", () => {
	const a = { activo: "Diario", repartos: { Diario: { trabajador: { ocupa: "p/a" } }, Ahorro: { trabajador: { ocupa: "p/b" } }, Fino: { trabajador: { ocupa: "p/c" } } }, fijados: { "C:/Trabajo": "Ahorro", "C:/Trabajo/Ejemplo": "Fino", "C:/Otra": "NoExiste" } };
	assert.equal(repartoVigente(a, "C:/Personal").nombre, "Diario");
	assert.equal(repartoVigente(a, "C:\\Trabajo\\notas").nombre, "Ahorro");
	assert.equal(repartoVigente(a, "c:/trabajo/ejemplo/parte1").nombre, "Fino", "el fijado más cercano");
	assert.equal(repartoVigente(a, "C:/TrabajoX").nombre, "Diario", "una carpeta con nombre parecido no hereda");
	assert.equal(repartoVigente(a, "C:/Otra").nombre, "Diario", "un fijado a un reparto que no existe no cuenta");
	assert.equal(repartoVigente({ repartos: { Uno: {} } }, "C:/x").nombre, "Uno", "sin activo, el primero");
	assert.equal(repartoVigente(undefined, "C:/x"), undefined);
});

test("la fila de un puesto: la suya; un puesto local sin fila hereda la del base de su nivel; uno de nzc-shell, no", () => {
	const r = { trabajador: { ocupa: "p/barato" }, verificador: { ocupa: "p/criterio" }, redactor: { ocupa: "p/servicio" } };
	assert.equal(filaDelPuesto(r, "Trabajador", "ejecucion").ocupa, "p/barato");
	assert.equal(filaDelPuesto(r, "maquetador", "ejecucion").ocupa, "p/barato", "local de ejecución hereda del Trabajador");
	assert.equal(filaDelPuesto(r, "auditor", "control").ocupa, "p/criterio", "local de control hereda del Verificador");
	assert.equal(filaDelPuesto(r, "resumidor", "servicio").ocupa, "p/servicio", "local de servicio hereda del Redactor");
	assert.equal(filaDelPuesto(r, "estratega", "direccion"), undefined, "dirección hereda del Principal: el modelo de la barra");
	assert.equal(filaDelPuesto(r, "nombrador", "servicio"), undefined, "un puesto de nzc-shell sin fila usa el modelo de la conversación");
	assert.equal(filaDelPuesto(r, "suelto", undefined), undefined);
});

test("la cadena: quien ocupa y hasta 4 de respaldo, sin repetidos", () => {
	const f = { ocupa: "p/1", esfuerzo: "low", respaldo: [{ ocupa: "p/2" }, { ocupa: "p/1" }, { ocupa: "p/3" }, { ocupa: "p/4" }, { ocupa: "p/5" }] };
	assert.deepEqual(cadena(f).map((p) => p.ocupa), ["p/1", "p/2", "p/3", "p/4"]);
	assert.equal(cadena(f)[0].esfuerzo, "low");
});

test("la familia: conocida por el nombre, corregida por la persona o el nombre sin versión", () => {
	assert.equal(familiaDe("claude-bridge/claude-haiku-5-5"), "claude");
	assert.equal(familiaDe("anthropic/claude-opus-5-5"), "claude");
	assert.equal(familiaDe("openai/gpt-5.5"), "gpt");
	assert.equal(familiaDe("openai-codex/gpt-5.5-codex"), "gpt");
	assert.equal(familiaDe("deepseek/deepseek-v4.1-flash"), "deepseek");
	assert.equal(familiaDe("openrouter/qwen/qwen3-coder"), "qwen");
	assert.equal(familiaDe("zai/glm-5.3"), "glm");
	assert.equal(familiaDe("tuberia-falsa/falsa-alfa"), "falsa-alfa");
	assert.equal(familiaDe("tuberia-falsa/falsa-beta"), "falsa-beta");
	assert.equal(familiaDe("local/raro-7b"), "raro");
	assert.equal(familiaDe("openrouter/qwen/qwen3-coder", { "openrouter/qwen/qwen3-coder": "mia" }), "mia");
});

test("la carpeta sensible viaja con la carpeta y vale para las de adentro; un modelo local se reconoce por su dirección", () => {
	const dir = carpeta("sensible-");
	try {
		mkdirSync(join(dir, "sub", "mas"), { recursive: true });
		assert.equal(esSensible(join(dir, "sub")), false);
		mkdirSync(join(dir, ".nzc-shell"));
		writeFileSync(join(dir, ARCHIVO_CARPETA), JSON.stringify({ sensible: true }));
		assert.equal(esSensible(join(dir, "sub", "mas")), true);
		writeFileSync(join(dir, ARCHIVO_CARPETA), "{ roto");
		assert.equal(esSensible(dir), false, "mal escrito no cuenta");
	} finally { borrar(dir, { carpeta: true }); }
	assert.equal(esLocal({ baseUrl: "http://127.0.0.1:8080/v1" }), true);
	assert.equal(esLocal({ baseUrl: "http://localhost:11434/v1" }), true);
	assert.equal(esLocal({ baseUrl: "https://api.deepseek.com" }), false);
	assert.equal(esLocal(undefined), false);
});

test("queUsa dice en palabras qué cuentas usa una asignación", async () => {
	const { queUsa } = await import("../lib/reparto.ts");
	assert.equal(queUsa({ explorador: { ocupa: "claude-bridge/claude-sonnet-5-5", respaldo: [] }, verificador: { ocupa: "claude-bridge/claude-opus-5-5" } }), "ahora con Claude", "dice con qué proveedor está hoy, sin decir que la asignación sea de ese proveedor");
	assert.equal(queUsa({ verificador: { ocupa: "openai-codex/gpt-6.2-sol", respaldo: [{ ocupa: "claude-bridge/claude-opus-5-5" }] }, trabajador: { ocupa: "deepseek/deepseek-flash" } }), "ahora con ChatGPT, Claude y DeepSeek");
	assert.equal(queUsa(undefined), "todos los puestos usan el modelo de la conversación");
});
