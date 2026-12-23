import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";
import { modelosDePi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const PI = rutaDePi();
const SALTO = { skip: !PI && "Pi no está instalado" };
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };
const conPi = async () => {
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
};

test("un encargo de 40 mil letras llega entero al ayudante, con sus comillas y tildes", SALTO, async () => {
	await conPi();
	const t = await abrirTuberiaFalsa();
	const agente = mkdtempSync(join(tmpdir(), "encargo-largo-"));
	const antes = { dir: process.env.PI_CODING_AGENT_DIR, argv: process.argv[1] };
	try {
		writeFileSync(join(agente, "models.json"), JSON.stringify(modelosDePi(t.base)));
		process.env.PI_CODING_AGENT_DIR = agente;
		process.argv[1] = PI;
		const { correr } = await import("../lib/subagentes.ts");
		const modelo = { provider: "tuberia-falsa", id: "falsa-alfa", reasoning: false, baseUrl: t.base };
		const ctx = { cwd: agente, hasUI: false, ui: { notify: () => {} }, model: modelo, modelRegistry: { find: () => modelo, getAvailable: () => [modelo] } };
		const encargo = `Inicio «ñandú» "S/ 90".\n${"El botón dice \"Reservar\".\n".repeat(1600)}FIN DEL ENCARGO`;
		assert.ok(encargo.length > 40_000);
		t.sumarGuion({ modelo: "falsa-alfa", texto: "leído" });
		const r = await correr({ id: "explorador", nombre: "explorador", nivel: "ejecucion", herramientas: ["read"], instrucciones: "", escritor: false, archivo: "" }, encargo, ctx, "off");
		assert.equal(r.ok, true, r.error);
		const recibido = t.pedidos.at(-1).mensajes.filter((m) => m.role === "user").map((m) => (typeof m.content === "string" ? m.content : m.content.map((c) => c.text ?? "").join(""))).join("");
		assert.ok(recibido.includes(encargo), `llegaron ${recibido.length} letras`);
	} finally {
		if (antes.dir === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = antes.dir;
		process.argv[1] = antes.argv;
		await t.cerrar();
		borrar(agente, { carpeta: true });
	}
});

test("al reabrir la sesión, quien revisa recibe el plan completo que recibió quien construyó", SALTO, async () => {
	await conPi();
	const { default: riesgo } = await import("../extensions/riesgo.ts");
	const oyentes = { session_start: [], tool_call: [] };
	riesgo({ on: (nombre, fn) => oyentes[nombre]?.push(fn), registerTool: () => {}, appendEntry: () => {} });
	const carpeta = mkdtempSync(join(tmpdir(), "plan-reabierto-"));
	try {
		const plan = `Plan start.\n${"One more point of the plan.\n".repeat(1000)}ACCEPTANCE: avanzado 6 = S/ 594`;
		const rama = [
			{ type: "message", message: { role: "user", content: [{ type: "text", text: "Crea la página" }] } },
			{ type: "message", message: { role: "assistant", content: [{ type: "toolCall", name: "delegar", arguments: { motivo: "construir", encargo: plan } }] } },
		];
		const ctx = { cwd: carpeta, hasUI: false, sessionManager: { getEntries: () => rama, getBranch: () => rama } };
		for (const fn of oyentes.session_start) await fn({}, ctx);
		const input = { motivo: "verificar", puesto: "verificador", encargo: "Built index.html." };
		for (const fn of oyentes.tool_call) await fn({ toolName: "delegar", input }, ctx);
		assert.ok(input.encargo.includes(`<plan>\n${plan}\n</plan>`), "el plan va entero");
		assert.match(input.encargo, /<person_request>\nCrea la página\n<\/person_request>/);
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});

function sesionDeRiesgo(riesgo, carpeta, rama = []) {
	const oyentes = { session_start: [], tool_call: [], tool_result: [] };
	riesgo({ on: (nombre, fn) => oyentes[nombre]?.push(fn), registerTool: () => {}, appendEntry: () => {} });
	const ctx = { cwd: carpeta, hasUI: false, sessionManager: { getEntries: () => rama, getBranch: () => rama } };
	const llamar = async (cual, evento) => {
		const salidas = [];
		for (const fn of oyentes[cual]) {
			const r = await fn(evento, ctx);
			if (r?.block) return r;
			if (r) salidas.push(r);
		}
		return salidas.at(-1);
	};
	return { empezar: () => llamar("session_start", {}), llamar };
}
const texto = (text) => [{ type: "text", text }];

test("lo que escribe quien construye también fija el riesgo: un cambio de pagos no se sube sin revisión", SALTO, async () => {
	await conPi();
	const { default: riesgo } = await import("../extensions/riesgo.ts");
	const carpeta = mkdtempSync(join(tmpdir(), "riesgo-del-equipo-"));
	const git = (...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd: carpeta, stdio: "ignore" });
	try {
		git("init", "-b", "main");
		writeFileSync(join(carpeta, "leeme.md"), "x\n");
		git("add", "-A");
		git("commit", "-m", "inicio");
		const s = sesionDeRiesgo(riesgo, carpeta);
		await s.empezar();
		writeFileSync(join(carpeta, "pagos.ts"), "export const cobrar = (monto: number) => fetch('/pagos', { method: 'POST', body: String(monto) });\n");
		const r = await s.llamar("tool_result", { toolName: "delegar", toolCallId: "1", isError: false, input: { motivo: "construir" }, content: texto("Delegated (construir): 1/1 finished"), details: { corrieron: 1 } });
		assert.match(r?.content.at(-1).text ?? "", /ODD/);
		git("add", "-A");
		git("commit", "-m", "pagos");
		assert.equal((await s.llamar("tool_call", { toolName: "bash", toolCallId: "2", input: { command: "git push origin main" } }))?.block, true);
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});

test("una revisión que se corta con error también cuenta para el tope; una que no llegó a empezar, no", SALTO, async () => {
	await conPi();
	const { default: riesgo } = await import("../extensions/riesgo.ts");
	const carpeta = mkdtempSync(join(tmpdir(), "revision-cortada-"));
	try {
		const s = sesionDeRiesgo(riesgo, carpeta);
		await s.empezar();
		const revisar = async (corrieron, t) => {
			const input = { motivo: "verificar", puesto: "verificador", encargo: "Built." };
			const freno = await s.llamar("tool_call", { toolName: "delegar", toolCallId: "v", input });
			if (freno?.block) return freno.reason;
			await s.llamar("tool_result", { toolName: "delegar", toolCallId: "v", isError: true, input, content: texto(t), details: { corrieron } });
			return undefined;
		};
		assert.equal(await revisar(0, "Not delegated: x"), undefined);
		assert.equal(await revisar(0, "Not delegated: x"), undefined);
		assert.equal(await revisar(1, "Delegated (verificar): 0/1 finished"), undefined);
		assert.equal(await revisar(1, "Delegated (verificar): 0/1 finished"), undefined);
		assert.match(await revisar(0, "") ?? "", /2 reviews ended without finishing/);
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});

test("un encargo rechazado no cambia el plan que recibe quien revisa", SALTO, async () => {
	await conPi();
	const { default: riesgo } = await import("../extensions/riesgo.ts");
	const carpeta = mkdtempSync(join(tmpdir(), "plan-rechazado-"));
	try {
		const s = sesionDeRiesgo(riesgo, carpeta);
		await s.empezar();
		const construir = async (id, encargo, respuesta) => {
			const input = { motivo: "construir", puesto: "trabajador", encargo };
			await s.llamar("tool_call", { toolName: "delegar", toolCallId: id, input });
			await s.llamar("tool_result", { toolName: "delegar", toolCallId: id, isError: respuesta.startsWith("Not"), input, content: texto(respuesta), details: {} });
		};
		await construir("1", "Leave the field empty.", "Delegated (construir): 1/1 finished");
		await construir("2", "Preselect rice.", "Not delegated: declare the files.");
		const input = { motivo: "verificar", puesto: "verificador", encargo: "Built." };
		await s.llamar("tool_call", { toolName: "delegar", toolCallId: "3", input });
		assert.match(input.encargo, /<plan>\nLeave the field empty\.\n<\/plan>/);
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});
