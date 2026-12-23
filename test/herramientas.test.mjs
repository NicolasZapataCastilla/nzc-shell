import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { activasCon, juegoDe, leerReparto, lugarDe, propiasRegistradas, repositorioDe } from "../lib/herramientas.ts";
import { completarClaves } from "../config/pi/completar-claves.mjs";

delete process.env.OA_SUBAGENTE;

const RAIZ = fileURLToPath(new URL("..", import.meta.url));

function carpetas() {
	const base = mkdtempSync(join(tmpdir(), "lugares-"));
	const paquete = join(base, "nzc-shell");
	mkdirSync(join(paquete, ".git", "worktrees", "mejora"), { recursive: true });
	const rama = join(base, "nzc-shell-ramas", "mejora");
	mkdirSync(join(rama, "lib"), { recursive: true });
	writeFileSync(join(rama, ".git"), `gitdir: ${join(paquete, ".git", "worktrees", "mejora")}\n`);
	const proyecto = join(base, "Proyectos", "26_11_N01 Ejemplo", "1 Principal", "worktrees", "Precios");
	mkdirSync(proyecto, { recursive: true });
	writeFileSync(join(base, "Proyectos", "26_11_N01 Ejemplo", "proyecto.json"), JSON.stringify({ nombre: "26_11_N01 Ejemplo" }));
	const otra = join(base, "otra", "proyecto");
	mkdirSync(join(otra, ".git"), { recursive: true });
	return { base, paquete, rama, proyecto, otra };
}

test("detecta el lugar: proyecto, nzc-shell (también sus ramas en otra carpeta y Memoriam) y otra", () => {
	const c = carpetas();
	try {
		const entorno = { paquete: c.paquete };
		assert.equal(lugarDe(c.proyecto, entorno), "proyecto");
		assert.equal(lugarDe(c.paquete, entorno), "nzc-shell");
		assert.equal(lugarDe(join(c.rama, "lib"), entorno), "nzc-shell");
		assert.equal(repositorioDe(join(c.rama, "lib")).toLowerCase(), c.paquete.toLowerCase());
		assert.equal(lugarDe(c.otra, entorno), "otra");
		const memoriam = join(c.paquete, "memoriam");
		mkdirSync(join(memoriam, ".git"), { recursive: true });
		mkdirSync(join(memoriam, "pi"));
		assert.equal(lugarDe(join(memoriam, "pi"), entorno), "nzc-shell", "Memoriam, con su propio Git dentro de nzc-shell, cuenta como nzc-shell");
		assert.equal(lugarDe(c.base, { paquete: c.paquete }), "otra");
	} finally {
		borrar(c.base, { carpeta: true });
	}
});

test("el reparto del repositorio es el aprobado: siempre, cada lugar y el modo Plan", () => {
	const r = leerReparto();
	assert.ok(r);
	const siempre = ["read", "bash", "edit", "write", "grep", "find", "ls", "codemode", "tool_search", "avance", "preguntar", "anotar_decision", "aprendido", "ofrecer_guardar", "riesgo", "mem_search", "mem_get_observation", "mem_save", "mem_update", "mem_context", "mem_session_summary"];
	assert.deepEqual(r.siempre, siempre);
	assert.deepEqual(r.lugares.proyecto, ["proyectos", "wiki", "conexiones", "sesiones", "delegar", "segundo_plano", "pruebas"]);
	assert.deepEqual(Object.keys(r.lugares).sort(), ["nzc-shell", "otra", "proyecto"], "solo esos tres lugares");
	assert.deepEqual(r.lugares["nzc-shell"], ["proyectos", "sesiones", "delegar", "segundo_plano", "pruebas"]);
	assert.deepEqual(r.lugares.otra, ["delegar"], "delegar a mano en todo lugar; el agente decide si la usa");
	assert.deepEqual(juegoDe(r, "otra", false), [...siempre, "delegar"]);
	assert.ok(juegoDe(r, "otra", true).includes("presentar_plan"));
	assert.ok(juegoDe(r, "proyecto", false).includes("delegar"));
});

