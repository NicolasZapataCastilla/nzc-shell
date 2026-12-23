import test from "node:test";
import assert from "node:assert/strict";
import { corridaNueva, decidir, MENSAJE_SIGUE, TOPE_VUELTAS, terminaEnPregunta } from "../lib/plan-solo.ts";

const normal = { pendientes: 3, bloqueadas: 0, terminaEnPregunta: false, riesgo: "costoso", abortado: false, modoPlan: false, cuentaEnTope: false };

test("sigue mientras haya tareas y nada lo frene; sin corrida o en pausa, nada", () => {
	assert.deepEqual(decidir(corridaNueva(), normal), { sigue: true });
	assert.equal(decidir({ ...corridaNueva(), activa: false }, normal).sigue, false);
	assert.equal(decidir({ ...corridaNueva(), pausada: true }, normal).motivo, "");
	assert.equal(TOPE_VUELTAS, 10);
});

test("se detiene y dice por qué: terminado, detenido, Plan, irreversible, pregunta, bloqueadas, cupo y tope de vueltas", () => {
	const c = corridaNueva();
	const motivo = (s) => decidir(c, { ...normal, ...s });
	assert.deepEqual(motivo({ pendientes: 0 }), { sigue: false, motivo: "Plan terminado: no quedan tareas por hacer.", fin: true });
	assert.match(motivo({ abortado: true }).motivo, /lo detuviste/);
	assert.match(motivo({ modoPlan: true }).motivo, /modo Plan/);
	assert.match(motivo({ riesgo: "irreversible" }).motivo, /irreversible y necesita tu aprobación/);
	assert.match(motivo({ terminaEnPregunta: true }).motivo, /te hizo una pregunta/);
	assert.match(motivo({ pendientes: 2, bloqueadas: 2 }).motivo, /espera una decisión tuya/);
	assert.equal(motivo({ pendientes: 2, bloqueadas: 1 }).sigue, true, "con una libre, sigue con esa");
	assert.match(motivo({ cuentaEnTope: true }).motivo, /llegó a su tope/);
	assert.match(decidir({ ...c, vueltas: 10 }, normal).motivo, /tope de 10 vueltas/);
	assert.equal(decidir({ ...c, vueltas: 9 }, normal).sigue, true);
	for (const s of [{ abortado: true }, { riesgo: "irreversible" }, { cuentaEnTope: true }]) assert.equal(motivo(s).fin, false, "una pausa no termina la corrida");
});

test("pregunta al final: con signo de cierre, formato o espacios después; no si la pregunta va en medio", () => {
	assert.equal(terminaEnPregunta("Listo. ¿Sigo con la caja?"), true);
	assert.equal(terminaEnPregunta("¿Uso **tabla**?** \n"), true);
	assert.equal(terminaEnPregunta("¿Tabla o lista?» "), true);
	assert.equal(terminaEnPregunta("Me pregunté ¿cuál? y elegí la tabla."), false);
	assert.match(MENSAJE_SIGUE, /never end your turn with a question/);
});

test("la persona salta, sube o baja una tarea, y el cambio vuelve al reabrir la conversación", async () => {
	const { cambiarPorPersona, replayTodo, TODO_DETAILS_KEY, TODO_PERSON_ENTRY, TODO_TOOL_NAME } = await import("../lib/tareas.ts");
	const estado = { tasks: [1, 2, 3].map((id) => ({ id, title: `Paso ${id}`, status: id === 1 ? "done" : "pending" })), nextId: 4, updatedTurn: 1 };
	const saltada = cambiarPorPersona(estado, 2, "saltar");
	assert.equal(saltada.tasks[1].status, "dropped");
	assert.equal(cambiarPorPersona(estado, 1, "saltar"), estado, "una tarea hecha no se salta");
	assert.deepEqual(cambiarPorPersona(estado, 3, "subir").tasks.map((t) => t.id), [1, 3, 2]);
	assert.equal(cambiarPorPersona(estado, 3, "bajar"), estado, "la última no baja");
	const herramienta = { type: "message", message: { role: "toolResult", toolName: TODO_TOOL_NAME, details: { [TODO_DETAILS_KEY]: estado } } };
	const dePersona = { type: "custom", customType: TODO_PERSON_ENTRY, data: { [TODO_DETAILS_KEY]: saltada } };
	assert.equal(replayTodo([herramienta, dePersona]).tasks[1].status, "dropped");
	assert.equal(replayTodo([dePersona, herramienta]).tasks[1].status, "pending", "lo último que pasó manda");
});
