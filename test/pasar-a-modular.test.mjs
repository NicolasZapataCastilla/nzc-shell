import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { borrar } from "../lib/borrar.ts";
import { claveDeConversaciones } from "../lib/mudanza.ts";
import { enModular, motivoParaNoPasar } from "../lib/pasar-a-modular.ts";

const MOTOR = join(import.meta.dirname, "..", "memoriam", "dist", "memoriam.exe");
const CON_MOTOR = { skip: !existsSync(MOTOR) && "Memoriam no está compilada" };
const FIRMA = { GIT_AUTHOR_NAME: "P", GIT_AUTHOR_EMAIL: "p@l", GIT_COMMITTER_NAME: "P", GIT_COMMITTER_EMAIL: "p@l" };
const lib = (n) => JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "lib", n)).href);
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", env: { ...process.env, ...FIRMA } }).trim();
const json = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

function enCasa(casa, guion) {
	const codigo = `
		const A = await import(${lib("alta-en-sitio.ts")});
		const M = await import(${lib("pasar-a-modular.ts")});
		const P = await import(${lib("proyectos.ts")});
		const D = await import(${lib("../memoriam/pi/capa/memoria.ts")});
		const hacer = async () => { ${guion} };
		let salida;
		try { salida = { bien: (await hacer()) ?? null }; } catch (e) { salida = { error: e.message }; }
		console.log(JSON.stringify(salida));`;
	const texto = execFileSync(process.execPath, ["--input-type=module", "-e", codigo], { env: { ...process.env, ...FIRMA, USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "" }, encoding: "utf8" });
	return JSON.parse(texto.trim().split("\n").pop());
}

function armar(nombre = "Evento de fin de año") {
	const casa = mkdtempSync(join(tmpdir(), "nzc-pasar-"));
	const espacio = join(casa, "Proyectos");
	const origen = join(espacio, "Monolítico", nombre);
	mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
	mkdirSync(join(espacio, "Modular"), { recursive: true });
	mkdirSync(join(origen, "Invitados"), { recursive: true });
	writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));
	writeFileSync(join(origen, "notas.md"), "invitados: 30\n");
	writeFileSync(join(origen, "Invitados", "lista ñandú.md"), "Ana\n");
	return { casa, espacio, origen, agente: join(casa, "agente") };
}

function chat(agente, cwd, id) {
	const dir = join(agente, "sessions", claveDeConversaciones(cwd));
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, `2026-12-21T10-00-00-000Z_${id}.jsonl`), `${JSON.stringify({ type: "session", version: 3, id, timestamp: "2026-12-21T10:00:00.000Z", cwd })}\n{"type":"message","id":"a1"}\n`);
}

const pasar = (x, extra = {}) => `return await M.pasarAModular(${JSON.stringify({ origen: x.origen, espacio: x.espacio, parte: "Organización", carpetaPi: x.agente, ...extra })}, new Date(2026, 11, 22));`;
const foto = (carpeta, fuera = () => false, rel = "") =>
	readdirSync(join(carpeta, rel), { withFileTypes: true }).flatMap((n) => {
		const r = join(rel, n.name);
		if (fuera(r)) return [];
		return n.isDirectory() ? [`${r}/`, ...foto(carpeta, fuera, r)] : [`${r}=${readFileSync(join(carpeta, r)).toString("base64")}`];
	});

