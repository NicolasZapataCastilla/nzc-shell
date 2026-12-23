import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { anotar, borrarTablero, crearTablero, encargoEnParalelo, leerTablero, reglaDelTablero, TABLERO_A_LA_VISTA_MS, tableroAunALaVista, tableroEnTexto, tableroParaLaPersona, vistaDelTablero } from "../lib/tablero-de-tareas.ts";
import { argumentosLivianos, extensionesDelAyudante, queHace } from "../lib/ayudante.ts";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";
import { conversarConPi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const TAREAS = [
	{ puesto: "trabajador", encargo: "Write src/texto.mjs with its tests.\nMore detail here.", archivos: ["src/texto.mjs", "test/texto.test.mjs"] },
	{ puesto: "trabajador", encargo: "Write src/fechas.mjs with its tests.", archivos: ["src/fechas.mjs", "test/fechas.test.mjs"] },
];

const base = () => mkdtempSync(join(tmpdir(), "tablero-prueba-"));

test("crear el tablero: una tarjeta por tarea, por hacer, con su puesto, la primera línea del encargo y sus archivos", () => {
	const raiz = base();
	try {
		const carpeta = crearTablero(TAREAS, raiz);
		const tarjetas = leerTablero(carpeta);
		assert.equal(tarjetas.length, 2);
		assert.deepEqual(tarjetas[0], { n: 1, puesto: "trabajador", titulo: "Write src/texto.mjs with its tests.", archivos: ["src/texto.mjs", "test/texto.test.mjs"], estado: "por_hacer", notas: [] });
		assert.equal(tarjetas[1].n, 2);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("cada tarjeta tiene título propio: el que trae la tarea, o la primera línea; si dos se repiten, llevan su número", () => {
	const raiz = base();
	try {
		const conTitulo = crearTablero([{ ...TAREAS[0], titulo: "Exportar ventas" }, TAREAS[1]], raiz);
		assert.deepEqual(leerTablero(conTitulo).map((t) => t.titulo), ["Exportar ventas", "Write src/fechas.mjs with its tests."]);
		const comun = "Project: a sales tool for a small shop.";
		const iguales = crearTablero([{ ...TAREAS[0], encargo: `${comun}\nWrite the export.` }, { ...TAREAS[1], encargo: `${comun}\nWrite the import.` }], raiz);
		assert.deepEqual(leerTablero(iguales).map((t) => t.titulo), [`${comun} (#1)`, `${comun} (#2)`]);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("anotar cambia solo la tarjeta propia: estado, qué hace ahora y notas que ven los demás", () => {
	const raiz = base();
	try {
		const carpeta = crearTablero(TAREAS, raiz);
		anotar(carpeta, 1, { estado: "en_curso", ahora: "writing slug()" }, 1000);
		anotar(carpeta, 1, { nota: "Dates are always AAAA-MM-DD strings." }, 2000);
		const [uno, dos] = leerTablero(carpeta);
		assert.equal(uno.estado, "en_curso");
		assert.equal(uno.ahora, "writing slug()");
		assert.deepEqual(uno.notas, [{ hora: 2000, texto: "Dates are always AAAA-MM-DD strings." }]);
		assert.equal(dos.estado, "por_hacer", "la otra tarjeta no cambia");
		assert.deepEqual(readdirSync(carpeta).sort(), ["1.json", "tablero.json"], "solo escribió su archivo");
		anotar(carpeta, 1, { estado: "hecha", ahora: "" });
		assert.equal(leerTablero(carpeta)[0].estado, "hecha");
		assert.equal(leerTablero(carpeta)[0].ahora, undefined, "un texto vacío borra el qué hace ahora");
		assert.throws(() => anotar(carpeta, 9, { estado: "hecha" }), /no card 9/);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("el texto para los modelos marca la tarjeta propia y muestra estado, archivos, qué hace y notas", () => {
	const raiz = base();
	try {
		const carpeta = crearTablero(TAREAS, raiz);
		anotar(carpeta, 2, { estado: "en_curso", ahora: "writing diasDelMes", nota: "Assumed months 1 to 12." });
		const texto = tableroEnTexto(leerTablero(carpeta), 1);
		assert.match(texto, /^#1 \(yours\) \[to do\] trabajador: Write src\/texto\.mjs with its tests\./m);
		assert.match(texto, /^#2 \[in progress\] trabajador/m);
		assert.match(texto, /files: src\/fechas\.mjs, test\/fechas\.test\.mjs/);
		assert.match(texto, /now: writing diasDelMes/);
		assert.match(texto, /note: Assumed months 1 to 12\./);
		borrarTablero(carpeta);
		assert.deepEqual(readdirSync(raiz), [], "borrar deja la carpeta limpia");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("la vista para la persona: Por hacer, En curso y Hecho, con sus tarjetas, archivos, qué hace y notas con la hora", () => {
	const hora = new Date(2026, 11, 3, 14, 5).getTime();
	const tarjetas = [
		{ n: 1, puesto: "trabajador", titulo: "Archivo uno", archivos: ["a.txt"], estado: "hecha", notas: [] },
		{ n: 2, puesto: "trabajador", titulo: "Archivo dos", archivos: [], estado: "en_curso", ahora: "lee README.md", notas: [{ hora, texto: "Assumed no trailing spaces." }] },
	];
	const vista = tableroParaLaPersona(tarjetas, false);
	assert.match(vista, /Se actualiza sola/);
	const iPor = vista.indexOf("## Por hacer (0)");
	const iCurso = vista.indexOf("## En curso (1)");
	const iHecho = vista.indexOf("## Hecho (1)");
	assert.ok(iPor >= 0 && iPor < iCurso && iCurso < iHecho, "las tres secciones, en orden, con su número");
	assert.match(vista.slice(iCurso, iHecho), /#2 · trabajador:\*\* Archivo dos[\s\S]*Ahora: lee README\.md[\s\S]*Nota \(14:05\): Assumed no trailing spaces\./);
	assert.match(vista.slice(iHecho), /#1 · trabajador:\*\* Archivo uno[\s\S]*Archivos: `a\.txt`/);
	assert.doesNotMatch(vista, /No terminó/, "sin tarjetas que no terminaron, no hay esa sección");
});

test("al terminar, la vista lo dice y la tarjeta que no terminó va aparte, con su motivo", () => {
	const tarjetas = [
		{ n: 1, puesto: "trabajador", titulo: "Archivo uno", archivos: [], estado: "hecha", notas: [] },
		{ n: 2, puesto: "trabajador", titulo: "Archivo dos", archivos: [], estado: "en_curso", ahora: "did not finish: se detuvo: la persona lo detuvo desde AGENTES AHORA", notas: [] },
	];
	const vista = tableroParaLaPersona(tarjetas, true);
	assert.match(vista, /La delegación terminó/);
	assert.match(vista, /## En curso \(0\)/);
	assert.match(vista, /## No terminó \(1\)[\s\S]*#2 · trabajador:\*\* Archivo dos[\s\S]*Motivo: se detuvo: la persona lo detuvo desde AGENTES AHORA/);
	assert.match(tableroParaLaPersona([], true), /sin tarjetas/i);
});

test("la regla del tablero es liviana: no marca estados, no espera al otro y mira el tablero una vez antes de terminar", () => {
	const regla = reglaDelTablero(2, 3);
	assert.match(regla, /2 other helper\(s\)/);
	assert.match(regla, /card .*#2/);
	assert.match(regla, /do not wait for the other/i);
	assert.match(regla, /accion nota/);
	assert.match(regla, /accion ver once before you finish/);
	assert.doesNotMatch(regla, /en_curso|hecha|bloqueada|estado/, "el estado lo lleva delegar, no el subagente");
});

test("el encargo en paralelo lleva lo que decidió el principal, como algo ya decidido, y la regla del tablero", () => {
	const encargo = encargoEnParalelo("Write the export.", 1, 2, "Rows are fecha;producto;cantidad with ; escaped as \\;.");
	assert.match(encargo, /^Write the export\./);
	assert.match(encargo, /Decided by the lead.*Rows are fecha;producto;cantidad with ; escaped as \\;\./s);
	assert.ok(encargo.indexOf("Decided by the lead") < encargo.indexOf("task board"), "lo decidido va antes de la regla");
	assert.doesNotMatch(encargoEnParalelo("Write the export.", 1, 2), /Decided by the lead/, "sin acuerdo no hay sección");
});

test("si el tablero no se puede escribir, su carpeta no queda en el disco", () => {
	const raiz = base();
	try {
		assert.throws(() => crearTablero([{ puesto: "trabajador", encargo: "Write it.", archivos: [10n] }], raiz));
		assert.deepEqual(readdirSync(raiz), []);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("▦ ver el tablero: sigue a la vista mientras dura la delegación y hasta 2 minutos después de terminar", () => {
	const ahora = 1_000_000;
	assert.equal(tableroAunALaVista(undefined, ahora), false, "sin delegación no hay tablero");
	assert.equal(tableroAunALaVista({ carpeta: "x" }, ahora), true, "en curso");
	assert.equal(tableroAunALaVista({ carpeta: "x", fin: ahora - TABLERO_A_LA_VISTA_MS + 1 }, ahora), true, "recién terminada");
	assert.equal(tableroAunALaVista({ carpeta: "x", fin: ahora - TABLERO_A_LA_VISTA_MS }, ahora), false, "pasados los 2 minutos");
});

test("la vista del tablero lee el disco mientras trabajan y, al terminar, solo la última lectura (nunca la carpeta borrada)", () => {
	const raiz = base();
	try {
		const carpeta = crearTablero(TAREAS, raiz);
		const vigente = { carpeta };
		const enCurso = vistaDelTablero(vigente);
		assert.equal(enCurso.id, "tablero");
		assert.match(enCurso.markdown, /Se actualiza sola/);
		assert.match(enCurso.markdown, /Por hacer \(2\)/);
		anotar(carpeta, 1, { estado: "hecha" });
		assert.match(vistaDelTablero(vigente).markdown, /Hecho \(1\)/, "lo nuevo del disco se ve");
		vigente.final = leerTablero(carpeta);
		vigente.fin = Date.now();
		borrarTablero(carpeta);
		const final = vistaDelTablero(vigente);
		assert.match(final.markdown, /La delegación terminó/);
		assert.match(final.markdown, /Hecho \(1\)/);
		assert.match(vistaDelTablero({ carpeta }).markdown, /sin tarjetas/);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("qué hace un subagente, para AGENTES AHORA, sale de la herramienta que acaba de llamar", () => {
	assert.equal(queHace("read", { path: "src/texto.mjs" }), "lee src/texto.mjs");
	assert.equal(queHace("edit", { path: "C:\\trabajo\\src\\fechas.mjs" }), "edita C:/trabajo/src/fechas.mjs");
	assert.equal(queHace("write", { path: "test/fechas.test.mjs" }), "escribe test/fechas.test.mjs");
	assert.equal(queHace("bash", { command: "node --test test/fechas.test.mjs\nmás" }), "corre node --test test/fechas.test.mjs");
	assert.equal(queHace("tablero", { accion: "nota" }), "deja una nota en el tablero");
	assert.equal(queHace("tablero", { accion: "ver" }), "mira el tablero");
	assert.equal(queHace("grep", { pattern: "x" }), "usa grep");
	assert.ok(queHace("bash", { command: "a".repeat(200) }).length <= 60, "recortado");
});

test("dos subagentes escribiendo a la vez (dos procesos, 40 notas cada uno) no pierden nada", async () => {
	const raiz = base();
	try {
		const carpeta = crearTablero(TAREAS, raiz);
		const modulo = pathToFileURL(join(import.meta.dirname, "..", "lib", "tablero-de-tareas.ts")).href;
		const escribir = (n) =>
			new Promise((resolver, rechazar) => {
				const codigo = `const { anotar } = await import(${JSON.stringify(modulo)}); for (let i = 0; i < 40; i++) anotar(${JSON.stringify(carpeta)}, ${n}, { estado: "en_curso", ahora: "paso " + i, nota: "n${n} " + i });`;
				const p = spawn(process.execPath, ["--input-type=module", "-e", codigo], { stdio: ["ignore", "ignore", "pipe"] });
				let err = "";
				p.stderr.on("data", (d) => (err += d));
				p.on("close", (c) => (c === 0 ? resolver() : rechazar(new Error(err))));
			});
		await Promise.all([escribir(1), escribir(2)]);
		const [uno, dos] = leerTablero(carpeta);
		assert.equal(uno.notas.length, 30, "guarda las últimas 30 notas de cada uno");
		assert.equal(uno.notas.at(-1).texto, "n1 39");
		assert.equal(dos.notas.at(-1).texto, "n2 39");
		assert.equal(uno.ahora, "paso 39");
		assert.equal(dos.ahora, "paso 39");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("un ayudante con tablero carga la herramienta del tablero; sin tablero, no", () => {
	const paquetes = (n) => [`/npm/${n}/index.ts`];
	const nombres = (lista) => lista.map((e) => e.replace(/\\/g, "/").split("/").slice(-2).join("/"));
	assert.ok(nombres(extensionesDelAyudante({ herramientas: ["read", "write"] }, "deepseek/x", paquetes, true)).includes("extensions/tablero-de-tareas.ts"));
	assert.ok(!nombres(extensionesDelAyudante({ herramientas: ["read", "write"] }, "deepseek/x", paquetes)).includes("extensions/tablero-de-tareas.ts"));
	const args = argumentosLivianos({ herramientas: ["read"] }, "deepseek/x", "C:/no-existe", true);
	assert.ok(args.some((a) => a.replace(/\\/g, "/").endsWith("extensions/tablero-de-tareas.ts")));
});

test("la herramienta tablero en un ayudante de verdad: deja una nota, ve el tablero y ya no marca estados", { skip: !rutaDePi() && "Pi no está instalado" }, async () => {
	const raiz = base();
	const carpeta = crearTablero(TAREAS, raiz);
	process.env.OA_TABLERO = carpeta;
	process.env.OA_TARJETA = "2";
	const t = await abrirTuberiaFalsa({
		guion: [
			{ herramienta: { nombre: "tablero", argumentos: { accion: "estado", estado: "en_curso", texto: "writing diasDelMes" } } },
			{ herramienta: { nombre: "tablero", argumentos: { accion: "nota", texto: "Months are 1 to 12." } } },
			{ herramienta: { nombre: "tablero", argumentos: { accion: "ver" } } },
			{ texto: "Listo." },
		],
	});
	try {
		const args = argumentosLivianos({ herramientas: ["read"] }, "tuberia-falsa/falsa-beta", "C:/no-existe", true);
		const r = await conversarConPi({ base: t.base, modelo: "falsa-beta", mensaje: "work", extra: [...args, "--tools", "read,tablero"] });
		assert.equal(r.codigo, 0, r.errores);
		const dos = leerTablero(carpeta)[1];
		assert.equal(dos.estado, "por_hacer", "estado ya no es una acción: la tarjeta no cambia");
		assert.equal(dos.ahora, undefined);
		assert.equal(dos.notas[0].texto, "Months are 1 to 12.");
		assert.match(JSON.stringify(t.pedidos[1].mensajes), /Validation failed for tool \\"tablero\\".*accion: expected one of/, "pedir estado vuelve con error");
		const visto = JSON.stringify(t.pedidos.at(-1).mensajes);
		assert.match(visto, /#2 \(yours\) \[to do\]/, "ver le devolvió el tablero con su tarjeta marcada");
	} finally {
		delete process.env.OA_TABLERO;
		delete process.env.OA_TARJETA;
		await t.cerrar();
		borrar(raiz, { carpeta: true });
	}
});
