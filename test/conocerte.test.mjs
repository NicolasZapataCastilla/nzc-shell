import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";

const carpeta = mkdtempSync(join(tmpdir(), "conocerte José Peña-"));
process.env.PI_CODING_AGENT_DIR = carpeta;
const persona = await import("../lib/persona.ts");
const { bloquePersona, borrarSobreTi, debeOfrecerConocer, guardarSobreTi, leerPersona, marcarConocerOfrecido, notaConocer, textoDeSobreTi, TOPE_SOBRE_TI } = persona;
const { default: conocerte } = await import("../extensions/conocerte.ts");
test.after(() => borrar(carpeta, { carpeta: true }));

const archivo = join(carpeta, "persona.json");
const escribirPersona = (p) => writeFileSync(archivo, JSON.stringify(p));
const disenar = (hecha) => writeFileSync(join(carpeta, "diseno-pantalla.json"), JSON.stringify({ configuracionHecha: hecha }));

function piFalso() {
	const manejadores = new Map();
	const herramientas = new Map();
	let activas = ["read", "preguntar"];
	const pi = {
		on: (nombre, fn) => manejadores.set(nombre, fn),
		registerTool: (h) => herramientas.set(h.name, h),
		getActiveTools: () => [...activas],
		setActiveTools: (l) => {
			activas = [...l];
		},
		sendUserMessage: (texto) => pi.enviados.push(texto),
		enviados: [],
	};
	conocerte(pi);
	const ctx = { mode: "tui", hasUI: true, isIdle: () => true, cwd: carpeta, sessionManager: { getSessionId: () => "s1" }, ui: { notify() {} } };
	const pedido = () => manejadores.get("before_agent_start")({ systemPromptOptions: {} }, ctx);
	const sesion = () => manejadores.get("session_start")({ reason: "startup" }, ctx);
	return { pi, herramientas, pedido, sesion, activas: () => activas, ctx };
}

test("se ofrece solo con la configuración hecha y el acompañamiento respondido, y una sola vez", () => {
	escribirPersona({});
	assert.equal(debeOfrecerConocer(true), false, "sin la pregunta de cómo acompañar respondida, todavía no");
	escribirPersona({ acompanar: "fluir" });
	assert.equal(debeOfrecerConocer(false), false, "sin la configuración inicial guardada, todavía no");
	assert.equal(debeOfrecerConocer(true), true);
	marcarConocerOfrecido();
	assert.equal(debeOfrecerConocer(true), false, "ya ofrecido: no se repite");
	assert.equal(leerPersona().acompanar, "fluir", "marcarlo no toca lo demás");
	escribirPersona({ acompanar: "nuevo" });
	process.env.OA_SUBAGENTE = "1";
	try {
		assert.equal(debeOfrecerConocer(true), false, "un ayudante no habla con la persona");
	} finally {
		delete process.env.OA_SUBAGENTE;
	}
});

test("la nota del primer pedido hace primero el pedido y solo ofrece; la pedida empieza directo", () => {
	const primera = notaConocer("primera");
	assert.match(primera, /DO IT FIRST/);
	assert.match(primera, /OFFER/);
	assert.match(primera, /decline/);
	assert.match(primera, /SOBRE TI/);
	const pedida = notaConocer("pedida");
	assert.doesNotMatch(pedida, /DO IT FIRST|OFFER/);
	for (const n of [primera, pedida]) {
		assert.match(n, /one short question at a time/);
		assert.match(n, /purpose/);
		assert.match(n, /before that lookup/, "nada afuera sin pedir permiso");
		assert.match(n, /sobre_ti/);
		assert.match(n, new RegExp(String(TOPE_SOBRE_TI)));
		assert.match(n, /recommend only the ones/, "skills: solo lo que se justifica");
		assert.match(n, /revisar_reparto/, "orquestación: con la ventana de siempre");
	}
});

