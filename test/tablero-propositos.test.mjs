import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const casa = realpathSync.native(mkdtempSync(join(tmpdir(), "nzc-tablero José-")));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
Object.assign(process.env, { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "", GIT_AUTHOR_NAME: "Prueba", GIT_AUTHOR_EMAIL: "prueba@local", GIT_COMMITTER_NAME: "Prueba", GIT_COMMITTER_EMAIL: "prueba@local" });
const { borrar } = await import("../lib/borrar.ts");
const P = await import("../lib/proyectos.ts");
test.after(() => borrar(casa, { carpeta: true }));

const yo = { quien: "Ana · sesión ①", equipo: "LAPTOP-ANA", pid: 100, desde: 1 };
const base = { id: "caja", nombre: "Caja", estado: "en_proceso", creado: 1, actualizado: 1, historial: [], carpeta: "x" };

test("regla de tomar: libre sin asignado o si es mío; ocupado por otra sesión viva o por otro equipo; una sesión cerrada de este equipo lo deja libre", () => {
	const vivo = (pid) => pid === 200;
	assert.equal(P.ocupadoPor(base, yo, vivo), undefined, "sin asignado");
	assert.equal(P.ocupadoPor({ ...base, asignado: yo }, yo, vivo), undefined, "es mío");
	assert.match(P.ocupadoPor({ ...base, asignado: { ...yo, quien: "Luis · sesión ②", pid: 200 } }, yo, vivo), /in progress with Luis · sesión ② on this computer/);
	assert.equal(P.ocupadoPor({ ...base, asignado: { ...yo, quien: "Luis · sesión ②", pid: 300 } }, yo, vivo), undefined, "su sesión ya se cerró");
	assert.match(P.ocupadoPor({ ...base, asignado: { ...yo, quien: "Rosa · sesión ①", equipo: "PC-ROSA", pid: 100 } }, yo, vivo), /in progress with Rosa · sesión ① on PC-ROSA/);
	assert.equal(P.ocupadoPor({ ...base, estado: "culminado", asignado: { ...yo, equipo: "PC-ROSA" } }, yo, vivo), undefined, "solo cuenta en proceso");
	assert.equal(P.ocupadoPor({ ...base, estado: "sin_iniciar", asignado: { ...yo, equipo: "PC-ROSA" } }, yo, vivo), undefined);
});

test("columnas: por hacer, en proceso, por unir y culminado; la vista las muestra con el asignado", () => {
	const ps = [
		{ ...base, id: "a", nombre: "Precios", estado: "sin_iniciar" },
		{ ...base, id: "b", nombre: "Caja", asignado: { ...yo, equipo: "PC-ROSA", quien: "Rosa · sesión ①" } },
		{ ...base, id: "c", nombre: "Stock", union: { rama: "r", resumen: "s", hora: 1, pid: 1 } },
		{ ...base, id: "d", nombre: "Logo", estado: "culminado" },
		{ ...base, id: "e", nombre: "Web" },
	];
	assert.deepEqual(ps.map(P.columnaDe), ["por_hacer", "en_proceso", "por_unir", "culminado", "en_proceso"]);
	const md = P.tableroEnMarkdown(ps);
	assert.match(md, /^\| Por hacer \(1\) \| En proceso \(2\) \| Por unir \(1\) \| Culminado \(1\) \|\n\| --- \| --- \| --- \| --- \|\n/);
	assert.ok(md.endsWith("| Precios | Caja · Rosa · sesión ① (PC-ROSA) | Stock | Logo |\n|  | Web · sin asignar |  |  |"), md);
	assert.equal(P.tableroEnMarkdown([]), "", "sin propósitos, sin tablero");
});

test("asignar: queda en el propósito y en su espejo de Git; culminarlo lo suelta", async () => {
	const { darDeAltaEnSitio } = await import("../lib/alta-en-sitio.ts");
	const dir = join(casa, "Trabajo");
	mkdirSync(dir);
	await darDeAltaEnSitio(dir);
	const c = P.listarProyectos()[0];
	let p = P.cambiarEstado(P.crearProposito(c, "Caja").proposito, "en_proceso", undefined, dir);
	p = P.asignarProposito(p, yo);
	assert.deepEqual(P.listarPropositos(c)[0].asignado, yo);
	const espejo = JSON.parse(readFileSync(join(dir, ".memoriam", "propositos", p.id, "proposito.json"), "utf8"));
	assert.deepEqual(espejo.asignado, yo, "viaja por Git a los otros equipos");
	assert.match(P.proyectoEnTexto(c), /Caja · en proceso · assigned to Ana · sesión ① \(LAPTOP-ANA\)/, "el agente ve el tablero");
	assert.match(P.proyectoEnTexto(c), /single-work project: this folder is the product, with its own Git\)/, "un solo trabajo no lista la memoria ni una parte vacía");
	assert.ok(!P.proyectoEnTexto(c).includes("0_Memoria"), P.proyectoEnTexto(c));
	assert.match(P.proyectoEnMarkdown(c), /\| En proceso \(1\) \|[\s\S]*Caja · Ana · sesión ① \(LAPTOP-ANA\)/);
	P.cambiarEstado(P.listarPropositos(c)[0], "culminado", "Hecha.", dir);
	assert.equal(P.listarPropositos(c)[0].asignado, undefined);
});
