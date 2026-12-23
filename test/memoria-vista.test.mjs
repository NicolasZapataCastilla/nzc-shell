import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import { borrarCarpeta } from "./borrar-carpeta.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	buscarRecuerdos,
	corregirRecuerdo,
	leerVersiones,
	avisoDeOlvido,
	olvidarRecuerdo,
	proyectoDeMemoria,
	recuerdoEnMarkdown,
	etiquetasEnEspanol,
	etiquetasEnIngles,
	recuerdosRecientes,
	ultimaVersion,
	verRecuerdo,
	volverAVersionAnterior,
} from "../lib/memoria-vista.ts";

function motorFalso({ fallarPatch = false } = {}) {
	const datos = new Map([
		[7, { id: 7, sync_id: "a", type: "decision", title: "Precio del arroz", content: "4.50 el kilo", project: "26_11_N01 Prueba", created_at: "2026-11-20 10:00:00", updated_at: "2026-11-20 10:00:00" }],
		[8, { id: 8, sync_id: "b", type: "manual", title: "Horario", content: "de 8 a 20", project: "26_11_N01 Prueba", created_at: "2026-11-21 09:00:00", updated_at: "2026-11-21 09:00:00" }],
	]);
	const pedidos = [];
	return {
		pedidos,
		datos,
		async pedir(ruta, o = {}) {
			pedidos.push(`${o.method ?? "GET"} ${ruta}${o.body ? " " + JSON.stringify(o.body) : ""}`);
			if (ruta.startsWith("/project/current")) return { project: "26_11_N01 Prueba", project_source: "config" };
			if (ruta.startsWith("/observations?")) return [...datos.values()].reverse();
			if (ruta.startsWith("/search?")) return [{ ...datos.get(7), rank: -1.2 }];
			const id = Number(/\/observations\/(\d+)/.exec(ruta)?.[1]);
			if ((o.method === "PATCH" || o.method === "DELETE") && !ruta.includes("expected_project=26_11_N01%20Prueba")) throw new Error("expected_project must be a valid non-empty project name");
			if (o.method === "PATCH") {
				if (fallarPatch) throw new Error("motor caído");
				datos.set(id, { ...datos.get(id), content: o.body.content, updated_at: "2026-11-26 18:00:00" });
				return datos.get(id);
			}
			if (o.method === "DELETE") {
				datos.delete(id);
				return { id, status: "deleted", hard_delete: false };
			}
			return datos.get(id) ?? null;
		},
	};
}

test("leer: el proyecto, los recientes (el último primero), buscar y ver uno", async () => {
	const m = motorFalso();
	const proyecto = await proyectoDeMemoria(m, "E:\\Proyectos\\26_11_N01 Prueba\\1 Principal");
	assert.equal(proyecto, "26_11_N01 Prueba");
	assert.match(m.pedidos[0], /cwd=E%3A%5CProyectos/, "la carpeta va en el pedido");
	const r = await recuerdosRecientes(m, proyecto);
	assert.deepEqual(r.map((x) => x.titulo), ["Horario", "Precio del arroz"]);
	assert.match(m.pedidos.at(-1), /project=26_11_N01%20Prueba&limit=50/);
	const b = await buscarRecuerdos(m, proyecto, "arroz");
	assert.equal(b[0].contenido, "4.50 el kilo", "la búsqueda trae el recuerdo completo");
	assert.equal((await verRecuerdo(m, 8)).tipo, "manual");
	assert.equal(await verRecuerdo(m, 99), undefined);
});

