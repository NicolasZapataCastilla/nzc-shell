import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";

const carpeta = mkdtempSync(join(tmpdir(), "conocerte José Peña-"));
process.env.PI_CODING_AGENT_DIR = carpeta;
const persona = await import("../lib/persona.ts");
const { bloquePersona, borrarSobreTi, guardarSobreTi, leerPersona, notaConocer, textoDeSobreTi, TOPE_SOBRE_TI } = persona;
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

test("la nota empieza directo, con preguntas cortas y nada afuera sin permiso", () => {
	const nota = notaConocer();
	assert.doesNotMatch(nota, /DO IT FIRST|OFFER/);
	assert.match(nota, /one short question at a time/);
	assert.match(nota, /purpose/);
	assert.match(nota, /before that lookup/, "nada afuera sin pedir permiso");
	assert.match(nota, /sobre_ti/);
	assert.match(nota, new RegExp(String(TOPE_SOBRE_TI)));
	assert.match(nota, /recommend only the ones/, "skills: solo lo que se justifica");
	assert.match(nota, /revisar_reparto/, "orquestación: con la ventana de siempre");
	assert.match(nota, /decline/);
	assert.doesNotMatch(nota, /Skip point 5/);
	assert.match(notaConocer(false, true), /Skip point 5/, "recién configurado, no vuelve a preguntar por la asignación");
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

test("la extensión: un pedido cualquiera va sin nota, aunque la persona no haya contado nada", async () => {
	escribirPersona({ acompanar: "fluir" });
	disenar(true);
	const f = piFalso();
	assert.ok(f.herramientas.has("sobre_ti") && f.herramientas.has("revisar_reparto"));
	assert.equal(f.herramientas.get("sobre_ti").exposure, "deferred", "no suma tokens a cada pedido");
	assert.equal(await f.pedido(), undefined, "de ofrecerlo se encarga la ventana de los primeros pasos");
	assert.ok(!f.activas().includes("sobre_ti"));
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
	assert.equal(await f.pedido(), undefined, "solo en ese pedido");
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
