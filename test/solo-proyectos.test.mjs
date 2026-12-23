import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const lib = (n) => pathToFileURL(join(import.meta.dirname, "..", "lib", n)).href;

function conCasa(casa, codigo, variables = {}) {
	const guion = [
		`const E = await import(${JSON.stringify(lib("espacios-lista.ts"))});`,
		`const P = await import(${JSON.stringify(lib("proyectos.ts"))});`,
		`const K = await import(${JSON.stringify(lib("conexiones.ts"))});`,
		`const H = await import(${JSON.stringify(lib("herramientas.ts"))});`,
		codigo,
	].join(" ");
	const env = { ...process.env, USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "", ...variables };
	return execFileSync(process.execPath, ["--input-type=module", "--no-warnings", "-e", guion], { env, encoding: "utf8" }).trim();
}
const json = (casa, expresion, variables) => JSON.parse(conCasa(casa, `console.log(JSON.stringify((${expresion}) ?? null))`, variables));

function equipo(espaciosJson) {
	const casa = mkdtempSync(join(tmpdir(), "casa-"));
	const espacio = join(casa, "Proyectos");
	const bien = join(espacio, "26_11_N01 Bien");
	const otra = join(espacio, "26_11_N02 Otra ficha");
	mkdirSync(join(bien, "1 Principal"), { recursive: true });
	mkdirSync(join(otra, "1 Principal"), { recursive: true });
	writeFileSync(join(bien, "proyecto.json"), JSON.stringify({ nombre: "26_11_N01 Bien", codigo: "26_11_N01", creado: 1 }));
	writeFileSync(join(otra, "otra.json"), JSON.stringify({ nombre: "26_11_N02 Otra ficha" }));
	mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
	writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify(espaciosJson(espacio)));
	return { casa, espacio, bien: join(bien, "1 Principal"), otra: join(otra, "1 Principal") };
}

test("solo una carpeta con proyecto.json es un proyecto: en la lista, en las conexiones y en las herramientas", () => {
	const { casa, espacio, bien, otra } = equipo((e) => ({ proyectos: [e] }));
	try {
		assert.deepEqual(json(casa, "E.espaciosDeProyectos()"), [espacio]);
		assert.deepEqual(json(casa, "P.listarProyectos().map((p) => p.nombre)"), ["26_11_N01 Bien"]);
		assert.equal(json(casa, `P.proyectoDeCarpeta(${JSON.stringify(otra)})?.nombre`), null);
		assert.equal(json(casa, `K.lugarDe(${JSON.stringify(bien)}).tipo`), "proyecto");
		assert.equal(json(casa, `K.lugarDe(${JSON.stringify(otra)}).tipo`), "general");
		assert.equal(json(casa, `H.lugarDe(${JSON.stringify(bien)})`), "proyecto");
		assert.notEqual(json(casa, `H.lugarDe(${JSON.stringify(otra)})`), "proyecto");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("una ficha proyecto.json sin nombre no hace proyecto a la carpeta, en ninguna parte de nzc-shell", () => {
	const { casa, espacio } = equipo((e) => ({ proyectos: [e] }));
	try {
		const sinNombre = join(espacio, "26_11_N03 Sin nombre");
		mkdirSync(join(sinNombre, "1 Principal"), { recursive: true });
		writeFileSync(join(sinNombre, "proyecto.json"), JSON.stringify({ codigo: "26_11_N03" }));
		const parte = join(sinNombre, "1 Principal");
		assert.deepEqual(json(casa, "P.listarProyectos().map((p) => p.nombre)"), ["26_11_N01 Bien"]);
		assert.equal(json(casa, `K.lugarDe(${JSON.stringify(parte)}).tipo`), "general");
		assert.notEqual(json(casa, `H.lugarDe(${JSON.stringify(parte)})`), "proyecto");
		const M = JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "memoriam", "pi", "capa", "memoria.ts")).href);
		assert.equal(json(casa, `(await import(${M})).destinoMemoria(${JSON.stringify(parte)}).tipo`), "general", "la memoria tampoco la cuenta");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("los espacios salen solo de la lista proyectos de espacios.json", () => {
	const { casa } = equipo((e) => ({ otros: e }));
	try {
		assert.deepEqual(json(casa, "E.espaciosDeProyectos()"), []);
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("la variable que fija el espacio es OA_PROYECTOS", () => {
	const { casa } = equipo((e) => ({ proyectos: [e] }));
	try {
		const fijo = join(casa, "Fijo");
		assert.deepEqual(json(casa, "P.raicesDeProyectos()", { OA_PROYECTOS: fijo }), [join(fijo, "Modular"), fijo]);
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("la carpeta elegida sale de proyectos.json; sin él, la carpeta proyectos del equipo", () => {
	const casa = mkdtempSync(join(tmpdir(), "casa-"));
	try {
		const carpeta = join(casa, ".organizacion-agentica");
		mkdirSync(carpeta, { recursive: true });
		writeFileSync(join(carpeta, "otra.json"), JSON.stringify({ raiz: join(casa, "Otra") }));
		assert.equal(json(casa, "P.raizElegida()"), join(carpeta, "proyectos"));
		writeFileSync(join(carpeta, "proyectos.json"), JSON.stringify({ raiz: join(casa, "Elegida") }));
		assert.equal(json(casa, "P.raizElegida()"), join(casa, "Elegida"));
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("los modulares van en Modular: la lista lee la raíz y Modular, el código cuenta los dos y cada carpeta se ubica en su proyecto", () => {
	const { casa, espacio } = equipo((e) => ({ proyectos: [e] }));
	try {
		const evento = join(espacio, "Modular", "26_11_N02 Evento");
		mkdirSync(join(evento, "Logística"), { recursive: true });
		writeFileSync(join(evento, "proyecto.json"), JSON.stringify({ nombre: "26_11_N02 Evento", codigo: "26_11_N02", creado: 2 }));
		assert.deepEqual(json(casa, "P.listarProyectos().map((p) => p.carpeta)"), [join(espacio, "26_11_N01 Bien"), evento]);
		assert.deepEqual(json(casa, `E.raicesDe([${JSON.stringify(espacio)}])`), [join(espacio, "Modular"), espacio]);
		assert.equal(json(casa, `E.siguienteCodigo(E.raicesDe([${JSON.stringify(espacio)}]), new Date(2026, 10, 20))`), "26_11_N03", "cuenta los de la raíz y los de Modular");
		assert.equal(json(casa, `P.raizDeProyecto(${JSON.stringify(join(evento, "Logística"))})`), join(espacio, "Modular"), "su raíz es Modular, no el espacio");
		assert.equal(json(casa, `P.raizDeProyecto(${JSON.stringify(join(espacio, "26_11_N01 Bien", "1 Principal"))})`), espacio, "los de antes siguen en la raíz");
		const parte = join(evento, "Logística");
		assert.equal(json(casa, `P.proyectoDeCarpeta(${JSON.stringify(parte)})?.nombre`), "26_11_N02 Evento");
		assert.equal(json(casa, `K.lugarDe(${JSON.stringify(parte)}).tipo`), "proyecto", "sus conexiones son las del proyecto");
		assert.equal(json(casa, `H.lugarDe(${JSON.stringify(parte)})`), "proyecto", "sus herramientas también");
		const M = JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "memoriam", "pi", "capa", "memoria.ts")).href);
		assert.equal(json(casa, `(await import(${M})).destinoMemoria(${JSON.stringify(parte)}).datos`), join(evento, "0_Memoria", ".memoria"), "y su memoria es la del proyecto");
	} finally {
		borrar(casa, { carpeta: true });
	}
});
