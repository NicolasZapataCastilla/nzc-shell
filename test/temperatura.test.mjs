import test from "node:test";
import assert from "node:assert/strict";
import { temperaturaDelAyudante, conTemperatura } from "../lib/temperatura.ts";

test("el Trabajador con DeepSeek escribe código con temperatura 0, como recomienda DeepSeek; lo demás queda con la de fábrica", () => {
	assert.equal(temperaturaDelAyudante("trabajador", "deepseek/deepseek-flash"), 0);
	assert.equal(temperaturaDelAyudante("Trabajador", "deepseek/deepseek-flash"), 0);
	assert.equal(temperaturaDelAyudante("explorador", "deepseek/deepseek-flash"), undefined, "analizar datos va con la de fábrica");
	assert.equal(temperaturaDelAyudante("trabajador", "claude-bridge/claude-sonnet-5-5"), undefined);
	assert.equal(temperaturaDelAyudante("trabajador", undefined), undefined);
});

test("la temperatura se pone en el pedido al proveedor solo si hay una válida", () => {
	assert.deepEqual(conTemperatura({ model: "x", messages: [] }, "0"), { model: "x", messages: [], temperature: 0 });
	assert.equal(conTemperatura({ model: "x" }, undefined), undefined);
	assert.equal(conTemperatura({ model: "x" }, "no"), undefined);
	assert.equal(conTemperatura("texto", "0"), undefined);
});