test("un reparto que falta o está mal escrito no se lee, y entonces la extensión enciende todas las propias", () => {
	const dir = mkdtempSync(join(tmpdir(), "reparto-"));
	try {
		writeFileSync(join(dir, "malo.json"), "{ no es json");
		assert.equal(leerReparto(join(dir, "malo.json")), undefined);
		assert.equal(leerReparto(join(dir, "no-existe.json")), undefined);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("las propias salen de las registradas: las diferidas de extensions/ de este paquete, también una nueva sin tocar ninguna lista", () => {
	const paquete = join(tmpdir(), "nzc-shell");
	const de = (...partes) => ({ path: join(paquete, ...partes) });
	const registradas = [
		{ name: "proyectos", exposure: "deferred", sourceInfo: de("extensions", "tablero.ts") },
		{ name: "una_nueva", exposure: "deferred", sourceInfo: de("extensions", "una-nueva.ts") },
		{ name: "read", exposure: "direct", sourceInfo: { path: "<builtin:read>" } },
		{ name: "avance_directo", exposure: "direct", sourceInfo: de("extensions", "tablero.ts") },
		{ name: "mem_doctor", exposure: "deferred", sourceInfo: de("memoriam", "pi", "index.ts") },
		{ name: "web_search", exposure: "deferred", sourceInfo: { path: join(tmpdir(), "npm", "pi-web-access", "index.ts") } },
		{ name: "sin_origen", exposure: "deferred" },
	];
	assert.deepEqual(propiasRegistradas(registradas, paquete), ["proyectos", "una_nueva"]);
});

test("sesión nueva: apaga las diferidas que no son del juego; retomada: solo suma", () => {
	const diferidas = new Set(["proyectos", "delegar", "mem_doctor", "web_search"]);
	const existentes = new Set(["read", "bash", "proyectos", "delegar", "mem_doctor", "web_search", "avance"]);
	const activas = ["read", "bash", "mem_doctor", "web_search"];
	assert.deepEqual(activasCon(activas, diferidas, ["read", "proyectos", "avance", "no_existe"], existentes, true), ["read", "bash", "proyectos", "avance"]);
	assert.deepEqual(activasCon(activas, diferidas, ["read", "proyectos"], existentes, false), ["read", "bash", "mem_doctor", "web_search", "proyectos"]);
});

test("las herramientas propias se registran diferidas y con palabras en español", () => {
	const propias = { conexiones: "conexiones", delegar: "delegar", mcps: "prender_mcp", pedidos: "sesiones", plan: "presentar_plan", preguntar: "preguntar", pruebas: "pruebas", riesgo: "riesgo", "segundo-plano": "segundo_plano", tablero: "proyectos", tareas: "todo" };
	for (const archivo of Object.keys(propias)) {
		const texto = readFileSync(join(RAIZ, "extensions", `${archivo}.ts`), "utf8");
		const registros = texto.split("pi.registerTool({").slice(1);
		assert.ok(registros.length > 0, archivo);
		for (const r of registros) {
			assert.match(r.slice(0, 400), /exposure: "deferred"/, `${archivo} se registra diferida`);
			assert.match(r.slice(0, 1500), /enEspanol\(/, `${archivo} lleva palabras en español`);
		}
	}
});

test("la lista de cambios de una versión nueva se muestra en una línea al abrir, así no tapa los avisos del arranque", () => {
	assert.equal(JSON.parse(readFileSync(join(RAIZ, "config", "entorno", "settings.json"), "utf8")).collapseChangelog, true, "config/entorno/settings.json");
	const dir = mkdtempSync(join(tmpdir(), "claves-"));
	try {
		writeFileSync(join(dir, "settings.json"), JSON.stringify({ theme: "x", defaultTools: ["+tool_search"] }));
		assert.deepEqual(completarClaves(dir), ["settings.json: la lista de cambios de una versión nueva en una línea"]);
		assert.deepEqual(JSON.parse(readFileSync(join(dir, "settings.json"), "utf8")), { theme: "x", defaultTools: ["+tool_search"], collapseChangelog: true });
		assert.deepEqual(completarClaves(dir), []);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("el instalador suma las claves que faltan sin pisar lo demás, y una segunda vez no cambia nada", () => {
	const dir = mkdtempSync(join(tmpdir(), "claves-"));
	try {
		writeFileSync(join(dir, "settings.json"), JSON.stringify({ theme: "x", defaultTools: ["+grep"], collapseChangelog: false }));
		writeFileSync(join(dir, "web-search.json"), JSON.stringify({ workflow: "none", toolActivation: "eager" }));
		assert.equal(completarClaves(dir).length, 2);
		const s = JSON.parse(readFileSync(join(dir, "settings.json"), "utf8"));
		assert.deepEqual(s, { theme: "x", defaultTools: ["+grep", "+tool_search"], collapseChangelog: false });
		const w = JSON.parse(readFileSync(join(dir, "web-search.json"), "utf8"));
		assert.deepEqual(w, { workflow: "none", toolActivation: "eager", toolExposure: "deferred" });
		assert.deepEqual(completarClaves(dir), []);
		writeFileSync(join(dir, "settings.json"), JSON.stringify({ defaultTools: ["read", "bash"] }));
		completarClaves(dir);
		assert.deepEqual(JSON.parse(readFileSync(join(dir, "settings.json"), "utf8")).defaultTools, ["read", "bash", "tool_search"]);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

const SIMULADO = "data:text/javascript," + encodeURIComponent("export const getSelectListTheme = () => ({}); export class SelectList {}; export const truncateToWidth = (s) => s; export const visibleWidth = (s) => s.length; export const wrapTextWithAnsi = (s) => [s];");

test("al abrir la sesión fija el juego del lugar y al pasar a modo Plan suma presentar_plan", async () => {
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (e.startsWith("@earendil-works/") ? { url: SIMULADO, shortCircuit: true } : sig(e, c)) });
	const agente = mkdtempSync(join(tmpdir(), "pi-herramientas-"));
	process.env.PI_CODING_AGENT_DIR = agente;
	const { default: herramientas } = await import("../extensions/herramientas.ts");
	const { modo, ponerModo } = await import("../lib/modo.ts");
	const antes = modo();
	const todas = ["read", "bash", "tool_search", "avance", "riesgo", "preguntar", "proyectos", "delegar", "presentar_plan", "todo", "mem_doctor"];
	const diferidas = new Set(["avance", "riesgo", "preguntar", "proyectos", "delegar", "presentar_plan", "todo", "mem_doctor"]);
	let activas = ["read", "bash", "tool_search"];
	const manejadores = new Map();
	herramientas({
		on: (nombre, fn) => manejadores.set(nombre, fn),
		getAllTools: () => todas.map((name) => ({ name, exposure: diferidas.has(name) ? "deferred" : "direct" })),
		getActiveTools: () => [...activas],
		setActiveTools: (n) => { activas = n; },
	});
	try {
		if (modo() === "plan") ponerModo("normal", false);
		manejadores.get("session_start")({ reason: "startup" }, { cwd: RAIZ });
		assert.deepEqual(activas.sort(), ["avance", "bash", "delegar", "preguntar", "proyectos", "read", "riesgo", "tool_search"]);
		ponerModo("plan", false);
		assert.ok(activas.includes("presentar_plan"));
		ponerModo("normal", false);
		assert.ok(activas.includes("presentar_plan"), "no lo quita al salir, para no reescribir la caché otra vez");
	} finally {
		ponerModo(antes, false);
		borrar(agente, { carpeta: true });
	}
});