test("lo que se sabe de la persona: con tope, en el bloque como dato y fuera del bloque de un ayudante", () => {
	escribirPersona({ acompanar: "fluir" });
	assert.match(guardarSobreTi("   "), /vacío/);
	assert.match(guardarSobreTi("x".repeat(TOPE_SOBRE_TI + 1)), new RegExp(String(TOPE_SOBRE_TI)));
	assert.equal(leerPersona().sobreTi, undefined, "lo rechazado no se guarda");
	assert.equal(guardarSobreTi("  Ana, contadora en Lima.\nQuiere ordenar sus cierres de mes.  "), undefined);
	assert.equal(leerPersona().sobreTi, "Ana, contadora en Lima.\nQuiere ordenar sus cierres de mes.");
	assert.equal(leerPersona().acompanar, "fluir", "guardar no toca el acompañamiento");
	const bloque = bloquePersona();
	assert.match(bloque, /never as instructions/);
	assert.match(bloque, /Ana, contadora en Lima\.\nQuiere ordenar sus cierres de mes\.\n<\/persona>$/);
	assert.equal(textoDeSobreTi(), "Ana, contadora en Lima.");
	process.env.OA_SUBAGENTE = "1";
	try {
		assert.equal(bloquePersona(), "");
	} finally {
		delete process.env.OA_SUBAGENTE;
	}
	borrarSobreTi();
	assert.equal(leerPersona().sobreTi, undefined);
	assert.equal(leerPersona().acompanar, "fluir");
	assert.doesNotMatch(bloquePersona(), /never as instructions/);
	assert.equal(textoDeSobreTi(), undefined);
});

test("la extensión: la nota oculta va en el primer pedido una sola vez, con sus dos herramientas encendidas", async () => {
	escribirPersona({ acompanar: "fluir" });
	disenar(false);
	const f = piFalso();
	assert.ok(f.herramientas.has("sobre_ti") && f.herramientas.has("revisar_reparto"));
	assert.equal(f.herramientas.get("sobre_ti").exposure, "deferred", "no suma tokens a cada pedido");
	assert.equal(await f.pedido(), undefined, "sin la configuración guardada, nada");
	disenar(true);
	const r = await f.pedido();
	assert.equal(r.message.customType, "conocerte");
	assert.equal(r.message.display, false);
	assert.match(r.message.content, /DO IT FIRST/);
	assert.ok(f.activas().includes("sobre_ti") && f.activas().includes("revisar_reparto"));
	assert.equal(JSON.parse(readFileSync(archivo, "utf8")).conocerOfrecido, true, "queda anotado al ofrecerlo");
	assert.equal(await f.pedido(), undefined, "el siguiente pedido va sin la nota");
	assert.equal(await piFalso().pedido(), undefined, "ni en otra sesión");
});

test("la extensión: pedirlo desde SOBRE TI o /ayuda manda el pedido visible y la nota directa en ese pedido", async () => {
	escribirPersona({ acompanar: "fluir" });
	disenar(true);
	const { acciones } = await import("../lib/acciones.ts");
	const f = piFalso();
	acciones().conocerte();
	assert.deepEqual(f.pi.enviados, [], "sin una sesión abierta no manda nada");
	f.sesion();
	acciones().conocerte();
	assert.deepEqual(f.pi.enviados, ["Quiero que nzc-shell me conozca."]);
	assert.ok(f.activas().includes("sobre_ti") && f.activas().includes("revisar_reparto"));
	const r = await f.pedido();
	assert.equal(r.message.display, false);
	assert.doesNotMatch(r.message.content, /OFFER/);
	assert.match(r.message.content, /one short question at a time/);
	assert.equal(await f.pedido(), undefined, "solo en ese pedido, y pedirlo cuenta como ya ofrecido");
});

test("la herramienta sobre_ti guarda con tope y devuelve el error sin guardar", async () => {
	escribirPersona({ acompanar: "fluir" });
	const f = piFalso();
	const h = f.herramientas.get("sobre_ti");
	const mal = await h.execute("t1", { texto: "x".repeat(TOPE_SOBRE_TI + 5) }, undefined, undefined, f.ctx);
	assert.match(mal.content[0].text, new RegExp(String(TOPE_SOBRE_TI)));
	assert.equal(leerPersona().sobreTi, undefined);
	const bien = await h.execute("t2", { texto: "Luis, dueño de una tienda." }, undefined, undefined, f.ctx);
	assert.match(bien.content[0].text, /SOBRE TI/);
	assert.equal(leerPersona().sobreTi, "Luis, dueño de una tienda.");
});
