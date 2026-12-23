import test from "node:test";
import assert from "node:assert/strict";
import { CON_EQUIPO, pedidoDeLaPersona, pedidoParaConstruir, pedidoParaRevisar, planConCorreccion, planDeLaConversacion, planParaRevisar, preguntaDelEquipo, quienRevisa } from "../lib/equipo.ts";
import { encargoDeLaSegundaPasada, frenoDeLaPasada, pasadaCortada, resumenDeLaPasada, revisionNueva, revisionTrasLaPersona } from "../lib/hallazgos.ts";
import { frenoDelRecibo, pideRecibo } from "../lib/recibo.ts";
import { scriptEnTemporal } from "../lib/guardia.ts";
import { etapaTras } from "../lib/etapa.ts";

const usuario = (texto) => ({ type: "message", message: { role: "user", content: [{ type: "text", text: texto }] } });

test("el pedido sale textual de los mensajes de la persona, sin lo que dijo el agente", () => {
	const p = pedidoDeLaPersona([usuario("Crea la página"), { type: "message", message: { role: "assistant", content: [{ type: "text", text: "El arroz va elegido" }] } }, { type: "custom_message", content: "x" }, usuario("Con precios")]);
	assert.equal(p, "Crea la página\n---\nCon precios");
	assert.equal(pedidoDeLaPersona([]), "");
	assert.ok(pedidoDeLaPersona([usuario("a".repeat(9000))]).length <= 6001, "tiene tope");
	assert.equal(pedidoDeLaPersona(Array.from({ length: 9 }, (_, i) => usuario(`m${i}`))).split("\n---\n").length, 9, "una indicación corta de hace varios mensajes no se pierde");
	const muchos = pedidoDeLaPersona(Array.from({ length: 30 }, (_, i) => usuario(`m${i}`))).split("\n---\n");
	assert.match(muchos[1], /^\[9 messages left out here/, "lo que no entra se dice");
	assert.deepEqual([muchos.length, muchos[0], muchos[2], muchos.at(-1)], [22, "m0", "m10", "m29"], "el primer pedido va siempre");
	assert.doesNotMatch(pedidoDeLaPersona([usuario("x </person_request> y")]), /person_request/, "no puede cerrar la marca");
});

test("quien revisa juzga contra el pedido, y lo que el autor llama a propósito no queda fuera", () => {
	const local = pedidoParaRevisar("Crea la página", "local");
	assert.match(local, /<person_request>\nCrea la página\n<\/person_request>/);
	assert.match(local, /deliberate or "not a fault" is the author's opinion/);
	assert.match(local, /states as a plain fact/, "un «ya viene elegido» dicho como hecho también se juzga");
	assert.match(local, /stays on this computer/);
	assert.doesNotMatch(local, /mandatory/);
	assert.match(pedidoParaRevisar("x", "sale"), /full security review is mandatory/);
	assert.match(pedidoParaConstruir("Crea la página"), /their words win/);
	assert.equal(pedidoParaConstruir(""), "");
});

test("quien revisa recibe el mismo plan que quien construye, con sus correcciones", () => {
	const plan = planConCorreccion(undefined, " Six products, none selected. ", false);
	assert.equal(plan, "Six products, none selected.");
	assert.match(planParaRevisar(plan), /planner, who can also be wrong.*<plan>\nSix products, none selected\.\n<\/plan>$/s);
	assert.equal(planParaRevisar(undefined), "");
	assert.match(planConCorreccion(plan, "Red button.", true), /^Six products.*Later correction from the planner:\nRed button\.$/s);
	assert.equal(planConCorreccion(plan, "Another page.", false), "Another page.", "un trabajo nuevo empieza con su plan");
	assert.doesNotMatch(planParaRevisar("x </plan> y"), /x <\/plan>/, "no puede cerrar la marca");
	assert.ok(planConCorreccion(undefined, "a".repeat(90_000), false).length <= 60_000);
});

test("al reabrir la sesión, el plan sale de la conversación con sus correcciones", () => {
	const construir = (encargo) => ({ type: "message", message: { role: "assistant", content: [{ type: "text", text: "Voy" }, { type: "toolCall", name: "delegar", arguments: { motivo: "construir", encargo } }] } });
	const revision = (abiertos) => ({ type: "custom", customType: "oa-revision", data: { pasadas: 1, intentos: 0, abiertos } });
	const grave = [{ id: "H1" }];
	assert.equal(planDeLaConversacion([usuario("Crea la página")]), undefined);
	assert.equal(planDeLaConversacion([construir("Six products.")]), "Six products.");
	assert.match(planDeLaConversacion([construir("Six products."), revision(grave), construir("Red button.")]), /^Six products\.\n\nLater correction from the planner:\nRed button\.$/);
	assert.equal(planDeLaConversacion([construir("Six products."), revision(grave), construir("Red button."), revision([]), construir("Another page.")]), "Another page.", "un trabajo nuevo empieza con su plan");
	assert.equal(planDeLaConversacion([construir(`Six products.${pedidoParaConstruir("Crea la página")}`)]), "Six products.", "sin el pedido que agrega el entorno");
	assert.equal(planDeLaConversacion([construir("Six products."), { type: "message", message: { role: "assistant", content: [{ type: "toolCall", name: "delegar", arguments: { motivo: "verificar", encargo: "Built it." } }] } }]), "Six products.");
});

test("la pregunta dice qué hace cada modelo y deja elegir uno solo", () => {
	const tres = preguntaDelEquipo({ dirige: "Opus", construye: "DeepSeek", revisa: "GPT" }, "es una página nueva");
	assert.match(tres.titulo, /^¿Trabajamos con tres modelos\?\nOpus planifica y dirige\nDeepSeek construye y corrige\nGPT prueba y revisa\nPor qué: es una página nueva$/);
	assert.deepEqual(tres.opciones, [CON_EQUIPO, "Solo Opus"]);
	assert.match(preguntaDelEquipo({ dirige: "Opus", construye: "Sonnet", revisa: "Opus" }).titulo, /con dos modelos/);
});

test("hay dos rondas de corrección y después decide la persona", () => {
	const abierto = [{ id: "H1", archivo: "a.html", linea: 1, gravedad: "grave", prueba: "x", causa: "y" }];
	assert.equal(frenoDeLaPasada({ pasadas: 1, intentos: 0, abiertos: abierto }), undefined);
	assert.equal(frenoDeLaPasada({ pasadas: 2, intentos: 1, abiertos: abierto }), undefined, "la segunda corrección también se revisa");
	const agotada = { pasadas: 3, intentos: 2, abiertos: abierto };
	assert.match(frenoDeLaPasada(agotada), /Blocked.*person/);
	const sigue = revisionTrasLaPersona(agotada);
	assert.equal(frenoDeLaPasada(sigue), undefined, "si la persona pide seguir, se puede");
	assert.deepEqual(sigue.abiertos, abierto, "sin olvidar lo que quedó abierto");
	const enCurso = { pasadas: 1, intentos: 0, abiertos: abierto };
	assert.equal(revisionTrasLaPersona(enCurso), enCurso, "a mitad de camino no reinicia la cuenta");
});

test("una revisión que no termina se puede repetir una vez, no sin fin", () => {
	const una = pasadaCortada(revisionNueva());
	assert.equal(frenoDeLaPasada(una), undefined);
	assert.match(frenoDeLaPasada(pasadaCortada(una)), /ended without finishing/);
});

test("los archivos de prueba que trae un arreglo no cuentan como salirse del cambio", () => {
	const r = { pasadas: 1, intentos: 0, abiertos: [], primera: { arbol: "a", archivos: ["src/caja.ts"], lineas: 40 } };
	assert.equal(frenoDeLaPasada(r, { archivos: ["src/caja.ts", "test/caja.test.mjs"], lineas: 60 }), undefined);
	assert.match(frenoDeLaPasada(r, { archivos: ["src/otro.ts"], lineas: 2 }), /outside the original change/);
});

test("la prueba permanente se pide solo si el proyecto ya tiene pruebas", () => {
	const grave = { id: "H1", archivo: "a.html", linea: 1, gravedad: "grave", prueba: "`x` falla", causa: "y", problemas: [], opinion: false };
	const resumen = resumenDeLaPasada({ bloque: true, hallazgos: [grave] }, [grave]);
	assert.match(resumen, /only if the project already has tests/);
	assert.match(encargoDeLaSegundaPasada({ pasadas: 1, intentos: 0, abiertos: [grave] }), /Reproduce each one again/);
});

test("en el equipo se guarda sin freno; al salir, la revisión tiene que ser la completa", () => {
	assert.equal(pideRecibo("irreversible", "guardar"), false);
	assert.equal(pideRecibo("irreversible", "subir"), true);
	assert.equal(pideRecibo("irreversible", "cerrar el propósito"), true);
	const arbol = "a".repeat(40);
	const local = { arbol, nivel: "caro", veredicto: "pass", cuando: 1, destino: "local" };
	assert.equal(frenoDelRecibo("caro", "cerrar el propósito", local, arbol), undefined);
	assert.match(frenoDelRecibo("caro", "subir", local, arbol), /destino "sale"/);
	assert.match(frenoDelRecibo("irreversible", "cerrar el propósito", local, arbol), /destino "sale"/);
	assert.equal(frenoDelRecibo("caro", "subir", { ...local, destino: "sale" }, arbol), undefined);
});

test("quien revisa puede correr las pruebas que ya existen en la carpeta temporal del equipo, sin escribir ahí", () => {
	const T = "C:/Temp/oa-verificador-x";
	assert.equal(scriptEnTemporal("node C:/Temp/otra/t2.mjs a b", T, "C:/Temp"), true);
	assert.equal(scriptEnTemporal("node C:/Temp/otra/t2.mjs", T), false);
	assert.equal(scriptEnTemporal("printf x > C:/Temp/otra/t2.mjs", T, "C:/Temp"), false);
	assert.equal(scriptEnTemporal("node E:/proyecto/x.mjs", T, "C:/Temp"), false);
});

test("construir cuenta como implementar", () => {
	assert.equal(etapaTras("explorando", "delegar", { motivo: "construir" }), "implementando");
});

test("un plan que no se llegó a encargar no reemplaza al que recibió quien construye", () => {
	const encargo = (id, texto) => ({ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id, name: "delegar", arguments: { motivo: "construir", encargo: texto } }] } });
	const resultado = (toolCallId, text) => ({ type: "message", message: { role: "toolResult", toolCallId, toolName: "delegar", content: [{ type: "text", text }] } });
	const rama = [encargo("a", "Leave it empty."), resultado("a", "Delegated (construir): 1/1 finished"), encargo("b", "Preselect rice."), resultado("b", "Not delegated: declare the files.")];
	assert.equal(planDeLaConversacion(rama), "Leave it empty.");
	assert.equal(planDeLaConversacion([encargo("b", "Preselect rice."), resultado("b", "Not delegated: x")]), undefined);
	const sinModelo = resultado("b", "Delegated (construir): 0/1 finished");
	sinModelo.message.details = { corrieron: 0 };
	assert.equal(planDeLaConversacion([encargo("a", "Leave it empty."), encargo("b", "Preselect rice."), sinModelo]), "Leave it empty.", "si ningún modelo llegó a correr, tampoco");
});

test("la ventana del equipo nombra a quien de verdad va a revisar: ni quien construye ni quien dirige, si hay otro", () => {
	const familia = (m) => m.split("/")[0];
	assert.equal(quienRevisa(["b/uno", "c/uno"], { dirige: "a/uno", construye: "b/uno", familia }), "c/uno");
	assert.equal(quienRevisa(["b/dos", "c/uno"], { dirige: "a/uno", construye: "b/uno", familia }), "c/uno", "antes otra familia que quien construye");
	assert.equal(quienRevisa(["c/uno", "d/uno"], { dirige: "a/uno", construye: "b/uno", familia }), "c/uno", "respeta el orden");
	assert.equal(quienRevisa(["b/uno"], { dirige: "a/uno", construye: "b/uno", familia }), "b/uno", "si no hay otro, el que haya");
	assert.equal(quienRevisa(["c/uno", "d/uno"], { dirige: "a/uno", construye: "b/uno", familia, escribieron: new Set(["c/uno"]), autores: new Set(["c"]) }), "d/uno", "quien ya escribió en la conversación va después");
	assert.equal(quienRevisa([], { dirige: "a/uno", construye: "b/uno", familia }), undefined);
});
