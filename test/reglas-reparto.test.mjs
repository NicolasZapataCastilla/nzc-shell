import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import { leerObservado } from "../lib/postulantes.ts";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { anotarAutor, autoresDeLaConversacion, modelosQueEscribieron, candidatos, clasificarFalla, dejaLaCuenta, enPausa, esfuerzoPosible, olvidarAutores, PAUSA_CUENTA_MS, PAUSA_PASAJERA_MS, pausar, revisarReparto } from "../lib/reglas-reparto.ts";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";
import { modelosDePi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

delete process.env.OA_SUBAGENTE;

const ahora = new Date(2026, 10, 23, 10, 0).getTime();

test("cuándo se pasa al respaldo: cuenta, pasajera, o no pasa", () => {
	for (const e of ["429 Rate limit reached for requests", "You have hit your usage limit", "401 Incorrect API key provided", "insufficient_balance"]) assert.equal(clasificarFalla(e), "cuenta", e);
	for (const e of ["529 overloaded_error", "500 The server had an error", "fetch failed", "Connection error.", "ETIMEDOUT", "Request timed out"]) assert.equal(clasificarFalla(e), "pasajera", e);
	for (const e of ["400 This model's maximum context length is 1000 tokens.", "prompt is too long", "invalid_request_error: malformed", "se detuvo: pasó su tope de 50 tokens en este encargo"]) assert.equal(clasificarFalla(e), "no-pasa", e);
	assert.equal(clasificarFalla("algo raro"), undefined);
	assert.equal(clasificarFalla(undefined), undefined);
});

test("un modelo que ya no existe pasa al respaldo y queda en pausa solo él, como una falla pasajera", () => {
	for (const e of ['404 {"type":"error","error":{"type":"not_found_error","message":"model: claude-opus-4-0"}}', "Model not found: claude-viejo", "The model `gpt-viejo` does not exist", "unknown model: deepseek-viejo", "400 invalid_request_error: Model Not Exist"]) assert.equal(clasificarFalla(e), "pasajera", e);
	for (const e of ["ENOENT: the file src/caja.ts does not exist", "404 page not found", "File not found error: src/caja.ts", "The model tried to read x but the file does not exist"]) assert.equal(clasificarFalla(e), undefined, `${e}: no habla del modelo`);
});

test("la pausa: la cuenta entera 30 min tras un límite; solo el modelo 2 min tras una falla pasajera; compartida en disco", () => {
	const dir = mkdtempSync(join(tmpdir(), "pausas-"));
	try {
		pausar(dir, "cuenta-a/m1", "cuenta", ahora);
		assert.equal(enPausa(dir, "cuenta-a/m2", ahora), ahora + PAUSA_CUENTA_MS, "otro modelo de la misma cuenta también");
		assert.equal(enPausa(dir, "cuenta-a/m2", ahora + PAUSA_CUENTA_MS + 1), undefined, "vence");
		pausar(dir, "cuenta-b/m1", "pasajera", ahora);
		assert.equal(enPausa(dir, "cuenta-b/m1", ahora), ahora + PAUSA_PASAJERA_MS);
		assert.equal(enPausa(dir, "cuenta-b/m2", ahora), undefined, "la falla pasajera no pausa la cuenta");
	} finally { borrar(dir, { carpeta: true }); }
});

test("la prioridad por nivel: en el aviso dejan la cuenta Servicio y Ejecución; en el tope, todos", () => {
	assert.equal(dejaLaCuenta("servicio", "aviso"), true);
	assert.equal(dejaLaCuenta("ejecucion", "aviso"), true);
	assert.equal(dejaLaCuenta("control", "aviso"), false);
	assert.equal(dejaLaCuenta("direccion", "aviso"), false);
	assert.equal(dejaLaCuenta("control", "tope"), true);
	assert.equal(dejaLaCuenta("ejecucion", "libre"), false);
	assert.equal(dejaLaCuenta("ejecucion", undefined), false, "una cuenta sin lectura no frena");
});

test("el esfuerzo más cercano que admite el modelo, y si cambió", () => {
	assert.deepEqual(esfuerzoPosible("high", { reasoning: true }), { esfuerzo: "high", cambio: false });
	assert.deepEqual(esfuerzoPosible("medium", { reasoning: false }), { esfuerzo: "off", cambio: true });
	assert.deepEqual(esfuerzoPosible("xhigh", { reasoning: true }), { esfuerzo: "high", cambio: true }, "xhigh solo si el modelo lo declara");
	assert.deepEqual(esfuerzoPosible("xhigh", { reasoning: true, thinkingLevelMap: { xhigh: "xhigh" } }), { esfuerzo: "xhigh", cambio: false });
	assert.deepEqual(esfuerzoPosible("low", { reasoning: true, thinkingLevelMap: { low: null, minimal: null } }), { esfuerzo: "medium", cambio: true });
	assert.deepEqual(esfuerzoPosible(undefined, { reasoning: true }), { esfuerzo: undefined, cambio: false });
});

test("a quién se le pide: salta pausa, carpeta sensible y cupo; quien revisa pone primero otra familia", () => {
	const pasos = [{ ocupa: "nube/claude-x" }, { ocupa: "nube/gpt-x" }, { ocupa: "local/qwen-x" }];
	const base = { pausa: () => undefined, cupo: () => undefined, sensible: false, esLocal: (m) => m.startsWith("local/") };
	assert.deepEqual(candidatos(pasos, base).map((c) => c.salto), [undefined, undefined, undefined]);
	assert.match(candidatos(pasos, { ...base, pausa: (m) => (m === "nube/claude-x" ? ahora : undefined) })[0].salto, /en pausa hasta/);
	assert.deepEqual(candidatos(pasos, { ...base, sensible: true }).map((c) => !!c.salto), [true, true, false], "en carpeta sensible, solo lo local");
	assert.match(candidatos(pasos, { ...base, nivel: "ejecucion", cupo: (m) => (m.includes("claude") ? "aviso" : "libre") })[0].salto, /aviso del cupo/);
	assert.equal(candidatos(pasos, { ...base, nivel: "control", cupo: () => "aviso" })[0].salto, undefined, "control sigue en el aviso");
	assert.equal(candidatos([{ ocupa: "nube/claude-x" }], { ...base, nivel: "servicio", cupo: () => "aviso" })[0].salto, undefined, "una sola cuenta en el aviso: sigue");
	assert.deepEqual(candidatos([{ ocupa: "nube/claude-x" }, { ocupa: "nube/claude-y" }], { ...base, nivel: "ejecucion", cupo: () => "aviso" }).map((c) => c.salto), [undefined, undefined], "su respaldo es de la misma cuenta: sigue");
	assert.match(candidatos([{ ocupa: "nube/claude-x" }], { ...base, nivel: "servicio", cupo: () => "tope" })[0].salto, /tope del cupo/, "en el tope la deja igual");
	assert.deepEqual(candidatos(pasos, { ...base, autores: new Set(["claude"]) }).map((c) => c.ocupa), ["nube/gpt-x", "local/qwen-x", "nube/claude-x"]);
	assert.deepEqual(candidatos([{ ocupa: "nube/claude-x" }], { ...base, autores: new Set(["claude"]) }).map((c) => c.ocupa), ["nube/claude-x"], "con una sola familia, la misma");
	const sinTercero = [{ ocupa: "nube/claude-opus" }, { ocupa: "nube/gpt-sol" }];
	assert.deepEqual(candidatos(sinTercero, { ...base, autores: new Set(["claude"]), escribieron: new Set(["nube/claude-sonnet", "nube/gpt-sol"]) }).map((c) => c.ocupa), ["nube/claude-opus", "nube/gpt-sol"], "quien planificó no se revisa solo: antes, otro modelo aunque comparta familia con quien construyó");
	assert.deepEqual(candidatos(pasos, { ...base, autores: new Set(["claude"]), escribieron: new Set(["nube/claude-x"]) }).map((c) => c.ocupa), ["nube/gpt-x", "local/qwen-x", "nube/claude-x"], "con un tercero libre, sigue primero la otra familia");
});

test("al trabajar, el respaldo pasa primero a la suscripción con la que no se conversa; el primero no se mueve", () => {
	const base = { pausa: () => undefined, cupo: () => undefined, sensible: false, esLocal: () => false };
	const pasos = [{ ocupa: "deepseek/deepseek-flash" }, { ocupa: "claude-bridge/claude-sonnet-5-5" }, { ocupa: "openai-codex/gpt-6.1-terra" }];
	assert.deepEqual(candidatos(pasos, { ...base, nivel: "ejecucion", conversacion: "claude" }).map((c) => c.ocupa), ["deepseek/deepseek-flash", "openai-codex/gpt-6.1-terra", "claude-bridge/claude-sonnet-5-5"]);
	assert.deepEqual(candidatos(pasos, { ...base, nivel: "ejecucion", conversacion: "gpt" }).map((c) => c.ocupa), pasos.map((p) => p.ocupa), "conversando con ChatGPT queda como está");
	assert.deepEqual(candidatos(pasos, { ...base, nivel: "ejecucion" }).map((c) => c.ocupa), pasos.map((p) => p.ocupa), "sin conversación conocida, el orden guardado");
});

test("quién escribió: se anota y se olvida al empezar otra conversación", () => {
	olvidarAutores();
	anotarAutor("gpt");
	anotarAutor("gpt");
	assert.deepEqual([...autoresDeLaConversacion()], ["gpt"]);
	anotarAutor("gpt", "nube/gpt-sol");
	assert.deepEqual([...modelosQueEscribieron()], ["nube/gpt-sol"]);
	olvidarAutores();
	assert.equal(autoresDeLaConversacion().size, 0);
	assert.equal(modelosQueEscribieron().size, 0);
});

test("la revisión del reparto: sin modelo conectado, Verificador sin otra familia, respaldo largo y fijado roto", () => {
	const a = {
		repartos: { Diario: {
			verificador: { ocupa: "c/claude-a", respaldo: [{ ocupa: "c/claude-b" }] },
			explorador: { ocupa: "x/nada", respaldo: [1, 2, 3, 4, 5].map((n) => ({ ocupa: `p/m${n}` })) },
		} },
		fijados: { "C:/t": "NoExiste" },
	};
	const avisos = revisarReparto(a, [{ modelo: "c/claude-a" }, { modelo: "c/claude-b" }, { modelo: "o/gpt-a" }]);
	assert.ok(avisos.some((x) => /el Medio solo tiene modelos de un proveedor/.test(x)));
	assert.ok(avisos.some((x) => /explorador: el respaldo tiene más de 4/.test(x)));
	assert.ok(avisos.some((x) => /explorador: ninguno de sus modelos está conectado/.test(x)));
	assert.ok(avisos.some((x) => /fijada a la asignación "NoExiste"/.test(x)));
	assert.deepEqual(revisarReparto({ repartos: { D: { verificador: { ocupa: "c/claude-a", respaldo: [{ ocupa: "o/gpt-a" }] } } } }, [{ modelo: "c/claude-a" }, { modelo: "o/gpt-a" }]), []);
});

const PI = rutaDePi();
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };

test("delegar cumple las reglas con dos proveedores falsos", { skip: !PI && "Pi no está instalado" }, async () => {
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	const t = await abrirTuberiaFalsa();
	const agente = mkdtempSync(join(tmpdir(), "delegar-reglas-"));
	const trabajo = mkdtempSync(join(tmpdir(), "delegar-trabajo-"));
	const antes = { dir: process.env.PI_CODING_AGENT_DIR, argv: process.argv[1] };
	try {
		const a = modelosDePi(t.base, "falsa-a").providers["falsa-a"];
		const b = modelosDePi(t.base, "falsa-b").providers["falsa-b"];
		writeFileSync(join(agente, "models.json"), JSON.stringify({ providers: { "falsa-a": { ...a, models: a.models.filter((m) => m.id === "falsa-alfa") }, "falsa-b": { ...b, models: b.models.filter((m) => m.id === "falsa-beta") } } }));
		const fila = (tope) => ({ ocupa: "falsa-a/falsa-alfa", respaldo: [{ ocupa: "falsa-b/falsa-beta" }], ...(tope ? { tope } : {}) });
		const reparto = (extra = {}) => writeFileSync(join(agente, "reparto.json"), JSON.stringify({ activo: "D", repartos: { D: { explorador: fila(), verificador: fila(), ...extra } } }));
		reparto();
		process.env.PI_CODING_AGENT_DIR = agente;
		process.argv[1] = PI;
		const { correr } = await import("../lib/subagentes.ts");
		const modelos = [{ provider: "falsa-a", id: "falsa-alfa", reasoning: false, baseUrl: t.base }, { provider: "falsa-b", id: "falsa-beta", reasoning: false, baseUrl: t.base }];
		const avisos = [];
		const ctx = { cwd: trabajo, hasUI: false, ui: { notify: (x) => avisos.push(x) }, model: modelos[0], modelRegistry: { find: (p, id) => modelos.find((m) => m.provider === p && m.id === id), getAvailable: () => modelos } };
		const puesto = (id, nivel) => ({ id, nombre: id, nivel, herramientas: ["read"], instrucciones: "", escritor: false, archivo: "" });

		t.sumarGuion({ modelo: "falsa-alfa", error: 429 }, { modelo: "falsa-alfa", texto: "alfa tras reintentar" });
		const r0 = await correr(puesto("explorador", "ejecucion"), "mira", ctx, "off");
		assert.equal(r0.ok, true, r0.error);
		assert.match(r0.texto, /alfa tras reintentar/);
		assert.equal(enPausa(agente, "falsa-a/falsa-alfa"), undefined);
		t.pedidos.length = 0;

		t.sumarGuion({ modelo: "falsa-alfa", error: 401 }, { modelo: "falsa-beta", texto: "informe de beta" });
		const r1 = await correr(puesto("explorador", "ejecucion"), "mira", ctx, "off");
		assert.equal(r1.ok, true, r1.error);
		assert.match(r1.texto, /informe de beta/);
		assert.deepEqual(t.pedidos.map((p) => p.modelo), ["falsa-alfa", "falsa-beta"]);
		assert.ok(enPausa(agente, "falsa-a/falsa-alfa"), "alfa en pausa");

		t.sumarGuion({ modelo: "falsa-beta", texto: "otra vez beta" });
		const r2 = await correr(puesto("explorador", "ejecucion"), "mira", ctx, "off");
		assert.equal(r2.ok, true, r2.error);
		assert.deepEqual(t.pedidos.slice(2).map((p) => p.modelo), ["falsa-beta"]);
		borrar(join(agente, "pausas.json"));

		olvidarAutores();
		anotarAutor("falsa-alfa");
		t.sumarGuion({ modelo: "falsa-beta", texto: "revisado por beta" });
		const r3 = await correr(puesto("verificador", "control"), "revisa", ctx, "off");
		assert.equal(r3.ok, true, r3.error);
		assert.deepEqual(t.pedidos.slice(3).map((p) => p.modelo), ["falsa-beta"]);

		t.sumarGuion({ modelo: "falsa-alfa", error: 400 });
		const r4 = await correr(puesto("explorador", "ejecucion"), "mira", ctx, "off");
		assert.equal(r4.ok, false);
		assert.match(r4.error, /context length/i);
		assert.deepEqual(t.pedidos.slice(4).map((p) => p.modelo), ["falsa-alfa"], "beta no se usó");
		assert.equal(enPausa(agente, "falsa-a/falsa-alfa"), undefined, "y no se pausa");

		reparto({ explorador: fila(50) });
		t.sumarGuion({ modelo: "falsa-alfa", texto: "una respuesta" });
		const r5 = await correr(puesto("explorador", "ejecucion"), "mira", ctx, "off");
		assert.equal(r5.ok, false);
		assert.match(r5.error, /tope de 50 tokens/);
		assert.deepEqual(t.pedidos.slice(5).map((p) => p.modelo), ["falsa-alfa"]);

		reparto();
		pausar(agente, "falsa-a/falsa-alfa", "cuenta");
		pausar(agente, "falsa-b/falsa-beta", "cuenta");
		const r6 = await correr(puesto("explorador", "ejecucion"), "mira", ctx, "off");
		assert.equal(r6.ok, false);
		assert.match(r6.error, /sin modelo disponible para el puesto explorador: .*en pausa/);
		assert.equal(t.pedidos.length, 6, "no llamó a nadie");

		borrar(join(agente, "pausas.json"));
		const git = (...a) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@local", "-c", "core.hooksPath=", ...a], { cwd: trabajo, encoding: "utf8" });
		git("init", "-q", "-b", "main");
		writeFileSync(join(trabajo, "a.md"), "uno\n");
		git("add", "-A");
		git("commit", "-q", "-m", "Inicio");
		reparto({ trabajador: fila() });
		const escritor = { ...puesto("trabajador", "ejecucion"), herramientas: ["read", "edit", "write"], escritor: true };
		t.sumarGuion({ modelo: "falsa-alfa", error: 401 }, { modelo: "falsa-beta", texto: "escrito por beta" });
		const r7 = await correr(escritor, "escribe", ctx, "off");
		assert.equal(r7.ok, true, r7.error);
		assert.deepEqual(t.pedidos.slice(6).map((p) => p.modelo), ["falsa-alfa", "falsa-beta"]);
		borrar(join(agente, "pausas.json"));
		t.sumarGuion({ modelo: "falsa-alfa", error: 401, demora: 2500 });
		const aMedias = setTimeout(() => writeFileSync(join(trabajo, "a.md"), "uno\ncambio a medias\n"), 800);
		const r8 = await correr(escritor, "escribe", ctx, "off");
		clearTimeout(aMedias);
		assert.equal(r8.ok, false);
		assert.match(r8.error, /cambios a medias/);
		assert.deepEqual(t.pedidos.slice(8).map((p) => p.modelo), ["falsa-alfa"], "beta no pisó lo que quedó");

		const { fiabilidad } = leerObservado(agente);
		assert.deepEqual({ ...fiabilidad["falsa-a/falsa-alfa"], ultimaFalla: undefined }, { bien: 1, cuenta: 3, pasajera: 0, otra: 0, ultimaFalla: undefined });
		assert.deepEqual(fiabilidad["falsa-b/falsa-beta"], { bien: 4, cuenta: 0, pasajera: 0, otra: 0 });

		borrar(join(agente, "pausas.json"));
		reparto();
		const lineas = [];
		const conPantalla = { ...ctx, hasUI: true, ui: { notify: (x, tipo) => lineas.push([x, tipo]) } };
		t.sumarGuion({ modelo: "falsa-alfa", texto: "con fila" }, { modelo: "falsa-alfa", texto: "sin fila" });
		assert.equal((await correr(puesto("explorador", "ejecucion"), "mira", conPantalla, "off")).ok, true);
		assert.equal((await correr(puesto("redactor-x", "servicio"), "mira", conPantalla, "off")).ok, true);
		assert.deepEqual(lineas.filter(([x]) => x.startsWith("▸ ")), [["▸ explorador con falsa-alfa", "info"], ["▸ redactor-x con falsa-alfa (el de tu conversación: no tiene uno asignado)", "info"]]);
	} finally {
		if (antes.dir === undefined) delete process.env.PI_CODING_AGENT_DIR; else process.env.PI_CODING_AGENT_DIR = antes.dir;
		process.argv[1] = antes.argv;
		await t.cerrar();
		borrar(agente, { carpeta: true });
		borrar(trabajo, { carpeta: true });
	}
});

