import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { lugaresDeLaSesion, paqueteEnLaVersion } from "../../config/lanzador/aislado.mjs";

type Lugares = { web: string; claude: string };

export function programaDeClaude(lugares: Lugares | undefined = lugaresDeLaSesion()): string | undefined {
	if (!lugares || process.platform !== "win32") return undefined;
	const programa = join(paqueteEnLaVersion(lugares, "@anthropic-ai/claude-agent-sdk-win32-x64"), "claude.exe");
	return existsSync(programa) ? programa : undefined;
}

export const SIN_NAVEGADOR = "nzc-sin-navegador";

export const ambienteParaEntrar = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => ({ ...env, BROWSER: SIN_NAVEGADOR });

export const enlaceDe = (salida: string): string | undefined => /https:\/\/\S+(?=\s)/.exec(salida)?.[0];

export type EstadoClaude = { conectada: boolean; suscripcion?: string; correo?: string };

export function estadoDeClaude(programa: string, env: NodeJS.ProcessEnv = process.env): EstadoClaude {
	const r = spawnSync(programa, ["auth", "status", "--json"], { env, encoding: "utf8", windowsHide: true, timeout: 30_000 });
	try {
		const datos = JSON.parse(r.stdout ?? "") as { loggedIn?: boolean; subscriptionType?: string; email?: string };
		return { conectada: datos.loggedIn === true, suscripcion: datos.subscriptionType, correo: datos.email };
	} catch {
		return { conectada: false };
	}
}

export type Entrada = {
	pegarCodigo: (codigo: string) => void;
	detener: () => void;
	enlace: Promise<string | undefined>;
	terminado: Promise<{ codigo: number | null; salida: string }>;
};

export function entrarEnClaude(programa: string, env: NodeJS.ProcessEnv): Entrada {
	const p = spawn(programa, ["auth", "login", "--claudeai"], { env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
	let salida = "";
	let entregar: (enlace: string | undefined) => void = () => {};
	const enlace = new Promise<string | undefined>((listo) => { entregar = listo; });
	const sumar = (d: unknown) => {
		salida += String(d);
		const visto = enlaceDe(salida);
		if (visto) entregar(visto);
	};
	p.stdout?.on("data", sumar);
	p.stderr?.on("data", sumar);
	const terminado = new Promise<{ codigo: number | null; salida: string }>((listo) => {
		p.on("error", (e) => listo({ codigo: null, salida: `${salida}\n${e.message}` }));
		p.on("exit", (codigo) => listo({ codigo, salida }));
	});
	void terminado.then(() => entregar(undefined));
	return {
		pegarCodigo: (codigo) => { p.stdin?.write(`${codigo.trim()}\n`); },
		detener: () => {
			if (p.exitCode !== null || !p.pid) return;
			spawnSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
		},
		enlace,
		terminado,
	};
}

export function salirDeClaude(programa: string, env: NodeJS.ProcessEnv = process.env): boolean {
	return spawnSync(programa, ["auth", "logout"], { env, windowsHide: true, timeout: 30_000, stdio: "ignore" }).status === 0;
}

export const ultimaLinea = (texto: string) =>
	texto
		.replace(/\x1b\[[0-9;]*m/g, "")
		.split(/\r?\n/)
		.map((l) => l.replace(/^Paste code here if prompted >/i, "").trim())
		.filter(Boolean)
		.at(-1) ?? "";
