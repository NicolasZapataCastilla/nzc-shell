import test from "node:test";
import assert from "node:assert/strict";
import { pedidoPermitido } from "./pantalla/pedido-local.mjs";

const clave = "abc123";
const pedido = (cabeceras, url = "/escribir?t=1&k=abc123") => pedidoPermitido({ cabeceras, url, puerto: 7710, clave });

test("con la clave y desde el equipo, se atiende", () => {
	assert.equal(pedido({ host: "127.0.0.1:7710" }), true);
});

test("sin la clave, con otra clave, desde otra dirección o desde una página web, no", () => {
	assert.equal(pedido({ host: "127.0.0.1:7710" }, "/escribir?t=1"), false, "sin clave");
	assert.equal(pedido({ host: "127.0.0.1:7710" }, "/escribir?t=1&k=otra"), false, "otra clave");
	assert.equal(pedido({ host: "evil.example:7710" }), false, "otro Host (DNS rebinding)");
	assert.equal(pedido({ host: "127.0.0.1:7710", origin: "https://evil.example" }), false, "con Origin");
	assert.equal(pedido({ host: "127.0.0.1:7710", "sec-fetch-site": "cross-site" }), false, "pedido de otra página");
});
