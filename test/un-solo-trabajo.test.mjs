import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const lib = (n) => JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "lib", n)).href);
const MEMORIA = JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "memoriam", "pi", "capa", "memoria.ts")).href);
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();

function enCasa(casa, codigo, extra = {}) {
	const guion = `const E = await import(${lib("alta-en-sitio.ts")}); const P = await import(${lib("proyectos.ts")}); const U = await import(${lib("mudanza.ts")}); const M = await import(${MEMORIA}); ${codigo}`;
	const salida = execFileSync(process.execPath, ["--input-type=module", "-e", guion], { env: { ...process.env, USERPROFILE: casa, HOME: casa, GIT_AUTHOR_NAME: "P", GIT_AUTHOR_EMAIL: "p@l", GIT_COMMITTER_NAME: "P", GIT_COMMITTER_EMAIL: "p@l", ...extra }, encoding: "utf8" }).trim();
	const ultima = salida.split("\n").pop();
	return ultima ? JSON.parse(ultima) : undefined;
}

const nuevaCasa = () => {
	const casa = mkdtempSync(join(tmpdir(), "solo-"));
	mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
	return casa;
};
const espacios = (casa) => JSON.parse(readFileSync(join(casa, ".organizacion-agentica", "espacios.json"), "utf8"));

test("desde la carpeta de proyectos: un proyecto Monolítico nuevo nace en su lugar, y ahí mismo no se ofrece Git", () => {
	const casa = nuevaCasa();
	try {
		const espacio = join(casa, "Proyectos");
		mkdirSync(espacio, { recursive: true });
		writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));
		const pedir = (n) => `await E.darDeAltaMonolitico({ nombre: ${JSON.stringify(n)}, espacio: ${JSON.stringify(espacio)} }).then((a) => a, (e) => ({ error: e.message }))`;
		const r = enCasa(casa, `const G = await import(${lib("puntos.ts")}); const uno = ${pedir("Club de lectura")}; const dos = ${pedir("Club de lectura")}; console.log(JSON.stringify({ uno, dos, enProyectos: G.motivoNoApto(${JSON.stringify(espacio)}), enModular: G.motivoNoApto(${JSON.stringify(join(espacio, "Modular"))}), nombres: P.listarProyectos().map((c) => c.nombre) }))`);
		const carpeta = join(espacio, "Monolítico", "Club de lectura");
		assert.equal(r.uno.carpetaProyecto, carpeta);
		assert.equal(git(carpeta, "log", "--format=%s"), "Inicio del proyecto");
		assert.ok(existsSync(join(carpeta, "0_Memoria", ".git")));
		assert.match(r.dos.error, /Ya hay una carpeta "Club de lectura" en Monolítico/, "no pisa uno que ya existe");
		assert.deepEqual(r.nombres, ["Club de lectura"]);
		assert.match(r.enProyectos, /carpeta de proyectos/);
		assert.match(r.enModular, /carpeta de proyectos/);
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("alta en el sitio: la carpeta abierta es el proyecto, con su Git, su 0_Memoria con su propio Git y su lugar en la lista", () => {
	const casa = nuevaCasa();
	try {
		const carpeta = join(casa, "Trabajos", "prueba");
		mkdirSync(carpeta, { recursive: true });
		const alta = enCasa(casa, `console.log(JSON.stringify(await E.darDeAltaEnSitio(${JSON.stringify(carpeta)}, new Date(2026, 11, 1, 10, 0))))`);
		assert.deepEqual(alta, { carpetaProyecto: carpeta, parte: carpeta, id: "prueba", teniaTrabajo: false }, "una carpeta vacía no tenía trabajo");
		const ficha = JSON.parse(readFileSync(join(carpeta, "proyecto.json"), "utf8"));
		assert.equal(ficha.nombre, "prueba", "la carpeta conserva su nombre y la ficha lo usa");
		assert.equal(ficha.modo, "unico");
		assert.equal(git(carpeta, "branch", "--show-current"), "main");
		assert.equal(git(carpeta, "log", "--format=%s"), "Inicio del proyecto");
		assert.equal(git(carpeta, "status", "--short"), "", "todo quedó guardado o ignorado");
		const guardados = git(carpeta, "ls-files").split("\n");
		for (const f of [".gitignore", "AGENTS.md", ".engram/config.json"]) assert.ok(guardados.includes(f), f);
		assert.ok(!guardados.includes("CLAUDE.md"), "solo AGENTS.md");
		assert.ok(!guardados.some((f) => f === "proyecto.json" || f.startsWith("0_Memoria")), "la ficha y 0_Memoria no entran al Git de la carpeta");
		assert.match(readFileSync(join(carpeta, "AGENTS.md"), "utf8"), /^# prueba\n\nProyecto de un solo trabajo/);
		const memoria = join(carpeta, "0_Memoria");
		assert.ok(existsSync(join(memoria, ".git")), "0_Memoria tiene su propio Git");
		assert.ok(existsSync(join(memoria, "wiki", "index.md")));
		assert.equal(git(memoria, "log", "--format=%s"), "Inicio del proyecto");
		const lista = espacios(casa);
		assert.deepEqual(lista.trabajos, [carpeta]);
		assert.deepEqual(lista.proyectos ?? [], [], "no se suma ningún espacio de proyectos");
		const visto = enCasa(casa, `const c = P.listarProyectos()[0]; const sub = ${JSON.stringify(join(carpeta, "notas", "sesion 3"))}; (await import("node:fs")).mkdirSync(sub, { recursive: true }); console.log(JSON.stringify({ c, partes: P.partesDe(c), datos: M.destinoMemoria(sub).datos, parteSub: await P.parteDeCarpeta(c, sub), parteMemoria: await P.parteDeCarpeta(c, ${JSON.stringify(memoria)}), deCarpeta: P.proyectoDeCarpeta(sub)?.nombre }))`);
		assert.equal(visto.c.modo, "unico");
		assert.equal(visto.c.carpeta, carpeta);
		assert.deepEqual(visto.partes, [memoria, carpeta], "0_Memoria primero, después la carpeta");
		assert.equal(visto.datos, join(memoria, ".memoria"));
		assert.equal(visto.parteSub.toLowerCase(), carpeta.toLowerCase(), "cualquier subcarpeta es parte de la carpeta misma");
		assert.equal(visto.parteMemoria.toLowerCase(), memoria.toLowerCase());
		assert.equal(visto.deCarpeta, "prueba");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("no se da de alta en el sitio: la carpeta personal, una carpeta dentro de otro Git ni una que ya es un proyecto", () => {
	const casa = nuevaCasa();
	try {
		const motivo = (c) => enCasa(casa, `console.log(JSON.stringify(await E.motivoParaNoSerTrabajo(${JSON.stringify(c)}) ?? null))`);
		assert.match(motivo(casa), /carpeta personal/);
		const repo = join(casa, "repo");
		mkdirSync(join(repo, "adentro"), { recursive: true });
		git(repo, "init", "-q", "-b", "main");
		assert.match(motivo(join(repo, "adentro")), /dentro de otro repositorio/);
		git(join(repo, "adentro"), "init", "-q", "-b", "main");
		assert.match(motivo(repo), /contiene otros proyectos con Git/, "una carpeta con Git que guarda otro repositorio adentro tampoco");
		const carpeta = join(casa, "prueba");
		mkdirSync(join(carpeta, "sub"), { recursive: true });
		enCasa(casa, `await E.darDeAltaEnSitio(${JSON.stringify(carpeta)}); console.log("null")`);
		assert.match(motivo(carpeta), /ya es un proyecto/);
		assert.match(motivo(join(carpeta, "sub")), /ya es un proyecto|dentro de otro repositorio/);
		assert.equal(motivo(join(casa, "libre")), "la carpeta no existe");
		mkdirSync(join(casa, "libre"));
		assert.equal(motivo(join(casa, "libre")), null, "una carpeta libre sí puede");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("una carpeta que ya tenía Git y archivos: se respeta su historial y lo nuevo queda como cambios", () => {
	const casa = nuevaCasa();
	try {
		const carpeta = join(casa, "mi-codigo");
		mkdirSync(carpeta);
		writeFileSync(join(carpeta, "programa.js"), "console.log(1);\n");
		git(carpeta, "init", "-q", "-b", "main");
		git(carpeta, "add", "-A");
		execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "commit", "-q", "-m", "Mío"], { cwd: carpeta });
		const alta = enCasa(casa, `console.log(JSON.stringify(await E.darDeAltaEnSitio(${JSON.stringify(carpeta)})))`);
		assert.equal(alta.teniaTrabajo, true, "ya tenía trabajo: el agente puede leerlo y dejar su mapa");
		assert.equal(git(carpeta, "log", "--format=%s"), "Mío", "no se agrega ningún guardado");
		assert.equal(readFileSync(join(carpeta, "programa.js"), "utf8"), "console.log(1);\n");
		const cambios = git(carpeta, "status", "--short");
		assert.match(cambios, /\.gitignore/);
		assert.match(cambios, /AGENTS\.md/);
		assert.doesNotMatch(cambios, /proyecto\.json|0_Memoria/, "lo de nzc-shell queda ignorado");
		assert.ok(existsSync(join(carpeta, "0_Memoria", ".git")));
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("una carpeta con Git de otro usuario de Windows no se da de alta hasta confiar en ella, y no se toca", () => {
	const casa = nuevaCasa();
	try {
		const carpeta = join(casa, "de-otro");
		mkdirSync(carpeta);
		writeFileSync(join(carpeta, "programa.js"), "console.log(1);\n");
		git(carpeta, "init", "-q", "-b", "main");
		git(carpeta, "add", "-A");
		execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "commit", "-q", "-m", "Suyo"], { cwd: carpeta });
		const ajeno = { GIT_TEST_ASSUME_DIFFERENT_OWNER: "1" };
		const r = enCasa(casa, `const m = await E.motivoParaNoSerTrabajo(${JSON.stringify(carpeta)}); let error = ""; try { await E.darDeAltaEnSitio(${JSON.stringify(carpeta)}); } catch (e) { error = e.message; } console.log(JSON.stringify({ m, error }))`, ajeno);
		assert.match(r.m ?? "", /otro usuario de Windows/);
		assert.match(r.error, /otro usuario de Windows/);
		assert.equal(git(carpeta, "log", "--format=%s"), "Suyo", "su historial queda igual");
		assert.equal(git(carpeta, "status", "--short"), "", "no se suma nada");
		assert.ok(!existsSync(join(carpeta, "proyecto.json")) && !existsSync(join(carpeta, "0_Memoria")));
		const confiada = { ...ajeno, GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "safe.directory", GIT_CONFIG_VALUE_0: carpeta.replace(/\\/g, "/") };
		const alta = enCasa(casa, `console.log(JSON.stringify(await E.darDeAltaEnSitio(${JSON.stringify(carpeta)})))`, confiada);
		assert.equal(alta.teniaTrabajo, true);
		assert.equal(git(carpeta, "log", "--format=%s"), "Suyo");
		assert.ok(existsSync(join(carpeta, "proyecto.json")));
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("una carpeta con archivos y sin Git también tenía trabajo", () => {
	const casa = nuevaCasa();
	try {
		const carpeta = join(casa, "Señora Peña");
		mkdirSync(carpeta);
		writeFileSync(join(carpeta, "ventas.xlsx"), "x");
		const alta = enCasa(casa, `console.log(JSON.stringify(await E.darDeAltaEnSitio(${JSON.stringify(carpeta)})))`);
		assert.equal(alta.teniaTrabajo, true);
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("el pedido del mapa: corto, en el cuadro y para dejarlo en la wiki", async () => {
	const { PEDIDO_DE_MAPA } = await import(pathToFileURL(join(import.meta.dirname, "..", "lib", "alta-en-sitio.ts")).href);
	assert.match(PEDIDO_DE_MAPA, /^Lee este proyecto una vez y deja su mapa en la wiki/);
	assert.ok(!PEDIDO_DE_MAPA.includes("\n"), "una sola línea, para el cuadro");
});

test("una rama de un proyecto de un solo trabajo vive en su worktrees y sigue siendo del mismo proyecto", () => {
	const casa = nuevaCasa();
	try {
		const carpeta = join(casa, "prueba");
		mkdirSync(carpeta);
		const r = enCasa(casa, `await E.darDeAltaEnSitio(${JSON.stringify(carpeta)}); const c = P.listarProyectos()[0]; const { proposito } = P.crearProposito(c, "Precios"); const a = await P.abrirRama(${JSON.stringify(carpeta)}, proposito); console.log(JSON.stringify({ rama: a.carpeta, proyecto: P.proyectoDeCarpeta(a.carpeta)?.nombre, parte: await P.parteDeCarpeta(c, a.carpeta), memoria: M.destinoMemoria(a.carpeta).datos }))`);
		assert.equal(r.rama, join(carpeta, "worktrees", "Precios"));
		assert.ok(!existsSync(join(r.rama, "proyecto.json")), "la rama no trae la ficha: no se cree otro proyecto");
		assert.equal(r.proyecto, "prueba");
		assert.equal(r.parte.toLowerCase(), carpeta.toLowerCase());
		assert.equal(r.memoria, join(carpeta, "0_Memoria", ".memoria"), "la rama comparte la memoria del proyecto");
		assert.equal(git(carpeta, "status", "--short"), "", "la carpeta de la rama no cuenta como cambio");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("mudanza: un proyecto de un solo trabajo copiado o movido se anota él mismo en la lista, sin sumar espacios", () => {
	const casa = nuevaCasa();
	try {
		const original = join(casa, "A", "prueba");
		mkdirSync(original, { recursive: true });
		enCasa(casa, `await E.darDeAltaEnSitio(${JSON.stringify(original)}); console.log("null")`);
		const nuevo = join(casa, "B", "prueba");
		cpSync(original, nuevo, { recursive: true });
		borrar(original, { carpeta: true });
		const r = enCasa(casa, `console.log(JSON.stringify({ sumado: U.registrarEspacioSiFalta(${JSON.stringify(nuevo)}) ?? null, mudanza: U.detectarMudanza(${JSON.stringify(nuevo)}) }))`);
		assert.equal(r.sumado, null, "no se anuncia ningún espacio");
		assert.deepEqual(r.mudanza, { anterior: original, copia: false });
		const lista = espacios(casa);
		assert.deepEqual(lista.trabajos, [nuevo], "queda el lugar nuevo y sale el que ya no tiene su ficha");
		assert.deepEqual(lista.proyectos ?? [], []);
	} finally {
		borrar(casa, { carpeta: true });
	}
});
