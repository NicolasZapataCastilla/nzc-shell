import test from "node:test";
import assert from "node:assert/strict";
import { leerContrato, lecturasDeRuta, PEDIDO_CONTRATO, revisarContrato } from "../lib/contrato.ts";

const informe = (bloque) => `Hice el cambio y corrí las pruebas.\n\n${bloque}`;
const norm = (a) => a.replace(/\\/g, "/").toLowerCase();

test("leerContrato: el último bloque RESULT con sus cinco campos; sin él o incompleto, nada", () => {
	const c = leerContrato(informe("RESULT\nstatus: done\nsummary: listo\nfiles: lib/a.ts, `docs/b.md`\nrisks: none\nnext: unir"));
	assert.deepEqual(c, { estado: "done", resumen: "listo", archivos: ["lib/a.ts", "docs/b.md"], riesgos: "none", siguiente: "unir" });
	assert.deepEqual(leerContrato(informe("RESULT\nstatus: partial\nsummary: x\nfiles: none\nrisks: r\nnext: n")).archivos, []);
	assert.equal(leerContrato("sin bloque"), undefined);
	assert.equal(leerContrato(informe("RESULT\nstatus: done\nsummary: x\nfiles: a\nrisks: r")), undefined, "falta next");
	assert.equal(leerContrato(informe("RESULT\nstatus: genial\nsummary: x\nfiles: a\nrisks: r\nnext: n")), undefined, "estado inválido");
	assert.match(PEDIDO_CONTRATO, /^End your report with this block/);
});

test("revisarContrato: sin contrato avisa; un lector con un archivo que no existe, también", () => {
	const lector = { escritor: false, declarados: [], existe: (a) => a === "lib/a.ts", normalizar: norm };
	assert.deepEqual(revisarContrato(undefined, lector), ["no RESULT block: its claims could not be checked"]);
	const c = leerContrato(informe("RESULT\nstatus: done\nsummary: x\nfiles: lib/a.ts, lib/inventado.ts\nrisks: none\nnext: n"));
	assert.deepEqual(revisarContrato(c, lector), ["relies on lib/inventado.ts, which does not exist"]);
});

test("revisarContrato: un escritor se compara con lo declarado y con Git", () => {
	const base = { escritor: true, declarados: ["lib/a.ts", "lib/b.ts"], existe: () => true, normalizar: norm };
	const dice = (files) => leerContrato(informe(`RESULT\nstatus: done\nsummary: x\nfiles: ${files}\nrisks: none\nnext: n`));
	assert.deepEqual(revisarContrato(dice("lib/a.ts"), { ...base, cambiados: new Set(["lib/a.ts"]) }), []);
	assert.deepEqual(revisarContrato(dice("lib/b.ts"), { ...base, cambiados: new Set(["lib/a.ts"]) }), ["says it changed lib/b.ts, but Git shows no change there"]);
	assert.deepEqual(revisarContrato(dice("lib/c.ts"), { ...base, cambiados: new Set(["lib/c.ts"]) }), ["says it changed lib/c.ts, which was not among its declared files"]);
	assert.deepEqual(revisarContrato(dice("none"), { ...base, cambiados: new Set(["lib/a.ts"]), nuevos: new Set(["lib/a.ts"]) }), ["says it changed nothing, but Git shows new changes in its declared files"]);
	assert.deepEqual(revisarContrato(dice("none"), { ...base, cambiados: new Set(["lib/a.ts"]), nuevos: new Set() }), [], "lo cambiado ya estaba antes");
	assert.deepEqual(revisarContrato(dice("lib/a.ts"), base), [], "sin Git solo se compara con lo declarado");
});

test("lecturasDeRuta: la ruta como la escribe la consola de Git Bash o con la parte delante también se encuentra", () => {
	const cwd = "C:\\P\\26_12_N01 Evento\\Logística";
	const tmp = "C:\\T";
	const n = (xs) => xs.map(norm);
	assert.deepEqual(n(lecturasDeRuta("tareas.md", cwd, tmp)), [norm(`${cwd}\\tareas.md`)]);
	assert.ok(n(lecturasDeRuta("/c/P/26_12_N01 Evento/Logística/tareas.md", cwd, tmp)).includes(norm(`${cwd}\\tareas.md`)));
	assert.ok(n(lecturasDeRuta("/tmp/x/a.md", cwd, tmp)).includes(norm("C:\\T\\x\\a.md")));
	assert.ok(n(lecturasDeRuta("Logística/tareas.md", cwd, tmp)).includes(norm(`${cwd}\\tareas.md`)));
	assert.equal(norm(lecturasDeRuta("Logística/tareas.md", cwd, tmp)[0]), norm(`${cwd}\\Logística\\tareas.md`));
});

test("lecturasDeRuta: una ruta relativa a una carpeta de más arriba también se encuentra", () => {
	const cwd = "C:\\T\\nzc-ensayo-x\\Proyectos\\26_12_N01 Evento con partes\\Logística";
	const lecturas = lecturasDeRuta("Proyectos/26_12_N01 Evento con partes/Logística/tareas.md", cwd, "C:\\Temp").map(norm);
	assert.ok(lecturas.includes(norm(`${cwd}\\tareas.md`)), lecturas.join("\n"));
});

test("lecturasDeRuta: desde más arriba solo vale si la ruta vuelve a caer dentro de la carpeta de trabajo", () => {
	const cwd = "C:\\P\\Evento\\Logística";
	const lecturas = lecturasDeRuta("Difusión/invitacion.md", cwd, "C:\\Temp").map(norm);
	assert.ok(!lecturas.includes(norm("C:\\P\\Evento\\Difusión\\invitacion.md")), "otra parte no cuenta como el archivo del ayudante");
	assert.ok(lecturasDeRuta("Evento/Logística/tareas.md", cwd, "C:\\Temp").map(norm).includes(norm(`${cwd}\\tareas.md`)));
});
