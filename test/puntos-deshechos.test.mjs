import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { apartarDeshechos, automaticos, deshechos, puntoAutomatico } from "../lib/puntos.ts";

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

test("se apartan solo los puntos dados; los de otra rama de la conversación y los de otra conversación quedan", async () => {
	const raiz = mkdtempSync(join(tmpdir(), "deshechos-"));
	try {
		execFileSync("git", ["init", "-q", "-b", "main"], { cwd: raiz });
		writeFileSync(join(raiz, "a.md"), "uno\n");
		await puntoAutomatico(raiz, { pedido: "Primero", conversacion: "c1", entrada: "e1" });
		await espera(5);
		const segundo = await puntoAutomatico(raiz, { pedido: "Segundo", conversacion: "c1", entrada: "e2" });
		await espera(5);
		await puntoAutomatico(raiz, { pedido: "De otra conversación", conversacion: "c2", entrada: "x" });
		await espera(5);
		const tercero = await puntoAutomatico(raiz, { pedido: "Tercero", conversacion: "c1", entrada: "e3" });
		await espera(5);
		await puntoAutomatico(raiz, { pedido: "De otra rama de c1", conversacion: "c1", entrada: "e9" });

		await apartarDeshechos(raiz, [segundo, tercero]);

		const quedan = (await automaticos(raiz)).map((p) => p.pedido);
		assert.deepEqual(quedan, ["De otra rama de c1", "De otra conversación", "Primero"]);
		const apartados = (await deshechos(raiz)).map((p) => p.pedido);
		assert.deepEqual(apartados, ["Tercero", "Segundo"], "no se borran: quedan aparte, el más reciente primero");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});
