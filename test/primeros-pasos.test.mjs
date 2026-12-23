import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";

const carpeta = mkdtempSync(join(tmpdir(), "primeros pasos José-"));
process.env.PI_CODING_AGENT_DIR = carpeta;
process.env.OA_PROYECTOS = join(carpeta, "Proyectos");
process.env.USERPROFILE = process.env.HOME = carpeta;
process.env.GIT_CONFIG_GLOBAL = join(carpeta, "gitconfig");
process.env.GIT_AUTHOR_NAME = "Ana Prueba";
mkdirSync(process.env.OA_PROYECTOS);
const SIMULADO = `data:text/javascript,${encodeURIComponent("export const getSelectListTheme = () => ({}); export class SelectList {} export const truncateToWidth = (t) => t; export const visibleWidth = (t) => t.length; export const wrapTextWithAnsi = (t) => [t];")}`;
(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (e.startsWith("@earendil-works/") ? { url: SIMULADO, shortCircuit: true } : sig(e, c)) });
const { acciones } = await import("../lib/acciones.ts");
const { primerosPasos } = await import("../lib/primeros-pasos.ts");
const { modoElegido, preguntarModoSiFalta, modo } = await import("../lib/modo.ts");
const { faltaFirma } = await import("../lib/puntos.ts");
const { default: extension, AHORA_NO, CREAR_PROYECTO, EMPEZAR } = await import("../extensions/primeros-pasos.ts");
test.after(() => borrar(carpeta, { carpeta: true }));

