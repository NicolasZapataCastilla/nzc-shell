import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { corregirFamilia } from "../lib/editar-reparto.ts";
import { anotarResultado, anotarVistos, fichaDePostulante, leerDatosDeProveedores, leerObservado, postulante, postulantes, textoConsumo, textoFiabilidad } from "../lib/postulantes.ts";

const DIA = 86_400_000;
const datos = leerDatosDeProveedores();
const ctx = (extra = {}) => ({
	esSuscripcion: (m) => m.provider === "claude-bridge",
	esLocal: (m) => (m.baseUrl ?? "").includes("127.0.0.1"),
	precioDeLista: (m) => (m.provider === "claude-bridge" ? { input: 1, output: 5 } : undefined),
	consumo: () => undefined,
	pausa: () => undefined,
	datos,
	nuevos: new Set(),
	ahora: Date.parse("2026-11-23"),
	...extra,
});
const haiku = { provider: "claude-bridge", id: "claude-haiku-5-5", name: "Claude Haiku 5.5", input: ["text", "image"], reasoning: true, contextWindow: 200_000, maxTokens: 64_000, cost: { input: 0, output: 0 } };
const deepseek = { provider: "deepseek", id: "deepseek-v4-flash", input: ["text"], reasoning: false, contextWindow: 128_000, maxTokens: 8000, cost: { input: 0.28, output: 0.42 }, baseUrl: "https://api.deepseek.com" };
const local = { provider: "local", id: "qwen3-8b", input: ["text"], reasoning: false, contextWindow: 32_000, maxTokens: 4000, cost: { input: 0, output: 0 }, baseUrl: "http://127.0.0.1:8080/v1" };
const raro = { provider: "otra-nube", id: "raro-1", input: ["text"], reasoning: false, cost: { input: 0, output: 0 } };

