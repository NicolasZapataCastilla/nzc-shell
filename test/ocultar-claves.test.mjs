import test from "node:test";
import assert from "node:assert/strict";
import ocultarClaves, { ocultarEnMensaje, ocultarEnValor } from "../extensions/ocultar-claves.ts";

const clave = () => "sk-" + "Ab1".repeat(11);

function piFalso() {
	const manejadores = {};
	const avisos = [];
	return {
		pi: { on: (evento, fn) => { manejadores[evento] = fn; } },
		ctx: { hasUI: true, ui: { notify: (t, tipo) => avisos.push([t, tipo]) } },
		manejadores,
		avisos,
	};
}

test("ocultarEnMensaje oculta la clave y cuenta cuántas había", () => {
	const r = ocultarEnMensaje(`Usa esta: DEEPSEEK_API_KEY=${clave()} y también ${clave()}`);
	assert.equal(r.ocultas, 2);
	assert.ok(!r.texto.includes(clave()));
	assert.match(r.texto, /\[CLAVE OCULTA\]/);
	assert.deepEqual(ocultarEnMensaje("Hola, ¿cómo va la conexión de GitHub?"), { texto: "Hola, ¿cómo va la conexión de GitHub?", ocultas: 0 });
});

test("ocultarEnValor recorre objetos y listas sin cambiar su forma", () => {
	const v = ocultarEnValor({ salida: [`token = ${clave()}`, 3], ok: true });
	assert.deepEqual(Object.keys(v), ["salida", "ok"]);
	assert.equal(v.salida[1], 3);
	assert.ok(!v.salida[0].includes(clave()));
});

test("un mensaje con clave se manda con la clave oculta y avisa dónde va", () => {
	const { pi, ctx, manejadores, avisos } = piFalso();
	ocultarClaves(pi);
	const r = manejadores.input({ type: "input", text: `Guarda la clave ${clave()} en la conexión`, source: "interactive" }, ctx);
	assert.equal(r.action, "transform");
	assert.ok(!r.text.includes(clave()));
	assert.equal(avisos.length, 1);
	assert.match(avisos[0][0], /no se mandó a la IA/);
	assert.equal(manejadores.input({ type: "input", text: "Sin claves aquí", source: "interactive" }, ctx).action, "continue");
});

test("el resultado de una herramienta llega al modelo sin la clave, con sus datos también limpios", () => {
	const { pi, manejadores } = piFalso();
	ocultarClaves(pi);
	const evento = { type: "tool_result", toolName: "bash", toolCallId: "1", input: {}, isError: false, content: [{ type: "text", text: `GITHUB_TOKEN=${clave()}\nlisto` }], details: { salida: `GITHUB_TOKEN=${clave()}` } };
	const r = manejadores.tool_result(evento);
	assert.ok(r);
	assert.ok(!JSON.stringify(r).includes(clave()));
	assert.match(r.content[0].text, /listo/);
	assert.equal(manejadores.tool_result({ ...evento, content: [{ type: "text", text: "nada que ocultar" }], details: undefined }), undefined);
});