const HECHO = { configuracionHecha: true, recorridoVisto: ["x"], primerProyecto: true };
const MODO = join(carpeta, "modo.json");
writeFileSync(MODO, JSON.stringify({ modo: "normal" }));
const guardar = (persona, diseno = HECHO) => {
	writeFileSync(join(carpeta, "persona.json"), JSON.stringify(persona));
	writeFileSync(join(carpeta, "diseno-pantalla.json"), JSON.stringify(diseno));
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const hasta = async (condicion) => {
	for (let n = 0; n < 100 && !condicion(); n++) await pausa(50);
};

async function sesion({ reason = "startup", cwd = carpeta, elige, mode = "tui", antes } = {}) {
	const ventanas = [];
	const avisos = [];
	const comandos = [];
	let conversaciones = 0;
	acciones().comando = (t) => comandos.push(t) > 0;
	const manejadores = new Map();
	acciones().conocerte = () => conversaciones++;
	acciones().configuracionEnCurso = undefined;
	acciones().guiaEnCurso = undefined;
	antes?.();
	extension({ on: (n, f) => manejadores.set(n, f) }, async (_ctx, titulo, opciones) => {
		ventanas.push({ titulo, opciones });
		return elige;
	});
	const ctx = { mode, hasUI: true, cwd, sessionManager: { getSessionId: () => `s-${Math.random()}` }, ui: { notify: (t) => avisos.push(t) } };
	manejadores.get("session_start")({ reason }, ctx);
	await pausa(antes ? 700 : 550);
	return { ventanas, avisos, comandos, conversaciones: () => conversaciones, lista: () => acciones().primerosPasos.lista() };
}

test("la lista dice qué está hecho y qué falta, en el orden en que se hace", () => {
	const nada = primerosPasos({ modelos: false, proyectos: false, acompanar: false, permisos: false, firma: false, recorrido: false, conocerte: false, proyecto: false });
	assert.deepEqual(nada.map((p) => p.id), ["modelos", "proyectos", "acompanar", "permisos", "firma", "recorrido", "conocerte", "proyecto"]);
	assert.ok(nada.every((p) => !p.hecho));
	const sinGit = primerosPasos({ modelos: true, proyectos: true, acompanar: true, permisos: true, firma: undefined, recorrido: true, conocerte: false, proyecto: true });
	assert.deepEqual(sinGit.filter((p) => !p.hecho).map((p) => p.id), ["conocerte"]);
	assert.ok(!sinGit.some((p) => p.id === "firma"), "sin Git no hay guardados que firmar");
});

test("a quien ya lo usaba y no contó nada, la ventana le sale aunque antes se le haya ofrecido; Empezar abre la conversación", async () => {
	guardar({ acompanar: "fluir", conocerOfrecido: true });
	const s = await sesion({ elige: EMPEZAR });
	assert.equal(s.ventanas.length, 1);
	assert.match(s.ventanas[0].titulo, /que nzc-shell te conozca/);
	assert.deepEqual(s.ventanas[0].opciones, [EMPEZAR, AHORA_NO]);
	assert.equal(s.conversaciones(), 1);
});

test("Ahora no (o Esc) deja trabajar, dice dónde queda y vuelve en la sesión siguiente", async () => {
	guardar({ acompanar: "fluir" });
	for (const elige of [AHORA_NO, undefined]) {
		const s = await sesion({ elige });
		assert.equal(s.ventanas.length, 1);
		assert.equal(s.conversaciones(), 0);
		assert.match(s.avisos.join(), /PRIMEROS PASOS/);
		assert.deepEqual(s.lista().filter((p) => !p.hecho).map((p) => p.id), ["conocerte"]);
	}
	assert.equal((await sesion({ reason: "new", elige: AHORA_NO })).ventanas.length, 1);
});

test("con algo guardado sobre la persona no vuelve, y la lista queda completa", async () => {
	guardar({ acompanar: "fluir", sobreTi: "Ana, contadora en Lima." });
	const s = await sesion({ elige: EMPEZAR });
	assert.equal(s.ventanas.length, 0);
	assert.ok(s.lista().every((p) => p.hecho));
});

test("no sale sin la configuración guardada, al recargar, al retomar, sin pantalla ni en una versión paralela", async () => {
	guardar({ acompanar: "fluir" }, { recorridoVisto: ["x"] });
	assert.equal((await sesion()).ventanas.length, 0, "sin modelo no hay con quién conversar");
	guardar({ acompanar: "fluir" });
	for (const reason of ["reload", "resume", "fork"]) assert.equal((await sesion({ reason })).ventanas.length, 0, reason);
	assert.equal((await sesion({ mode: "print" })).ventanas.length, 0);
	const rama = join(carpeta, "worktrees", "Presupuesto");
	mkdirSync(rama, { recursive: true });
	const s = await sesion({ cwd: rama });
	assert.equal(s.ventanas.length, 0);
	assert.deepEqual(s.lista(), []);
});

test("espera a que termine el recorrido", async () => {
	guardar({ acompanar: "fluir" });
	let terminar;
	const s = await sesion({ elige: AHORA_NO, antes: () => (acciones().guiaEnCurso = new Promise((r) => (terminar = r))) });
	assert.equal(s.ventanas.length, 0, "con el recorrido abierto, todavía no");
	terminar();
	await pausa(50);
	assert.equal(s.ventanas.length, 1);
});

test("los permisos: se eligen una vez entre Normal y YOLO; cerrar deja Normal y no vuelve a preguntar", async () => {
	try {
		borrar(MODO);
		assert.equal(modoElegido(), false);
		const vistas = [];
		await preguntarModoSiFalta(async (_t, opciones) => {
			vistas.push(opciones);
			return opciones[1];
		});
		assert.equal(vistas[0].length, 2);
		assert.match(vistas[0][0], /^Normal/);
		assert.equal(modo(), "yolo");
		assert.equal(JSON.parse(readFileSync(MODO, "utf8")).modo, "yolo");
		await preguntarModoSiFalta(async () => assert.fail("ya elegido, no pregunta"));
		borrar(MODO);
		await preguntarModoSiFalta(async () => undefined);
		assert.equal(modo(), "normal");
		assert.ok(existsSync(MODO));
	} finally {
		writeFileSync(MODO, JSON.stringify({ modo: "normal" }));
	}
});

test("la firma: falta si Git no tiene nombre, y la lista la muestra hasta que se pone", async () => {
	guardar({ acompanar: "fluir", sobreTi: "Ana." });
	delete process.env.GIT_AUTHOR_NAME;
	try {
		assert.equal(await faltaFirma(), true);
		const s = await sesion();
		await hasta(() => s.lista().some((p) => p.id === "firma"));
		assert.deepEqual(s.lista().filter((p) => !p.hecho).map((p) => p.id), ["firma"]);
		writeFileSync(process.env.GIT_CONFIG_GLOBAL, "[user]\n\tname = Ana Prueba\n");
		assert.equal(await faltaFirma(), false);
		acciones().primerosPasos.releer();
		await hasta(() => s.lista().every((p) => p.hecho));
		assert.ok(s.lista().every((p) => p.hecho));
	} finally {
		borrar(process.env.GIT_CONFIG_GLOBAL);
		process.env.GIT_AUTHOR_NAME = "Ana Prueba";
	}
});

test("el primer proyecto: sale después de conocerse, abre el menú de siempre y Ahora no lo deja pendiente", async () => {
	const sinProyecto = { configuracionHecha: true, recorridoVisto: ["x"] };
	guardar({ acompanar: "fluir" }, sinProyecto);
	const antes = await sesion({ elige: AHORA_NO });
	assert.equal(antes.ventanas.length, 1, "una sola ventana por sesión");
	assert.match(antes.ventanas[0].titulo, /^Penúltimo paso: que nzc-shell te conozca/);
	guardar({ acompanar: "fluir", sobreTi: "Ana." }, sinProyecto);
	const crea = await sesion({ elige: CREAR_PROYECTO });
	assert.match(crea.ventanas[0].titulo, /^Último paso: crea tu primer proyecto/);
	assert.deepEqual(crea.ventanas[0].opciones, [CREAR_PROYECTO, AHORA_NO]);
	assert.deepEqual(crea.comandos, ["/proyecto"]);
	const no = await sesion({ elige: AHORA_NO });
	assert.deepEqual(no.comandos, []);
	assert.deepEqual(no.lista().filter((p) => !p.hecho).map((p) => p.id), ["proyecto"]);
});

test("un ayudante no tiene primeros pasos", () => {
	process.env.OA_SUBAGENTE = "1";
	try {
		const puestos = [];
		extension({ on: (n) => puestos.push(n) });
		assert.deepEqual(puestos, []);
	} finally {
		delete process.env.OA_SUBAGENTE;
	}
});