test("la sesión: carpeta sensible frena al Principal en la nube, anota quién escribe y crea el reparto inicial con Claude", { skip: !PI && "Pi no está instalado" }, async () => {
	const agente = mkdtempSync(join(tmpdir(), "reparto-sesion-"));
	const sensible = mkdtempSync(join(tmpdir(), "reparto-sensible-"));
	const antes = process.env.PI_CODING_AGENT_DIR;
	try {
		process.env.PI_CODING_AGENT_DIR = agente;
		(await import("node:fs")).mkdirSync(join(sensible, ".nzc-shell"));
		writeFileSync(join(sensible, ".nzc-shell", "carpeta.json"), JSON.stringify({ sensible: true }));
		const { default: reparto } = await import("../extensions/reparto.ts");
		const manejadores = new Map();
		reparto({ on: (n, f) => manejadores.set(n, f), registerCommand: () => {} });
		const avisos = [];
		const nube = { provider: "nube", id: "gpt-x", baseUrl: "https://api.ejemplo.com/v1" };
		const local = { provider: "local", id: "qwen-x", baseUrl: "http://127.0.0.1:8080/v1" };
		const ctx = (cwd, model) => ({ cwd, model, hasUI: true, ui: { notify: (x) => avisos.push(x) }, modelRegistry: { getAll: () => [], find: () => undefined } });
		assert.equal(manejadores.get("input")({ text: "hola", source: "interactive" }, ctx(sensible, nube)).action, "handled");
		assert.match(avisos.at(-1), /trabajo sensible/);
		assert.equal(manejadores.get("input")({ text: "hola", source: "interactive" }, ctx(sensible, local)).action, "continue");
		assert.equal(manejadores.get("input")({ text: "hola", source: "interactive" }, ctx(agente, nube)).action, "continue", "fuera de la carpeta sensible, sigue");
		manejadores.get("session_start")({ reason: "new" }, ctx(agente, nube));
		manejadores.get("tool_call")({ toolName: "write", input: {} }, ctx(agente, nube));
		manejadores.get("tool_call")({ toolName: "read", input: {} }, ctx(agente, local));
		assert.deepEqual([...autoresDeLaConversacion()], ["gpt"], "solo quien escribió");
		manejadores.get("session_start")({ reason: "new" }, ctx(agente, nube));
		assert.equal(autoresDeLaConversacion().size, 0, "otra conversación olvida a los autores");
		assert.equal(existsSync(join(agente, "reparto.json")), false, "sin Claude no se crea reparto");
	} finally {
		if (antes === undefined) delete process.env.PI_CODING_AGENT_DIR; else process.env.PI_CODING_AGENT_DIR = antes;
		borrar(agente, { carpeta: true });
		borrar(sensible, { carpeta: true });
	}
});
