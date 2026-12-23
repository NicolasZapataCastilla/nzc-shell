import test from "node:test";
import assert from "node:assert/strict";
import { armarPanel, dondeAbrir, leerPropositos, nombreEnProyecto, propositosDelProyecto } from "../lib/panel-proyectos.ts";
import { mkdirSync, mkdtempSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";

const evento = { id: "Evento", nombre: "Evento", creado: 1, carpeta: "C:\\Trabajos\\Evento", modo: "unico" };
const tesis = { id: "26_12_N01 Tesis", nombre: "26_12_N01 Tesis", creado: 2, carpeta: "D:\\Proyectos\\26_12_N01 Tesis" };
const archivo = { id: "Archivo", nombre: "Archivo", creado: 3, carpeta: "C:\\Trabajos\\Archivo", modo: "unico" };
const sesion = (pid, numero, carpeta, estado = "libre", extra = {}) => ({ pid, numero, nombre: `sesión ${numero}`, carpeta, estado, desde: 0, ...extra });

test("agrupa cada sesión en el proyecto de su carpeta, también las ramas en worktrees y las partes", () => {
	const sesiones = [
		sesion(10, 1, "C:\\Trabajos\\Evento", "trabajando"),
		sesion(11, 2, "C:\\Trabajos\\Evento\\worktrees\\Presupuesto", "pregunta"),
		sesion(12, 3, "D:\\Proyectos\\26_12_N01 Tesis\\Redacción"),
		sesion(13, 4, "C:\\Users\\Ana\\Descargas"),
	];
	const panel = armarPanel([archivo, evento, tesis], sesiones, { pid: 10, carpeta: "C:\\Trabajos\\Evento" });
	assert.deepEqual(panel.grupos.map((g) => [g.nombre, g.sesiones.map((s) => s.numero), g.propio]), [
		["Evento", [1, 2], true],
		["26_12_N01 Tesis", [3], false],
		["Archivo", [], false],
		["Sin proyecto", [4], false],
	]);
});

test("una carpeta que solo empieza igual que la del proyecto no es del proyecto", () => {
	const panel = armarPanel([evento], [sesion(20, 1, "C:\\Trabajos\\Evento final")], { pid: 99, carpeta: "C:\\" });
	assert.deepEqual(panel.grupos.find((g) => g.nombre === "Evento").sesiones, []);
	assert.deepEqual(panel.grupos.find((g) => g.nombre === "Sin proyecto").sesiones.map((s) => s.numero), [1]);
});

test("te necesitan: las que preguntan, terminaron o fallaron, sin la propia, por número", () => {
	const sesiones = [
		sesion(10, 1, "C:\\Trabajos\\Evento", "pregunta"),
		sesion(11, 3, "C:\\Trabajos\\Evento", "error"),
		sesion(12, 2, "C:\\Trabajos\\Archivo", "termino"),
		sesion(13, 4, "C:\\Trabajos\\Archivo", "trabajando"),
		sesion(14, 5, "C:\\Trabajos\\Archivo", "libre"),
	];
	const panel = armarPanel([evento, archivo], sesiones, { pid: 10, carpeta: "C:\\Trabajos\\Evento" });
	assert.deepEqual(panel.teNecesitan.map((s) => s.numero), [2, 3]);
});

test("sin sesiones fuera de proyecto no aparece Sin proyecto; si la propia no tiene proyecto, Sin proyecto va primero", () => {
	assert.ok(!armarPanel([evento], [sesion(10, 1, "C:\\Trabajos\\Evento")], { pid: 10, carpeta: "C:\\Trabajos\\Evento" }).grupos.some((g) => g.nombre === "Sin proyecto"));
	const suelta = armarPanel([evento], [sesion(10, 1, "C:\\Otra")], { pid: 10, carpeta: "C:\\Otra" });
	assert.deepEqual(suelta.grupos.map((g) => [g.nombre, g.propio]), [["Sin proyecto", true], ["Evento", false]]);
});

test("dónde abrir una sesión nueva: un solo trabajo en su carpeta; con una parte, ahí; con varias, se elige; sin partes, se avisa", () => {
	assert.deepEqual(dondeAbrir(evento, []), { tipo: "carpeta", carpeta: "C:\\Trabajos\\Evento" });
	assert.deepEqual(dondeAbrir(tesis, ["Redacción"]), { tipo: "carpeta", carpeta: "D:\\Proyectos\\26_12_N01 Tesis\\Redacción" });
	assert.deepEqual(dondeAbrir(tesis, ["Análisis", "Redacción"]), { tipo: "elegir", partes: ["Análisis", "Redacción"] });
	assert.deepEqual(dondeAbrir(tesis, []), { tipo: "sin-partes" });
});

test("ningún texto para la persona nombra todavía la pestaña SESIONES", async () => {
	const { readFileSync, readdirSync } = await import("node:fs");
	const { join } = await import("node:path");
	const raiz = join(import.meta.dirname, "..");
	const archivos = [join(raiz, "README.md")];
	for (const [carpeta, ext] of [["docs", ".md"], [join("docs", "manual"), ".md"], ["extensions", ".ts"]]) for (const a of readdirSync(join(raiz, carpeta))) if (a.endsWith(ext)) archivos.push(join(raiz, carpeta, a));
	assert.deepEqual(archivos.filter((a) => /\bSESIONES\b/.test(readFileSync(a, "utf8"))), []);
});

test("leer cada tanto: lee al primer pedido y, si llega otro antes de la pausa, vuelve a leer al cumplirse, una sola vez", async () => {
	const { leerCadaTanto } = await import("../lib/panel-proyectos.ts");
	let lecturas = 0;
	let avisos = 0;
	const leer = leerCadaTanto(() => lecturas++, 80, () => avisos++);
	leer();
	leer();
	leer();
	assert.equal(lecturas, 1, "el primero lee en el momento");
	await new Promise((r) => setTimeout(r, 160));
	assert.equal(lecturas, 2, "los que llegaron durante la pausa dejan una lectura al final");
	assert.equal(avisos, 1, "y avisan para volver a dibujar");
	leer(true);
	assert.equal(lecturas, 3, "forzado lee en el momento");
});

test("dentro de su proyecto, una sesión no repite el nombre del proyecto y dice su parte", () => {
	const enParte = { nombre: "Diseño", proyecto: "26_12_N01 Taller", parte: "Diseño", conversacion: "26_12_N01 Taller" };
	assert.equal(nombreEnProyecto(enParte), "Diseño");
	assert.equal(nombreEnProyecto({ ...enParte, conversacion: "26_12_N01 Taller · Precios" }), "Diseño · Precios");
	assert.equal(nombreEnProyecto({ ...enParte, conversacion: "Revisar las encuestas" }), "Diseño · Revisar las encuestas");
	assert.equal(nombreEnProyecto({ ...enParte, proposito: "Capítulo 2" }), "Diseño · Capítulo 2");
	assert.equal(nombreEnProyecto({ nombre: "prueba", proyecto: "prueba", conversacion: "prueba" }), "prueba");
	assert.equal(nombreEnProyecto({ nombre: "prueba", proyecto: "prueba", conversacion: "Ordenar  las\nnotas" }), "Ordenar las notas");
	assert.equal(nombreEnProyecto({ nombre: "Evento", proyecto: "Evento", proposito: "Presupuesto" }), "Presupuesto");
	assert.equal(nombreEnProyecto({ nombre: "prueba", proyecto: "prueba", conversacion: "pruebas de carga" }), "pruebas de carga");
});

const fotoDe = (dir) => {
	const foto = [];
	const recorrer = (d) => {
		for (const n of readdirSync(d)) {
			const r = join(d, n);
			const s = statSync(r);
			foto.push(`${r}|${s.isDirectory() ? "d" : s.size + "|" + s.mtimeMs}`);
			if (s.isDirectory()) recorrer(r);
		}
	};
	recorrer(dir);
	return foto.sort().join("\n");
};

test("los propósitos se leen sin escribir nada en el proyecto", () => {
	const dir = mkdtempSync(join(tmpdir(), "propositos del panel "));
	try {
		const madre = join(dir, ".propositos");
		const poner = (id, datos) => {
			mkdirSync(join(madre, id), { recursive: true });
			writeFileSync(join(madre, id, "proposito.json"), JSON.stringify({ historial: [], actualizado: 0, ...datos }));
		};
		poner("b", { nombre: "Encuestas", estado: "en_proceso", creado: 2 });
		poner("a", { nombre: "Capítulo 2", estado: "en_proceso", creado: 1, asignado: { quien: "Ana", equipo: "LAPTOP", pid: 1, desde: 0 } });
		poner("c", { nombre: "Marco teórico", estado: "en_proceso", creado: 3, union: { rama: "proposito-c", resumen: "listo", hora: 0, pid: 1 } });
		poner("d", { nombre: "Cerrado", estado: "culminado", creado: 4 });
		mkdirSync(join(madre, "roto"));
		writeFileSync(join(madre, "roto", "proposito.json"), "{ no es json");
		const antes = fotoDe(dir);
		const ps = leerPropositos(dir);
		assert.equal(fotoDe(dir), antes, "la carpeta del proyecto queda igual");
		assert.deepEqual(ps.map((p) => p.nombre), ["Capítulo 2", "Encuestas", "Marco teórico", "Cerrado"]);
		assert.equal(ps[2].porUnir, true);
		assert.equal(ps[0].asignado.equipo, "LAPTOP");
		assert.deepEqual(leerPropositos(join(dir, "no existe")), []);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("cada proyecto muestra sus propósitos abiertos en orden, con su sesión o el otro equipo, hasta 5", () => {
	const p = (nombre, estado, extra = {}) => ({ id: nombre, nombre, estado, porUnir: false, ...extra });
	const ps = [
		p("Bibliografía", "sin_iniciar"),
		p("Capítulo 2", "en_proceso"),
		p("Marco teórico", "en_proceso", { porUnir: true }),
		p("Encuestas", "en_proceso", { asignado: { equipo: "LAPTOP", pid: 7 } }),
		p("Cerrado", "culminado"),
		p("Anexos", "en_proceso", { asignado: { equipo: "ESTE", pid: 99 } }),
	];
	const sesiones = [sesion(10, 3, "D:\\Proyectos\\26_12_N01 Tesis\\Redacción", "trabajando", { proyecto: "26_12_N01 Tesis", proposito: "Capítulo 2" })];
	const r = propositosDelProyecto(ps, sesiones, "26_12_N01 Tesis", "ESTE");
	assert.deepEqual(r.filas.map((f) => [f.nombre, f.columna, f.sesion ?? f.otroEquipo ?? ""]), [
		["Capítulo 2", "en_proceso", 3],
		["Encuestas", "en_proceso", "LAPTOP"],
		["Anexos", "en_proceso", ""],
		["Marco teórico", "por_unir", ""],
		["Bibliografía", "por_hacer", ""],
	]);
	assert.deepEqual(r.cuenta, { en_proceso: 3, por_unir: 1, por_hacer: 1 });
	assert.equal(r.resto, 0);
	const muchos = Array.from({ length: 8 }, (_, i) => p(`P${i}`, "sin_iniciar"));
	const corto = propositosDelProyecto(muchos, [], "X", "ESTE");
	assert.equal(corto.filas.length, 5);
	assert.equal(corto.resto, 3);
});

test("los proyectos van del último abierto al más antiguo, con el propio y los que tienen sesiones primero", () => {
	const accesos = { Evento: 10, "26_12_N01 Tesis": 30, Archivo: 20 };
	const orden = (sesiones, carpeta) => armarPanel([archivo, evento, tesis], sesiones, { pid: 10, carpeta }, () => false, (p) => accesos[p.nombre]).grupos.map((g) => g.nombre);
	assert.deepEqual(orden([], "C:\\"), ["26_12_N01 Tesis", "Archivo", "Evento"]);
	assert.deepEqual(orden([sesion(11, 2, "C:\\Trabajos\\Evento")], "C:\\Trabajos\\Archivo"), ["Archivo", "Evento", "26_12_N01 Tesis"]);
});

test("un proyecto oculto sale de la lista y se cuenta, salvo si tiene sesiones abiertas o es el propio", () => {
	const ocultos = new Set(["C:\\Trabajos\\Archivo", "D:\\Proyectos\\26_12_N01 Tesis", "C:\\Trabajos\\Evento"]);
	const panel = armarPanel([archivo, evento, tesis], [sesion(10, 1, "C:\\Trabajos\\Evento"), sesion(11, 2, "D:\\Proyectos\\26_12_N01 Tesis")], { pid: 10, carpeta: "C:\\Trabajos\\Evento" }, (c) => ocultos.has(c));
	assert.deepEqual(panel.grupos.map((g) => g.nombre), ["Evento", "26_12_N01 Tesis"]);
	assert.equal(panel.ocultos, 1);
	assert.equal(armarPanel([archivo], [], { pid: 10, carpeta: "C:\\" }).ocultos, 0, "sin ocultos, todo a la vista");
});
