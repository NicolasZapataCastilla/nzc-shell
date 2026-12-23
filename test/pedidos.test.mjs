import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const { textoDelPedido, seguidorDePedidos } = await import("../lib/sesiones.ts");

const UNO = { pid: 11, numero: 1, nombre: "Textos" };
const TRES = { pid: 33, numero: 3, nombre: "Datos" };
const pedido = (de, texto = "Algo.") => textoDelPedido(`${de.numero} ${de.nombre}`, de.numero, texto, false);

test("en una sesión que trabaja en una versión paralela, el pedido le recuerda pedir la unión antes de responder", () => {
	const t = textoDelPedido("① Textos", 1, "Escribe tercero.md con un párrafo.", true);
	assert.match(t, /pedir_union/);
	assert.match(t, /antes de (dar )?tu respuesta final/i);
	assert.ok(t.indexOf("pedir_union") > t.indexOf("Escribe tercero.md"), "el recordatorio va después del pedido");
});

test("en una sesión sin versión paralela, el pedido sigue igual: el pedido y que la respuesta vuelve sola", () => {
	const t = textoDelPedido("① Textos", 1, "Escribe tercero.md con un párrafo.", false);
	assert.doesNotMatch(t, /pedir_union/);
	assert.match(t, /^📨 Pedido de la sesión ① Textos:\n\nEscribe tercero\.md con un párrafo\.\n\n/);
	assert.match(t, /tu última respuesta se le envía sola a la sesión ①/);
});

test("un pedido que llega mientras la sesión está ocupada (por ejemplo, en una ventana de permiso) se atiende en la misma corrida y su respuesta vuelve", () => {
	const s = seguidorDePedidos();
	s.empezo();
	s.mensajeDeUsuario("Arregla el README.");
	s.textoDelAsistente("¿Puedo borrar la carpeta vieja?");
	s.llego("p1", UNO, pedido(UNO));
	s.textoDelAsistente("README arreglado.");
	s.mensajeDeUsuario(pedido(UNO, "Escribe tercero.md."));
	s.textoDelAsistente("tercero.md escrito.");
	assert.deepEqual(s.termino(false), [{ a: UNO, pedido: "p1", texto: "tercero.md escrito." }]);
	assert.equal(s.atendioUnPedido(), true);
});

test("dos pedidos atendidos en la misma corrida devuelven cada uno su propia respuesta", () => {
	const s = seguidorDePedidos();
	s.llego("p1", UNO, pedido(UNO));
	s.llego("p3", TRES, pedido(TRES));
	s.empezo();
	s.mensajeDeUsuario(pedido(UNO, "Escribe tercero.md."));
	s.textoDelAsistente("tercero.md escrito.");
	const alPasar = s.mensajeDeUsuario(pedido(TRES, "Cuenta las filas."));
	assert.deepEqual(alPasar, [{ a: UNO, pedido: "p1", texto: "tercero.md escrito." }]);
	s.textoDelAsistente("Son 12 filas.");
	assert.deepEqual(s.termino(false), [{ a: TRES, pedido: "p3", texto: "Son 12 filas." }]);
});

test("si la persona detiene la sesión antes de que lea el pedido, quien lo mandó recibe el aviso de que no se atendió", () => {
	const s = seguidorDePedidos();
	s.empezo();
	s.mensajeDeUsuario("Arregla el README.");
	s.llego("p1", UNO, pedido(UNO));
	const [aviso, ...resto] = s.termino(true);
	assert.equal(resto.length, 0);
	assert.equal(aviso.a, UNO);
	assert.equal(aviso.pedido, "p1");
	assert.equal(aviso.noAtendido, true);
	assert.match(aviso.texto, /no atendió tu pedido/);
	assert.deepEqual(s.termino(false), [], "el aviso sale una sola vez");
	assert.equal(s.atendioUnPedido(), false);
});

test("lo que ya funcionaba sigue igual: el pedido que abre la corrida, la persona que escribe en medio y la sesión que se detiene a media respuesta", () => {
	const s = seguidorDePedidos();
	s.llego("p1", UNO, pedido(UNO));
	s.empezo();
	s.mensajeDeUsuario(pedido(UNO, "Escribe tercero.md."));
	s.mensajeDeUsuario("Usa títulos cortos.");
	s.textoDelAsistente("Listo, con títulos cortos.");
	assert.deepEqual(s.termino(false), [{ a: UNO, pedido: "p1", texto: "Listo, con títulos cortos.", directo: true }]);

	s.llego("p2", UNO, pedido(UNO));
	s.empezo();
	s.mensajeDeUsuario(pedido(UNO, "Otro."));
	assert.deepEqual(s.termino(true), [{ a: UNO, pedido: "p2", texto: "(Se detuvo antes de terminar el pedido.)" }]);

	s.empezo();
	s.mensajeDeUsuario("Algo mío.");
	s.textoDelAsistente("Hecho.");
	assert.deepEqual(s.termino(false), [], "un pedido de la persona no devuelve nada");
	assert.equal(s.atendioUnPedido(), false);
});

test("un pedido que llega justo al cerrar una corrida no se da por perdido: espera la corrida siguiente", () => {
	const s = seguidorDePedidos();
	s.empezo();
	s.mensajeDeUsuario("Algo mío.");
	s.llego("p1", UNO, pedido(UNO));
	assert.deepEqual(s.termino(false), []);
	s.empezo();
	s.mensajeDeUsuario(pedido(UNO, "Escribe tercero.md."));
	s.textoDelAsistente("Escrito.");
	assert.deepEqual(s.termino(false), [{ a: UNO, pedido: "p1", texto: "Escrito." }]);
});

test("cada respuesta vuelve a quien mandó ese pedido, aunque los pedidos entren al chat en otro orden", () => {
	const s = seguidorDePedidos();
	s.llego("p1", UNO, pedido(UNO));
	s.llego("p3", TRES, pedido(TRES));
	s.empezo();
	s.mensajeDeUsuario(pedido(TRES, "Cuenta las filas."));
	s.textoDelAsistente("Son 12 filas.");
	assert.deepEqual(s.mensajeDeUsuario(pedido(UNO, "Escribe tercero.md.")), [{ a: TRES, pedido: "p3", texto: "Son 12 filas." }]);
	s.textoDelAsistente("Escrito.");
	assert.deepEqual(s.termino(false), [{ a: UNO, pedido: "p1", texto: "Escrito." }]);
});

test("un pedido que pasa una corrida entera sin entrar al chat (Pi no lo recibió) no se da por hecho: quien lo mandó recibe el aviso", () => {
	const s = seguidorDePedidos();
	s.llego("p1", UNO, pedido(UNO));
	s.empezo();
	s.mensajeDeUsuario("Algo mío.");
	const [aviso, ...resto] = s.termino(false);
	assert.equal(resto.length, 0);
	assert.equal(aviso.pedido, "p1");
	assert.equal(aviso.noAtendido, true);
	assert.match(aviso.texto, /no atendió tu pedido/);
	assert.deepEqual(s.termino(false), []);
});
