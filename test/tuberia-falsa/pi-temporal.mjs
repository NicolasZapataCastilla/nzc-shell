import { spawn } from "node:child_process";
import { borrar } from "../../lib/borrar.ts";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MODELOS_FALSOS } from "./servidor.mjs";

export const PROVEEDOR_FALSO = "tuberia-falsa";

export function rutaDePi() {
	const ruta = join(process.env.APPDATA ?? "", "npm", "node_modules", "@earendil-works", "pi-coding-agent", "dist", "bundle", "cli.js");
	return existsSync(ruta) ? ruta : undefined;
}

export const modelosDePi = (base, proveedor = PROVEEDOR_FALSO) => ({
	providers: {
		[proveedor]: {
			name: "Tubería falsa (pruebas)",
			baseUrl: base,
			api: "openai-completions",
			apiKey: "sin-clave",
			models: MODELOS_FALSOS.map((m) => ({ id: m.id, name: m.id, input: ["text"], contextWindow: 32000, maxTokens: 1000, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } })),
		},
	},
});

export async function conversarConPi({ base, modelo = "falsa-alfa", mensaje, esperaMs = 60_000, extra = [] }) {
	const pi = rutaDePi();
	if (!pi) throw new Error("Pi no está instalado");
	const carpeta = mkdtempSync(join(tmpdir(), "pi-tuberia-falsa-"));
	const agente = join(carpeta, "agente");
	const trabajo = join(carpeta, "trabajo");
	mkdirSync(agente);
	mkdirSync(trabajo);
	writeFileSync(join(agente, "models.json"), JSON.stringify(modelosDePi(base), null, 2));
	const args = [pi, "--print", "--no-session", "--offline", "-ne", "-ns", "-np", "-nc", "--no-mcp", "--no-themes", "--provider", PROVEEDOR_FALSO, "--model", modelo, ...extra, mensaje];
	try {
		return await new Promise((resolver, rechazar) => {
			const p = spawn(process.execPath, args, { cwd: trabajo, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PI_CODING_AGENT_DIR: agente, PI_OFFLINE: "1", PI_SKIP_VERSION_CHECK: "1", PI_TELEMETRY: "0" } });
			let salida = "";
			let errores = "";
			p.stdout.on("data", (d) => (salida += d));
			p.stderr.on("data", (d) => (errores += d));
			const reloj = setTimeout(() => { p.kill(); rechazar(new Error(`Pi no terminó en ${esperaMs} ms`)); }, esperaMs);
			p.on("error", rechazar);
			p.on("close", (codigo) => { clearTimeout(reloj); resolver({ codigo, salida, errores }); });
		});
	} finally {
		borrar(carpeta, { carpeta: true });
	}
}
