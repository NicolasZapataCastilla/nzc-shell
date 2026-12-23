import test from "node:test";
import assert from "node:assert/strict";
import { pedidosParaNombrar } from "../lib/puntos.ts";

const p = (pedido, minuto) => ({ ref: "r", commit: "c", fecha: new Date(2026, 10, 19, 15, minuto), pedido });

test("pedidos para nombrar: sin respaldos, sin deshechos y solo después del último guardado", () => {
  const puntos = [
    p("Antes de volver: Agrega al final de horario.md: feriados cerrado.", 3),
    p("Agrega al final de horario.md: feriados cerrado.", 1),
    p("Crea horario.md con el horario de Ejemplo.", 0),
  ];
  assert.deepEqual(pedidosParaNombrar(puntos, new Date(2026, 10, 19, 14, 0).getTime()), ["Crea horario.md con el horario de Ejemplo."]);
  assert.deepEqual(pedidosParaNombrar(puntos, new Date(2026, 10, 19, 15, 0).getTime()), [], "lo de antes del último guardado no cuenta");
});

test("pedidos para nombrar: un pedido no deshecho se mantiene y se respeta el tope", () => {
  const puntos = [p("Cuarto", 4), p("Tercero", 3), p("Segundo", 2), p("Primero", 1)];
  assert.deepEqual(pedidosParaNombrar(puntos, 0), ["Cuarto", "Tercero", "Segundo"]);
});