test("un monolítico pasa a Modular con todo: archivos, Git, propósitos, wiki, chats y ficha; la carpeta de antes queda igual", () => {
	const x = armar();
	try {
		const listo = enCasa(x.casa, `
			await A.darDeAltaEnSitio(${JSON.stringify(x.origen)});
			const c = P.buscarProyecto("Evento de fin de año");
			const a = P.crearProposito(c, "Presupuesto").proposito;
			P.cambiarEstado(a, "en_proceso", undefined, ${JSON.stringify(x.origen)});
			const b = P.crearProposito(c, "Invitar").proposito;
			P.cambiarEstado(b, "culminado", "30 confirmados", ${JSON.stringify(join(x.origen, "Invitados"))});`);
		assert.equal(listo.error, undefined);
		writeFileSync(join(x.origen, "0_Memoria", "wiki", "mapa.md"), "# Mapa\n");
		writeFileSync(join(x.origen, "sin guardar.md"), "todavía no está en Git\n");
		writeFileSync(join(x.origen, "AGENTS.md"), readFileSync(join(x.origen, "AGENTS.md"), "utf8") + "\nRegla mía: la lista va por apellido.\n");
		chat(x.agente, x.origen, "uno");
		chat(x.agente, join(x.origen, "Invitados"), "dos");
		chat(x.agente, join(x.origen, "0_Memoria"), "tres");
		const guardado = git(x.origen, "rev-parse", "HEAD");
		const antes = foto(x.origen);
		const r = enCasa(x.casa, pasar(x));
		assert.equal(r.error, undefined);
		const proyecto = join(x.espacio, "Modular", "26_12_N01 Evento de fin de año");
		const parte = join(proyecto, "Organización");
		assert.deepEqual({ ...r.bien }, { carpetaProyecto: proyecto, parte, id: "Evento de fin de año", chats: 3 });
		assert.deepEqual(foto(x.origen), antes, "la carpeta de antes no cambia en nada");
		assert.deepEqual(readdirSync(proyecto).sort(), [".propositos", "0_Memoria", "Organización", "proyecto.json"].sort());
		assert.equal(readFileSync(join(parte, "Invitados", "lista ñandú.md"), "utf8"), "Ana\n");
		assert.ok(existsSync(join(parte, "sin guardar.md")), "lo que no estaba en Git también");
		git(parte, "merge-base", "--is-ancestor", guardado, "HEAD");
		assert.ok(existsSync(join(proyecto, "0_Memoria", ".git")) && readFileSync(join(proyecto, "0_Memoria", "wiki", "mapa.md"), "utf8") === "# Mapa\n");
		const ficha = json(join(proyecto, "proyecto.json"));
		assert.equal(ficha.nombre, "Evento de fin de año", "conserva el nombre: con él se guardan sus recuerdos");
		assert.equal(ficha.codigo, "26_12_N01");
		assert.equal(ficha.modo, undefined);
		assert.equal(ficha.ubicacion, proyecto);
		assert.deepEqual(ficha.partes, { Organización: { recibeDe: [] } });
		const instrucciones = readFileSync(join(parte, "AGENTS.md"), "utf8");
		assert.match(instrucciones, /^# Organización · Evento de fin de año/);
		assert.match(instrucciones, /Parte "Organización" de Evento de fin de año/);
		assert.doesNotMatch(instrucciones, /un solo trabajo/);
		assert.match(instrucciones, /Regla mía: la lista va por apellido/);
		for (const [id, cwd] of [["uno", parte], ["dos", join(parte, "Invitados")], ["tres", join(proyecto, "0_Memoria")]]) {
			const dir = join(x.agente, "sessions", claveDeConversaciones(cwd));
			assert.equal(JSON.parse(readFileSync(join(dir, readdirSync(dir)[0]), "utf8").split("\n")[0]).id, id);
		}
		const visto = enCasa(x.casa, `
			const lista = P.listarProyectos();
			const c = P.buscarProyecto("Evento de fin de año");
			return { lista: lista.map((p) => [p.id, p.modo ?? "partes"]), destino: D.destinoMemoria(${JSON.stringify(parte)}), propositos: P.listarPropositos(c).map((p) => [p.nombre, p.estado, p.resultado ?? "", p.historial.map((h) => h.desde ?? "")]) };`).bien;
		assert.deepEqual(visto.lista, [["26_12_N01 Evento de fin de año", "partes"]], "aparece una sola vez, ya con partes");
		assert.equal(visto.destino.datos, join(proyecto, "0_Memoria", ".memoria"));
		assert.equal(visto.destino.proyecto, "Evento de fin de año");
		assert.deepEqual(visto.propositos.sort(), [
			["Invitar", "culminado", "30 confirmados", ["", join(parte, "Invitados")]],
			["Presupuesto", "en_proceso", "", ["", parte]],
		]);
		const espejo = json(join(parte, ".memoriam", "propositos", "presupuesto", "proposito.json"));
		assert.equal(espejo.historial.at(-1).desde, "Organización", "la copia que viaja con el Git dice la ruta nueva");
	} finally {
		borrar(x.casa, { carpeta: true });
	}
});

test("los recuerdos pasan todos aunque Memoriam esté abierta, y se encuentran desde la parte", CON_MOTOR, async () => {
	const x = armar();
	let servidor;
	try {
		enCasa(x.casa, `await A.darDeAltaEnSitio(${JSON.stringify(x.origen)});`);
		const env = { ...process.env, ENGRAM_DATA_DIR: join(x.origen, "0_Memoria", ".memoria") };
		for (const k of ["ENGRAM_URL", "ENGRAM_PORT", "ENGRAM_TOKEN"]) delete env[k];
		const puerto = 7700 + Math.floor(Math.random() * 90);
		servidor = spawn(MOTOR, ["serve", String(puerto)], { env, cwd: x.origen, stdio: "ignore", windowsHide: true });
		const pedir = (ruta, body) => fetch(`http://127.0.0.1:${puerto}${ruta}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
		for (let i = 0; i < 50 && !(await pedir("/health").then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 200));
		for (let i = 1; i <= 25; i++) execFileSync(MOTOR, ["save", `Acuerdo ${i}`, `El proveedor número ${i} trae las sillas`, "--type", "decision"], { env, cwd: x.origen, stdio: "ignore", windowsHide: true });
		assert.ok(existsSync(join(x.origen, "0_Memoria", ".memoria", "engram.db-wal")), "la base está abierta al pasar");
		const r = enCasa(x.casa, pasar(x));
		assert.equal(r.error, undefined);
		const nueva = { ...env, ENGRAM_DATA_DIR: join(r.bien.carpetaProyecto, "0_Memoria", ".memoria") };
		const exportar = (e, cwd, archivo) => {
			execFileSync(MOTOR, ["export", join(x.casa, archivo)], { env: e, cwd, stdio: "ignore", windowsHide: true });
			return json(join(x.casa, archivo)).observations.map((o) => [o.title, o.content, o.project]).sort();
		};
		const viejos = exportar(env, x.origen, "antes.json");
		assert.equal(viejos.length, 25);
		assert.deepEqual(exportar(nueva, r.bien.parte, "despues.json"), viejos);
		assert.match(execFileSync(MOTOR, ["search", "proveedor número 17"], { env: nueva, cwd: r.bien.parte, encoding: "utf8", windowsHide: true }), /Acuerdo 17/, "la búsqueda sin decir el proyecto lo encuentra desde la parte");
	} finally {
		servidor?.kill();
		await new Promise((r) => setTimeout(r, 500));
		borrar(x.casa, { carpeta: true });
	}
});

test("si algo falla a la mitad, se borra solo la copia y el proyecto sigue como estaba", () => {
	const x = armar();
	try {
		enCasa(x.casa, `await A.darDeAltaEnSitio(${JSON.stringify(x.origen)});`);
		mkdirSync(join(x.origen, "0_Memoria", ".memoria"), { recursive: true });
		writeFileSync(join(x.origen, "0_Memoria", ".memoria", "engram.db"), "esto no es una base");
		const antes = foto(x.origen);
		const r = enCasa(x.casa, pasar(x));
		assert.match(r.error, /La memoria no se pudo copiar/);
		assert.deepEqual(readdirSync(join(x.espacio, "Modular")), [], "no queda nada a medias");
		assert.deepEqual(foto(x.origen), antes);
		assert.deepEqual(enCasa(x.casa, `return P.listarProyectos().map((p) => p.modo);`).bien, ["unico"], "sigue siendo un proyecto monolítico");
	} finally {
		borrar(x.casa, { carpeta: true });
	}
});

test("una carpeta con archivos que no es proyecto pasa a ser la primera parte de un proyecto Modular nuevo", () => {
	const x = armar();
	const suelta = join(x.casa, "Escritorio", "Mi tienda");
	try {
		mkdirSync(join(suelta, "Productos"), { recursive: true });
		writeFileSync(join(suelta, "Productos", "precios.csv"), "arroz,4.50\n");
		writeFileSync(join(suelta, ".env"), "CLAVE=secreta\n");
		const r = enCasa(x.casa, pasar({ ...x, origen: suelta }, { nombre: "Tienda de Ana", perfil: "Desarrollo" }));
		assert.equal(r.error, undefined);
		const proyecto = join(x.espacio, "Modular", "26_12_N01 Tienda de Ana");
		assert.equal(r.bien.id, "26_12_N01 Tienda de Ana");
		assert.deepEqual(json(join(proyecto, "proyecto.json")).partes, { Organización: { perfil: "Desarrollo", recibeDe: [] } });
		assert.ok(existsSync(join(proyecto, "0_Memoria", ".git")));
		assert.match(git(r.bien.parte, "ls-files"), /Productos\/precios\.csv/);
		assert.doesNotMatch(git(r.bien.parte, "ls-files"), /\.env/);
		assert.ok(existsSync(join(r.bien.parte, ".env")), "la clave viaja, pero no entra a Git");
		assert.deepEqual(readdirSync(suelta).sort(), [".env", "Productos"], "la de antes no cambia");
	} finally {
		borrar(x.casa, { carpeta: true });
	}
});

test("no se pasa con otra sesión abierta, algo corriendo o versiones paralelas, y dice por qué", () => {
	const x = armar();
	try {
		const nada = { sesiones: [{ pid: 1, numero: 1, carpeta: x.origen }], procesos: [], yo: 1 };
		assert.equal(motivoParaNoPasar(x.origen, nada), undefined, "la propia no cuenta");
		assert.match(motivoParaNoPasar(x.origen, { ...nada, sesiones: [...nada.sesiones, { pid: 2, numero: 2, carpeta: join(x.origen, "Invitados") }] }), /otra sesión abierta/);
		assert.equal(motivoParaNoPasar(x.origen, { ...nada, sesiones: [{ pid: 2, numero: 2, carpeta: `${x.origen} 2` }] }), undefined);
		assert.match(motivoParaNoPasar(x.origen, { ...nada, procesos: [{ nombre: "servidor", carpeta: x.origen }] }), /"servidor" está corriendo/);
		assert.equal(motivoParaNoPasar(x.origen, { ...nada, procesos: [{ nombre: "servidor", carpeta: x.origen, fin: 5 }] }), undefined);
		mkdirSync(join(x.origen, "worktrees", "Presupuesto"), { recursive: true });
		assert.match(motivoParaNoPasar(x.origen, nada), /versiones paralelas/);
		assert.match(enCasa(x.casa, pasar(x)).error, /versiones paralelas/);
		assert.deepEqual(readdirSync(join(x.espacio, "Modular")), []);
		assert.match(enCasa(x.casa, pasar({ ...x, origen: dirname(x.espacio) })).error, /tu carpeta de proyectos está adentro/);
	} finally {
		borrar(x.casa, { carpeta: true });
	}
});

test("se sabe si una carpeta ya está en Modular", () => {
	const e = ["D:\\Proyectos"];
	assert.equal(enModular("D:\\Proyectos\\Modular\\Tienda", e), true);
	assert.equal(enModular("d:\\proyectos\\MODULAR\\Tienda\\sub", e), true);
	assert.equal(enModular("D:\\Proyectos\\Modular", e), false);
	assert.equal(enModular("D:\\Proyectos\\Monolítico\\Tienda", e), false);
});

test("al pasar un proyecto, lo que la persona dejó preparado para guardar sigue preparado", () => {
	const x = armar();
	try {
		assert.equal(enCasa(x.casa, `await A.darDeAltaEnSitio(${JSON.stringify(x.origen)});`).error, undefined);
		writeFileSync(join(x.origen, "notas.md"), "invitados: 45\n");
		git(x.origen, "add", "notas.md");
		writeFileSync(join(x.origen, "notas.md"), "invitados: 30\n");
		const r = enCasa(x.casa, pasar(x));
		assert.equal(r.error, undefined);
		assert.equal(git(r.bien.parte, "show", ":notas.md"), "invitados: 45");
	} finally {
		borrar(x.casa, { carpeta: true });
	}
});

test("al pasar un proyecto con todo guardado, sus instrucciones de parte quedan guardadas también: no deja un cambio que nadie hizo", () => {
	const x = armar();
	try {
		assert.equal(enCasa(x.casa, `await A.darDeAltaEnSitio(${JSON.stringify(x.origen)});`).error, undefined);
		assert.equal(git(x.origen, "status", "--porcelain"), "");
		const r = enCasa(x.casa, pasar(x));
		assert.equal(r.error, undefined);
		assert.match(readFileSync(join(r.bien.parte, "AGENTS.md"), "utf8"), /^# Organización · Evento de fin de año/);
		assert.equal(git(r.bien.parte, "status", "--porcelain"), "");
	} finally {
		borrar(x.casa, { carpeta: true });
	}
});