test("los datos de los proveedores: cada uno con texto, enlace y fecha verificada", () => {
	for (const [k, v] of Object.entries(datos.proveedores)) {
		assert.match(v.enlace, /^https:\/\//, k);
		assert.match(v.fecha, /^\d{4}-\d{2}-\d{2}$/, k);
		assert.ok(v.texto.length > 20, k);
	}
	assert.ok(datos.proveedores["claude-bridge"] && datos.proveedores.openai && datos.proveedores.deepseek);
	assert.deepEqual(leerDatosDeProveedores(join(tmpdir(), "no-existe.json")).proveedores, {});
});

test("la ficha de una suscripción: vía, familia, capacidades, precio de lista y lo que hace con tus datos", () => {
	const p = postulante(haiku, ctx());
	assert.equal(p.via, "suscripcion");
	assert.equal(p.familia, "claude");
	assert.equal(p.imagenes, true);
	assert.deepEqual(p.esfuerzos, ["off", "minimal", "low", "medium", "high"]);
	assert.deepEqual(p.precio, { entrada: 1, salida: 5, deLista: true });
	assert.equal(p.saleDelEquipo, true);
	assert.equal(p.politica.vencida, false);
	const md = fichaDePostulante(p);
	assert.match(md, /\*\*Vía:\*\* suscripción · \*\*Familia:\*\* claude \(deducida del nombre\)/);
	assert.match(md, /precio de lista de su API: la suscripción se paga por cupo/);
	assert.match(md, /verificada el 22\/11\/2026\./);
	assert.match(md, /todavía no ocupó ningún puesto/);
	assert.match(md, /Sin medir/);
});

test("API con su precio, local sin costo y sin salir del equipo, y un proveedor sin política verificada", () => {
	const d = postulante(deepseek, ctx());
	assert.equal(d.via, "api");
	assert.deepEqual(d.precio, { entrada: 0.28, salida: 0.42, deLista: false });
	assert.match(fichaDePostulante(d), /No le envíes datos sensibles/);
	const l = postulante(local, ctx());
	assert.equal(l.via, "local");
	assert.equal(l.saleDelEquipo, false);
	assert.equal(l.politica, undefined);
	assert.match(fichaDePostulante(l), /No salen del equipo/);
	assert.match(fichaDePostulante(l), /sin costo por token/);
	const r = postulante(raro, ctx());
	assert.match(fichaDePostulante(r), /no está verificada/);
	assert.match(fichaDePostulante(r), /el catálogo no trae su precio/);
});

test("la política vence a los 6 meses y la ficha lo dice", () => {
	const p = postulante(haiku, ctx({ ahora: Date.parse("2026-11-22") + 200 * DIA }));
	assert.equal(p.politica.vencida, true);
	assert.match(fichaDePostulante(p), /Vencida: hay que volver a verificarla/);
});

test("el estado: pausa, cupo de su cuenta, nuevo y familia corregida; orden por familia", () => {
	const consumo = { cuenta: "claude-bridge", nombre: "Claude", via: "suscripcion", origen: "real", ventanas: [{ minutos: 300, uso: 41.6 }, { minutos: 10080, uso: 12 }], leido: 0 };
	const hasta = new Date(2026, 10, 22, 14, 30).getTime();
	const p = postulante(haiku, ctx({ consumo: () => consumo, pausa: () => hasta, nuevos: new Set(["claude-bridge/claude-haiku-5-5"]), familias: { "claude-bridge/claude-haiku-5-5": "mia" } }));
	assert.equal(p.familia, "mia");
	assert.equal(p.familiaCorregida, true);
	const md = fichaDePostulante(p);
	assert.match(md, /En pausa hasta las 14:30/);
	assert.match(md, /5 horas al 42 % · 7 días al 12 %/);
	assert.match(md, /corregida por ti/);
	assert.match(md, /\*\*nuevo\*\*/);
	assert.equal(textoConsumo({ ...consumo, ventanas: undefined, saldo: { monto: 1.5, moneda: "USD" }, origen: "sin probar" }), "saldo 1.50 USD (sin probar)");
	assert.deepEqual(postulantes([local, haiku, deepseek], ctx()).map((x) => x.familia), ["claude", "deepseek", "qwen"]);
});

test("lo observado: la fiabilidad por tipo de falla (lo que no es del modelo no cuenta) y los modelos nuevos", () => {
	const dir = mkdtempSync(join(tmpdir(), "postulantes-"));
	try {
		assert.deepEqual(anotarVistos(dir, ["a/uno", "b/dos"]), [], "la primera vez se anotan todos sin aviso");
		assert.deepEqual(anotarVistos(dir, ["a/uno", "b/dos", "c/tres"]), ["c/tres"]);
		assert.deepEqual(anotarVistos(dir, ["a/uno", "c/tres"]), [], "uno que se desconecta no vuelve a ser nuevo");
		anotarResultado(dir, "a/uno", undefined);
		anotarResultado(dir, "a/uno", undefined);
		anotarResultado(dir, "a/uno", "pasajera", 123);
		anotarResultado(dir, "a/uno", "cuenta");
		anotarResultado(dir, "a/uno", "no-pasa");
		anotarResultado(dir, "a/uno", "otra");
		const f = leerObservado(dir).fiabilidad["a/uno"];
		assert.deepEqual({ ...f, ultimaFalla: undefined }, { bien: 2, cuenta: 1, pasajera: 1, otra: 1, ultimaFalla: undefined });
		assert.equal(textoFiabilidad(f), "5 encargos, 2 bien · 1 caída o tiempo agotado · 1 por límite o acceso de la cuenta · 1 otra falla");
		assert.equal(textoFiabilidad(undefined), undefined);
		assert.deepEqual(leerObservado(dir).vistos, ["a/uno", "b/dos", "c/tres"]);
	} finally { borrar(dir, { carpeta: true }); }
});

test("corregir la familia y volver a la deducida", () => {
	const a = corregirFamilia(undefined, "x/modelo", " Qwen ");
	assert.deepEqual(a.familias, { "x/modelo": "qwen" });
	assert.deepEqual(corregirFamilia(a, "x/modelo", undefined).familias, {});
});
