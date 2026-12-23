import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { anotarUbicacion, carpetaDelProyectoDe, claveDeConversaciones, detectarMudanza, memoriaDelProyectoActiva, ramaReubicada, repararMudanza } from "../lib/mudanza.ts";
import { rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function conversacion(carpetaPi, cwd, id, extra = {}) {
	const dir = join(carpetaPi, "sessions", claveDeConversaciones(cwd));
	mkdirSync(dir, { recursive: true });
	const archivo = join(dir, `2026-11-26T10-00-00-000Z_${id}.jsonl`);
	const lineas = [
		{ type: "session", version: 3, id, timestamp: "2026-11-26T10:00:00.000Z", cwd, ...extra },
		{ type: "message", id: "a1", parentId: null, timestamp: "2026-11-26T10:00:01.000Z", message: { role: "user", content: [{ type: "text", text: `hola desde ${id}` }], timestamp: 1 } },
		{ type: "message", id: "a2", parentId: "a1", timestamp: "2026-11-26T10:00:02.000Z", message: { role: "assistant", content: [{ type: "text", text: "listo" }], api: "x", provider: "x", model: "x", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: "stop", timestamp: 2 } },
	];
	writeFileSync(archivo, lineas.map((l) => JSON.stringify(l)).join("\n") + "\n");
	return archivo;
}
const cabecera = (archivo) => JSON.parse(readFileSync(archivo, "utf8").split("\n")[0]);
const archivosEn = (carpetaPi, cwd) => {
	const dir = join(carpetaPi, "sessions", claveDeConversaciones(cwd));
	return existsSync(dir) ? readdirSync(dir).map((n) => join(dir, n)) : [];
};

function armar() {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-mudanza-"));
	const carpetaPi = join(raiz, "agente");
	const viejo = join(raiz, "E", "Proyectos", "26_11_N01 Prueba");
	const parte = join(viejo, "1 Principal");
	mkdirSync(parte, { recursive: true });
	writeFileSync(join(viejo, "proyecto.json"), JSON.stringify({ nombre: "26_11_N01 Prueba", codigo: "26_11_N01", creado: 1 }));
	anotarUbicacion(viejo);
	git(parte, "init", "-q", "-b", "main");
	writeFileSync(join(parte, "precios.md"), "arroz 4.50\n");
	git(parte, "add", "-A");
	git(parte, "commit", "-q", "-m", "inicio");
	const rama = join(parte, "worktrees", "Precios");
	git(parte, "worktree", "add", "-q", "-b", "proposito-precios", rama);
	mkdirSync(join(viejo, ".propositos", "precios"), { recursive: true });
	writeFileSync(join(viejo, ".propositos", "precios", "proposito.json"), JSON.stringify({ nombre: "Precios", estado: "en_proceso", creado: 1, actualizado: 2, historial: [{ estado: "en_proceso", hora: 2, desde: rama }], parte }));
	const enParte = conversacion(carpetaPi, parte, "c-parte");
	conversacion(carpetaPi, rama, "c-rama", { parentSession: enParte });
	conversacion(carpetaPi, join(raiz, "E", "Proyectos", "26_11_N01 Prueba2", "1 Principal"), "c-otro");
	return { raiz, carpetaPi, viejo };
}
const registros = [];
const registrar = (c) => {
	registros.push(c);
	return "espacio-de-prueba";
};

test("propósitos: se guardan con la parte y el historial relativos y se leen completos", () => {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-relativos-"));
	try {
		const casa = join(raiz, "casa");
		mkdirSync(casa);
		const espacio = join(raiz, "espacio");
		const proyecto = join(espacio, "26_11_N02 Rel");
		const parte = join(proyecto, "1 Principal");
		mkdirSync(parte, { recursive: true });
		writeFileSync(join(proyecto, "proyecto.json"), JSON.stringify({ nombre: "26_11_N02 Rel", creado: 1 }));
		git(parte, "init", "-q", "-b", "main");
		writeFileSync(join(parte, "a.txt"), "x");
		git(parte, "add", "-A");
		git(parte, "commit", "-q", "-m", "inicio");
		const P = pathToFileURL(join(import.meta.dirname, "..", "lib", "proyectos.ts")).href;
		const guion = `const P = await import(${JSON.stringify(P)});
const c = P.listarProyectos()[0];
const { proposito } = P.crearProposito(c, "Lista de precios");
P.cambiarEstado(proposito, "en_proceso", undefined, ${JSON.stringify(parte)});
const leido = P.listarPropositos(c)[0];
console.log(JSON.stringify({ desde: leido.historial.at(-1).desde }));`;
		const env = { ...process.env, USERPROFILE: casa, HOME: casa, OA_PROYECTOS: espacio, GIT_AUTHOR_NAME: "P", GIT_AUTHOR_EMAIL: "p@l", GIT_COMMITTER_NAME: "P", GIT_COMMITTER_EMAIL: "p@l" };
		const salida = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "--no-warnings", "-e", guion], { env, encoding: "utf8" }).trim().split("\n").at(-1));
		assert.equal(salida.desde, parte, "en memoria, la carpeta completa");
		const guardado = JSON.parse(readFileSync(join(proyecto, ".propositos", "lista-de-precios", "proposito.json"), "utf8"));
		assert.equal(guardado.historial.at(-1).desde, "1 Principal", "en el archivo, relativa al proyecto");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("memoria: la conversación usa la base del proyecto solo si su carpeta de datos es la de 0_Memoria del proyecto", () => {
	const carpeta = join(tmpdir(), "Espacio", "26_12_N01 Cliente");
	assert.equal(memoriaDelProyectoActiva(carpeta, join(carpeta, "0_Memoria", ".memoria")), true);
	assert.equal(memoriaDelProyectoActiva(carpeta, join(carpeta.toUpperCase(), "0_Memoria", ".memoria")), process.platform !== "win32" ? false : true, "en Windows, sin distinguir mayúsculas");
	assert.equal(memoriaDelProyectoActiva(carpeta, undefined), false, "sin carpeta de datos, es la memoria general");
	assert.equal(memoriaDelProyectoActiva(carpeta, join(tmpdir(), "casa", ".engram")), false, "otra carpeta de datos");
	assert.equal(memoriaDelProyectoActiva(carpeta, join(tmpdir(), "Viejo", "26_12_N01 Cliente", "0_Memoria", ".memoria")), false, "la base del lugar anterior no es la del proyecto movido");
});

test("ubicación: se anota en la ficha y una apertura en otro lugar es mudanza (movido o copiado)", () => {
	const { raiz, viejo } = armar();
	try {
		assert.equal(detectarMudanza(viejo), undefined, "en su lugar, sin mudanza");
		assert.equal(carpetaDelProyectoDe(join(viejo, "1 Principal", "worktrees", "Precios")), viejo, "desde una rama se llega a la ficha");
		const copia = join(raiz, "D", "copia", "26_11_N01 Prueba");
		mkdirSync(join(raiz, "D", "copia"), { recursive: true });
		cpSync(viejo, copia, { recursive: true });
		assert.deepEqual(detectarMudanza(copia), { anterior: viejo, copia: true });
		borrar(copia, { carpeta: true });
		const nuevo = join(raiz, "D", "movido", "26_11_N01 Prueba");
		mkdirSync(join(raiz, "D", "movido"), { recursive: true });
		renameSync(viejo, nuevo);
		assert.deepEqual(detectarMudanza(nuevo), { anterior: viejo, copia: false });
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("movido: conversaciones al lugar nuevo con respaldo, rama reparada, propósito relativo, espacio y ubicación", () => {
	const { raiz, carpetaPi, viejo } = armar();
	try {
		const nuevo = join(raiz, "D", "Clientes", "26_11_N01 Prueba");
		mkdirSync(join(raiz, "D", "Clientes"), { recursive: true });
		renameSync(viejo, nuevo);
		const parte = join(nuevo, "1 Principal");
		const rama = join(parte, "worktrees", "Precios");
		assert.throws(() => git(rama, "status", "--short"), "antes de reparar, la rama está rota");
		registros.length = 0;
		const r = repararMudanza(nuevo, detectarMudanza(nuevo), carpetaPi, { registrar });
		assert.deepEqual(r.fallas, []);
		assert.equal(r.conversaciones, 2, "las dos del proyecto; la del proyecto de nombre parecido no");
		assert.equal(r.ramas, 1);
		assert.equal(r.propositos, 1);
		assert.equal(r.espacio, "espacio-de-prueba");
		assert.deepEqual(registros, [nuevo]);
		const [enParte] = archivosEn(carpetaPi, parte);
		const [enRama] = archivosEn(carpetaPi, rama);
		assert.equal(cabecera(enParte).cwd, parte);
		assert.equal(cabecera(enRama).cwd, rama);
		assert.equal(cabecera(enRama).parentSession, enParte, "la ramificada apunta a su madre en el lugar nuevo");
		assert.match(readFileSync(enParte, "utf8"), /hola desde c-parte/, "los mensajes siguen");
		assert.equal(archivosEn(carpetaPi, join(viejo, "1 Principal")).length, 0, "nada queda en el lugar viejo");
		assert.equal(archivosEn(carpetaPi, join(raiz, "E", "Proyectos", "26_11_N01 Prueba2", "1 Principal")).length, 1, "el otro proyecto no se toca");
		assert.ok(r.respaldo && readdirSync(r.respaldo).length === 2, "copia de seguridad de las dos carpetas movidas");
		assert.equal(git(rama, "status", "--short"), "", "la rama funciona");
		assert.match(git(parte, "worktree", "list"), /worktrees\/Precios/);
		const p = JSON.parse(readFileSync(join(nuevo, ".propositos", "precios", "proposito.json"), "utf8"));
		assert.equal(p.parte, "1 Principal");
		assert.equal(p.historial[0].desde, "1 Principal/worktrees/Precios");
		assert.equal(detectarMudanza(nuevo), undefined, "la ficha anota la ubicación nueva");
		const P = pathToFileURL(join(import.meta.dirname, "..", "lib", "proyectos.ts")).href;
		const guion = `const P = await import(${JSON.stringify(P)}); const c = P.listarProyectos()[0]; const p = P.listarPropositos(c)[0]; console.log(JSON.stringify({ parte: P.parteDeProposito(p) }));`;
		const env = { ...process.env, USERPROFILE: raiz, HOME: raiz, OA_PROYECTOS: join(raiz, "D", "Clientes") };
		const visto = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "--no-warnings", "-e", guion], { env, encoding: "utf8" }).trim().split("\n").at(-1));
		assert.equal(visto.parte, parte);
		const otra = repararMudanza(nuevo, { anterior: viejo, copia: false }, carpetaPi, { registrar: () => undefined });
		assert.equal(otra.conversaciones, 0, "repetir no duplica nada");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("conversación retomada en una rama tras mover: la rama se encuentra en su carpeta nueva", () => {
	const { raiz, carpetaPi, viejo } = armar();
	try {
		const nuevo = join(raiz, "D", "Clientes", "26_11_N01 Prueba");
		mkdirSync(join(raiz, "D", "Clientes"), { recursive: true });
		renameSync(viejo, nuevo);
		repararMudanza(nuevo, detectarMudanza(nuevo), carpetaPi, { registrar: () => undefined });
		const guardada = { nombre: "proposito-precios", carpeta: join(viejo, "1 Principal", "worktrees", "Precios"), padre: 7 };
		const ramaNueva = join(nuevo, "1 Principal", "worktrees", "Precios");
		const [conversacionEnRama] = archivosEn(carpetaPi, ramaNueva);
		assert.equal(cabecera(conversacionEnRama).cwd, ramaNueva, "Pi la abre en la carpeta nueva de la rama");
		const r = ramaReubicada(guardada, ramaNueva);
		assert.equal(r?.carpeta.toLowerCase(), ramaNueva.toLowerCase(), "la rama sigue, en su carpeta nueva");
		assert.equal(r?.nombre, "proposito-precios");
		assert.equal(r?.padre, 7, "lo demás que guardó la conversación se conserva");
		assert.equal(ramaReubicada({ ...guardada, nombre: "otra-rama" }, ramaNueva), undefined, "otra rama en esa carpeta: no se toma");
		assert.equal(ramaReubicada(guardada, join(nuevo, "1 Principal")), undefined, "abierta en la carpeta principal: no es la rama");
		assert.equal(ramaReubicada(guardada, join(raiz, "no-existe")), undefined, "sin carpeta: no se sabe dónde está");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("copiado: la copia recibe las conversaciones y el original queda igual", () => {
	const { raiz, carpetaPi, viejo } = armar();
	try {
		const copia = join(raiz, "D", "copia", "26_11_N01 Prueba");
		mkdirSync(join(raiz, "D", "copia"), { recursive: true });
		cpSync(viejo, copia, { recursive: true });
		const r = repararMudanza(copia, detectarMudanza(copia), carpetaPi, { registrar: () => undefined });
		assert.deepEqual(r.fallas, []);
		assert.equal(r.conversaciones, 2);
		assert.equal(r.respaldo, undefined, "al copiar no se toca el original: no hace falta respaldo");
		assert.equal(archivosEn(carpetaPi, join(viejo, "1 Principal")).length, 1, "el original conserva la suya");
		assert.equal(cabecera(archivosEn(carpetaPi, join(viejo, "1 Principal"))[0]).cwd, join(viejo, "1 Principal"));
		assert.equal(cabecera(archivosEn(carpetaPi, join(copia, "1 Principal"))[0]).cwd, join(copia, "1 Principal"));
		assert.equal(git(join(copia, "1 Principal", "worktrees", "Precios"), "rev-parse", "--show-toplevel").replace(/\//g, "\\").toLowerCase(), join(copia, "1 Principal", "worktrees", "Precios").toLowerCase(), "la rama de la copia es de la copia");
		assert.equal(git(join(viejo, "1 Principal", "worktrees", "Precios"), "status", "--short"), "", "la rama del original sigue funcionando");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("Pi encuentra las conversaciones en el lugar nuevo y las abre ahí", { skip: !rutaDePi() && "Pi no está instalado" }, () => {
	const { raiz, carpetaPi, viejo } = armar();
	try {
		const nuevo = join(raiz, "D", "Clientes", "26_11_N01 Prueba");
		mkdirSync(join(raiz, "D", "Clientes"), { recursive: true });
		renameSync(viejo, nuevo);
		repararMudanza(nuevo, detectarMudanza(nuevo), carpetaPi, { registrar: () => undefined });
		const indice = pathToFileURL(join(rutaDePi(), "..", "..", "index.js")).href;
		const parte = join(nuevo, "1 Principal");
		const guion = `const { SessionManager } = await import(${JSON.stringify(indice)});
const lista = await SessionManager.list(${JSON.stringify(parte)});
const abierta = SessionManager.open(lista[0].path);
console.log(JSON.stringify({ n: lista.length, mensajes: lista[0].messageCount, cwd: abierta.getCwd() }));`;
		const salida = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "--no-warnings", "-e", guion], { env: { ...process.env, PI_CODING_AGENT_DIR: carpetaPi }, encoding: "utf8" }).trim().split("\n").at(-1));
		assert.deepEqual(salida, { n: 1, mensajes: 2, cwd: parte });
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("el espacio se registra en la lista del equipo solo si falta (carpeta personal de prueba)", () => {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-espacio-"));
	try {
		const casa = join(raiz, "casa");
		const proyecto = join(raiz, "nuevo-espacio", "26_11_N03 X");
		mkdirSync(casa);
		mkdirSync(proyecto, { recursive: true });
		const M = pathToFileURL(join(import.meta.dirname, "..", "lib", "mudanza.ts")).href;
		const E = pathToFileURL(join(import.meta.dirname, "..", "lib", "espacios-lista.ts")).href;
		const guion = `const M = await import(${JSON.stringify(M)}); const E = await import(${JSON.stringify(E)});
const a = M.registrarEspacioSiFalta(${JSON.stringify(proyecto)}); const b = M.registrarEspacioSiFalta(${JSON.stringify(proyecto)});
console.log(JSON.stringify({ a, b, lista: E.espaciosDeProyectos() }));`;
		const env = { ...process.env, USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "" };
		const s = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "--no-warnings", "-e", guion], { env, encoding: "utf8" }).trim().split("\n").at(-1));
		assert.equal(s.a, join(raiz, "nuevo-espacio"));
		assert.equal(s.b, undefined, "la segunda vez ya estaba");
		assert.deepEqual(s.lista, [join(raiz, "nuevo-espacio")]);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("un modular traído dentro de otra carpeta Modular registra la carpeta de arriba como espacio, no Modular", () => {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-espacio-"));
	try {
		const casa = join(raiz, "casa");
		const proyecto = join(raiz, "Otros proyectos", "Modular", "26_11_N03 X");
		mkdirSync(casa);
		mkdirSync(proyecto, { recursive: true });
		const M = pathToFileURL(join(import.meta.dirname, "..", "lib", "mudanza.ts")).href;
		const E = pathToFileURL(join(import.meta.dirname, "..", "lib", "espacios-lista.ts")).href;
		const guion = `const M = await import(${JSON.stringify(M)}); const E = await import(${JSON.stringify(E)});
const a = M.registrarEspacioSiFalta(${JSON.stringify(proyecto)}); const b = M.registrarEspacioSiFalta(${JSON.stringify(proyecto)});
console.log(JSON.stringify({ a, b, lista: E.espaciosDeProyectos() }));`;
		const env = { ...process.env, USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "" };
		const s = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "--no-warnings", "-e", guion], { env, encoding: "utf8" }).trim().split("\n").at(-1));
		assert.equal(s.a, join(raiz, "Otros proyectos"));
		assert.equal(s.b, undefined, "la segunda vez ya estaba");
		assert.deepEqual(s.lista, [join(raiz, "Otros proyectos")]);
		assert.ok(!existsSync(join(raiz, "Otros proyectos", "Modular", "Monolítico")), "no crea subcarpetas dentro de Modular");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});
