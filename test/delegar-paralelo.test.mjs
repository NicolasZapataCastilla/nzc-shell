import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { borrar } from "../lib/borrar.ts";
import { rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const PI = rutaDePi();
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };

const puestos = [{ id: "trabajador", nombre: "trabajador", descripcion: "escribe", herramientas: ["read", "write"], instrucciones: "", escritor: true, archivo: "" }];
const tareas = [
	{ puesto: "trabajador", titulo: "Exportar ventas", encargo: "Write the export.", archivos: ["src/exportar.mjs"] },
	{ puesto: "trabajador", titulo: "Importar ventas", encargo: "Write the import.", archivos: ["src/importar.mjs"] },
];

test("acuerdo y titulo: se admiten con tareas en paralelo y acuerdo se rechaza en los otros modos", { skip: !PI && "Pi no está instalado" }, async () => {
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	const { admitir } = await import("../extensions/delegar.ts");
	assert.equal(admitir({ motivo: "escribir_en_paralelo", tareas, acuerdo: "Rows are fecha;producto;cantidad." }, puestos), undefined);
	assert.equal(admitir({ motivo: "escribir_en_paralelo", tareas }, puestos), undefined, "sin acuerdo también: hay tareas que no comparten nada");
	assert.match(admitir({ motivo: "contexto", puesto: "trabajador", encargo: "x", archivos: ["a.mjs"], acuerdo: "y" }, puestos) ?? "", /acuerdo is only for tareas/);
	assert.match(admitir({ motivo: "contexto", cadena: tareas, acuerdo: "y" }, puestos) ?? "", /acuerdo is only for tareas/);
});

test("delegar corre de a una, así dos revisiones no se pisan la foto previa", { skip: !PI && "Pi no está instalado" }, async () => {
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	const { default: delegar } = await import("../extensions/delegar.ts");
	const herramientas = [];
	delegar({ registerTool: (h) => herramientas.push(h), on: () => {}, getThinkingLevel: () => "medium" });
	assert.equal(herramientas.find((h) => h.name === "delegar")?.executionMode, "sequential");
});

async function conDelegarDePrueba(probar) {
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	const { default: delegar } = await import("../extensions/delegar.ts");
	const herramientas = [];
	delegar({ registerTool: (h) => herramientas.push(h), on: () => {}, getThinkingLevel: () => "medium" });
	const temporal = mkdtempSync(join(tmpdir(), "cadena-prueba-"));
	mkdirSync(join(temporal, "agente", "agents"), { recursive: true });
	writeFileSync(join(temporal, "agente", "agents", "verificador.md"), ["---", "name: verificador", "description: revisa", "tools: read", "---", "Revisa.", ""].join("\n"));
	const antes = { TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR, PI_CODING_AGENT_DIR: process.env.PI_CODING_AGENT_DIR };
	const cwdAntes = process.cwd();
	process.env.PI_CODING_AGENT_DIR = join(temporal, "agente");
	process.env.TEMP = process.env.TMP = process.env.TMPDIR = temporal;
	try {
		const herramienta = herramientas.find((h) => h.name === "delegar");
		await probar({ temporal, ejecutar: (params, ctx) => herramienta.execute("1", params, undefined, () => {}, ctx) });
	} finally {
		process.chdir(cwdAntes);
		for (const [k, v] of Object.entries(antes)) {
			if (v === undefined) delete process.env[k];
			else process.env[k] = v;
		}
		borrar(temporal, { carpeta: true });
	}
}

const RIESGO = "4 concurrency: cleanup on error";
const carpetaDelVerificador = (temporal) => readdirSync(temporal).find((n) => n.startsWith("oa-verificador-"));

async function cadenaQueFalla(alFallar, revisar) {
	await conDelegarDePrueba(async ({ temporal, ejecutar }) => {
		let lecturas = 0;
		const ctx = {
			hasUI: false,
			get cwd() {
				if (++lecturas >= 2) {
					const carpeta = carpetaDelVerificador(temporal);
					if (carpeta) alFallar?.(join(temporal, carpeta));
					throw new Error("falla del paso");
				}
				return temporal;
			},
		};
		await assert.rejects(ejecutar({ motivo: "verificar", riesgo: RIESGO, cadena: [{ puesto: "verificador", encargo: "Check it." }] }, ctx), /falla del paso/);
		revisar(temporal);
	});
}

test("una cadena del verificador que lanza no deja su carpeta temporal y devuelve el error original", { skip: !PI && "Pi no está instalado" }, async () => {
	await cadenaQueFalla(undefined, (temporal) => assert.deepEqual(readdirSync(temporal).filter((n) => n.startsWith("oa-")), []));
});

const SOLO_WINDOWS = { skip: (!PI && "Pi no está instalado") || (process.platform !== "win32" && "solo Windows impide borrar la carpeta actual") };

test("si la carpeta del verificador no se puede borrar, igual vuelve el error original", SOLO_WINDOWS, async () => {
	await cadenaQueFalla((carpeta) => process.chdir(carpeta), () => {});
});

test("si el tablero falla al crearse y la carpeta del verificador no se puede borrar, igual vuelve el error original", SOLO_WINDOWS, async () => {
	await conDelegarDePrueba(async ({ temporal, ejecutar }) => {
		const tareas = [
			{ puesto: "verificador", encargo: "Check A.", archivos: [10n] },
			{ puesto: "verificador", encargo: "Check B." },
		];
		const params = {
			motivo: "verificar",
			riesgo: RIESGO,
			get tareas() {
				const carpeta = carpetaDelVerificador(temporal);
				if (carpeta) process.chdir(join(temporal, carpeta));
				return tareas;
			},
		};
		await assert.rejects(ejecutar(params, { hasUI: false, cwd: temporal }), /BigInt/);
	});
});