test("corregir guarda la versión anterior y volver la repone", async () => {
	const carpeta = mkdtempSync(join(tmpdir(), "nzc-memoria-"));
	try {
		const m = motorFalso();
		const r = await verRecuerdo(m, 7);
		await corregirRecuerdo(m, carpeta, r, "4.80 el kilo", new Date("2026-11-26T18:00:00Z"));
		assert.equal(m.datos.get(7).content, "4.80 el kilo");
		assert.equal(m.pedidos.at(-1), 'PATCH /observations/7?expected_project=26_11_N01%20Prueba {"content":"4.80 el kilo"}');
		const v = ultimaVersion(carpeta, 7);
		assert.equal(v.antes, "4.50 el kilo");
		assert.equal(v.despues, "4.80 el kilo");
		assert.match(recuerdoEnMarkdown(await verRecuerdo(m, 7), v), /Versión anterior[\s\S]*4\.50 el kilo/, "el visor muestra la versión anterior");
		assert.equal(await volverAVersionAnterior(m, carpeta, 7), true);
		assert.equal(m.datos.get(7).content, "4.50 el kilo", "volvió el texto anterior");
		assert.equal(ultimaVersion(carpeta, 7), undefined, "esa versión ya se usó");
		assert.equal(await volverAVersionAnterior(m, carpeta, 7), false, "no hay otra para volver");
		const igual = await verRecuerdo(m, 7);
		const antes = m.pedidos.length;
		await corregirRecuerdo(m, carpeta, igual, "  4.50 el kilo  ");
		assert.equal(m.pedidos.length, antes, "sin cambios no se pide nada");
		await assert.rejects(() => corregirRecuerdo(m, carpeta, r, "   "), /no puede quedar vacío/);
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});

test("si el motor no corrige, no queda una versión de más", async () => {
	const carpeta = mkdtempSync(join(tmpdir(), "nzc-memoria-"));
	try {
		const m = motorFalso({ fallarPatch: true });
		await assert.rejects(() => corregirRecuerdo(m, carpeta, { id: 7, proyecto: "26_11_N01 Prueba", titulo: "x", contenido: "a" }, "b"), /motor caído/);
		assert.deepEqual(leerVersiones(carpeta), []);
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});

test("leer: otro error del motor se sigue mostrando como error", async () => {
	const caido = { pedir: async () => Promise.reject(Object.assign(new Error("database is locked"), { status: 500, data: { error: "database is locked" } })) };
	await assert.rejects(() => recuerdosRecientes(caido, "tienda"), /database is locked/);
	await assert.rejects(() => buscarRecuerdos(caido, "tienda", "arroz"), /database is locked/);
});

const MOTOR_REAL = join(import.meta.dirname, "..", "memoriam", "dist", process.platform === "win32" ? "memoriam.exe" : "memoriam");

test("con el motor real de Memoriam (base de prueba): leer, buscar, corregir, volver y olvidar", { skip: !existsSync(MOTOR_REAL) && "Memoriam no está compilada" }, async () => {
	const carpeta = mkdtempSync(join(tmpdir(), "nzc-memoria-real-"));
	const env = { ...process.env, ENGRAM_DATA_DIR: join(carpeta, "base") };
	for (const k of ["ENGRAM_URL", "ENGRAM_TOKEN", "ENGRAM_PORT"]) delete env[k];
	execFileSync(MOTOR_REAL, ["save", "Precio del arroz", "4.50 el kilo", "--type", "decision", "--project", "tienda-prueba"], { env, stdio: "ignore" });
	execFileSync(MOTOR_REAL, ["save", "Horario de atención", "de 8 a 20", "--project", "tienda-prueba"], { env, stdio: "ignore" });
	const puerto = 7900 + Math.floor(Math.random() * 90);
	const servidor = spawn(MOTOR_REAL, ["serve", String(puerto)], { env, stdio: "ignore", windowsHide: true });
	const motor = {
		async pedir(ruta, o = {}) {
			const r = await fetch(`http://127.0.0.1:${puerto}${ruta}`, { method: o.method ?? "GET", headers: o.body ? { "Content-Type": "application/json" } : {}, body: o.body ? JSON.stringify(o.body) : undefined });
			const datos = r.status === 204 ? null : await r.json();
			if (!r.ok) throw Object.assign(new Error(datos?.error ?? `HTTP ${r.status}`), { status: r.status, data: datos });
			return datos;
		},
	};
	try {
		for (let i = 0; i < 50; i++) {
			const lista = await fetch(`http://127.0.0.1:${puerto}/health`).then((r) => r.ok, () => false);
			if (lista) break;
			await new Promise((r) => setTimeout(r, 200));
		}
		const recientes = await recuerdosRecientes(motor, "tienda-prueba");
		assert.deepEqual(recientes.map((r) => r.titulo).sort(), ["Horario de atención", "Precio del arroz"]);
		const [arroz] = await buscarRecuerdos(motor, "tienda-prueba", "arroz");
		assert.equal(arroz.contenido, "4.50 el kilo");
		assert.equal(arroz.proyecto, "tienda-prueba");
		await corregirRecuerdo(motor, carpeta, arroz, "4.80 el kilo");
		assert.equal((await verRecuerdo(motor, arroz.id)).contenido, "4.80 el kilo", "el motor aceptó la corrección");
		assert.equal(await volverAVersionAnterior(motor, carpeta, arroz.id), true);
		assert.equal((await verRecuerdo(motor, arroz.id)).contenido, "4.50 el kilo", "volvió la versión anterior");
		await olvidarRecuerdo(motor, carpeta, arroz);
		assert.deepEqual((await recuerdosRecientes(motor, "tienda-prueba")).map((r) => r.titulo), ["Horario de atención"], "el olvidado ya no aparece");
		assert.deepEqual(await buscarRecuerdos(motor, "tienda-prueba", "arroz"), [], "ni en la búsqueda");
		assert.deepEqual(await recuerdosRecientes(motor, "proyecto-nuevo"), []);
		assert.deepEqual(await buscarRecuerdos(motor, "proyecto-nuevo", "arroz"), []);
	} finally {
		servidor.kill();
		await new Promise((r) => setTimeout(r, 300));
		borrarCarpeta(carpeta, { reintentos: 5, espera: 200 });
	}
});

test("olvidar borra el recuerdo de la base (hard) y quita sus versiones guardadas", async () => {
	const carpeta = mkdtempSync(join(tmpdir(), "nzc-memoria-"));
	try {
		const m = motorFalso();
		await corregirRecuerdo(m, carpeta, await verRecuerdo(m, 8), "de 9 a 21");
		await olvidarRecuerdo(m, carpeta, { id: 8, proyecto: "26_11_N01 Prueba" });
		assert.equal(m.pedidos.at(-1), "DELETE /observations/8?expected_project=26_11_N01%20Prueba&hard=true", "olvidar para siempre lo borra de la base, no solo lo marca");
		assert.equal(m.datos.has(8), false);
		assert.deepEqual(JSON.parse(readFileSync(join(carpeta, "versiones-corregidas.json"), "utf8")), []);
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});

test("al olvidar un recuerdo, la conversación recibe que ya no vale: lo dicho antes en el chat no vuelve a usarse", () => {
	const aviso = avisoDeOlvido({ titulo: "Anotar quién trae la torta del evento", contenido: "La torta la trae el equipo de ventas." });
	assert.match(aviso, /olvidó para siempre/);
	assert.match(aviso, /«Anotar quién trae la torta del evento»/);
	assert.doesNotMatch(aviso, /equipo de ventas/, "solo el título: el contenido del recuerdo no entra como palabra de la persona");
	assert.match(aviso, /aunque aparezca antes en esta conversación/);
	assert.match(aviso, /otros agentes/, "tampoco se pasa a los ayudantes ni a otras sesiones");
	const largo = avisoDeOlvido({ titulo: "T".repeat(500), contenido: "x" });
	assert.ok(largo.length < 400, "un título largo se corta");
});

test("el recuerdo se ve con sus etiquetas y su tipo en español", () => {
	const r = { id: 1, proyecto: "P", tipo: "decision", titulo: "Fecha", contenido: "**What**: el 16 de enero\n**Why**: entran todos\n**Where**: evento.md\n**Learned**: reservar antes", creado: "2026-12-13 10:00:00", actualizado: "2026-12-13 10:00:00" };
	const md = recuerdoEnMarkdown(r);
	assert.match(md, /\*decisión · guardado el/);
	for (const e of ["**Qué**: el 16 de enero", "**Por qué**: entran todos", "**Dónde**: evento.md", "**Aprendido**: reservar antes"]) assert.ok(md.includes(e), e);
	assert.doesNotMatch(md, /What|Why|Where|Learned/);
	assert.equal(etiquetasEnEspanol("**What**: x"), "**Qué**: x");
	assert.equal(etiquetasEnEspanol("**What:** x"), "**Qué:** x", "también con los dos puntos dentro de la negrita");
	assert.equal(etiquetasEnEspanol("What I learned"), "What I learned", "solo las etiquetas al empezar la línea");
	const resumen = "Goal: ordenar\n**Accomplished**: listo\n## Next Steps\nseguir";
	assert.equal(etiquetasEnEspanol(resumen), "Objetivo: ordenar\n**Lo que se hizo**: listo\n## Lo que sigue\nseguir", "el resumen de una sesión también se lee en español");
	assert.equal(etiquetasEnIngles(etiquetasEnEspanol(resumen)), resumen);
	assert.equal(etiquetasEnEspanol("Goal of the day"), "Goal of the day");
});

test("una corrección se guarda con las etiquetas del formato de Memoriam, en inglés, y un tipo raro no rompe la vista", () => {
	assert.equal(etiquetasEnIngles("**Qué**: x\n**Por qué**: y\n**Dónde**: z\n**Aprendido**: w"), "**What**: x\n**Why**: y\n**Where**: z\n**Learned**: w");
	assert.equal(etiquetasEnIngles("Qué bonito"), "Qué bonito", "solo las etiquetas al empezar la línea");
	assert.equal(etiquetasEnIngles(etiquetasEnEspanol("**What**: a\n**Learned**: b")), "**What**: a\n**Learned**: b");
	const md = recuerdoEnMarkdown({ id: 1, proyecto: "P", tipo: "constructor", titulo: "T", contenido: "c", creado: "2026-12-13 10:00:00", actualizado: "2026-12-13 10:00:00" });
	assert.match(md, /^\*constructor · guardado el/m);
});

test("al corregir un recuerdo escrito en español, sus propias palabras no se traducen", () => {
	const original = "Objetivo: enviar el pedido\nCantidad: 3";
	assert.equal(etiquetasEnIngles("Objetivo: enviar el pedido\nCantidad: 4", original), "Objetivo: enviar el pedido\nCantidad: 4");
	assert.equal(etiquetasEnIngles("**Qué**: y", "**Qué**: x"), "**Qué**: y");
	assert.equal(etiquetasEnIngles("Objetivo: ordenar bien\n**Qué**: y", "Goal: ordenar\n**What**: x"), "Goal: ordenar bien\n**What**: y");
});

test("en un recuerdo que mezcla los dos idiomas, lo que ya estaba en español se queda como estaba", () => {
	const original = "**What**: el salón\n**Qué**: nota de la persona\nGoal: ordenar\nObjetivo: suyo";
	assert.equal(etiquetasEnIngles(etiquetasEnEspanol(original), original), original);
	assert.equal(etiquetasEnIngles("**Qué**: la terraza\n**Qué**: nota de la persona\nObjetivo: ordenar\nObjetivo: suyo", original), "**What**: la terraza\n**Qué**: nota de la persona\nGoal: ordenar\nObjetivo: suyo");
});
