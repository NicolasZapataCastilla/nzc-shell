import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { escribirSeguro } from "./escribir.ts";
import { dirname, join, resolve } from "node:path";

export type Nivel = "direccion" | "control" | "ejecucion" | "servicio";
export type Paso = { ocupa: string; esfuerzo?: string };
export type Fila = Paso & { respaldo?: Paso[]; tope?: number };
export type Reparto = Record<string, Fila>;
export type ArchivoReparto = { activo?: string; repartos: Record<string, Reparto>; familias?: Record<string, string>; fijados?: Record<string, string> };

export const MAX_RESPALDO = 4;
export const ESFUERZOS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;

export const PUESTOS_BASE: Readonly<Record<string, Nivel>> = {
	principal: "direccion",
	planificador: "direccion",
	verificador: "control",
	refutador: "control",
	examinador: "control",
	vigia: "control",
	explorador: "ejecucion",
	trabajador: "ejecucion",
	redactor: "servicio",
	nombrador: "servicio",
	consulta: "servicio",
};
export const BASE_DEL_NIVEL: Readonly<Record<Nivel, string>> = { direccion: "principal", control: "verificador", ejecucion: "trabajador", servicio: "redactor" };
export const TOPE_POR_NIVEL: Readonly<Record<Nivel, number>> = { direccion: 4_000_000, control: 2_000_000, ejecucion: 2_000_000, servicio: 200_000 };

export const nivelValido = (v: unknown): v is Nivel => v === "direccion" || v === "control" || v === "ejecucion" || v === "servicio";

export const archivoReparto = (carpetaPi: string) => join(carpetaPi, "reparto.json");

const paso = (v: unknown): Paso | undefined => {
	const o = v as { ocupa?: unknown; esfuerzo?: unknown } | null;
	if (!o || typeof o.ocupa !== "string" || !o.ocupa.includes("/")) return undefined;
	return { ocupa: o.ocupa.trim(), esfuerzo: typeof o.esfuerzo === "string" && (ESFUERZOS as readonly string[]).includes(o.esfuerzo) ? o.esfuerzo : undefined };
};

export function leerArchivoReparto(carpetaPi: string): ArchivoReparto | undefined {
	let crudo: { activo?: unknown; repartos?: unknown; familias?: unknown; fijados?: unknown };
	try {
		crudo = JSON.parse(readFileSync(archivoReparto(carpetaPi), "utf8").replace(/^\uFEFF/, ""));
	} catch {
		return undefined;
	}
	const repartos: Record<string, Reparto> = {};
	for (const [nombre, r] of Object.entries((crudo.repartos ?? {}) as Record<string, Record<string, unknown>>)) {
		const filas: Reparto = {};
		for (const [puesto, f] of Object.entries(r ?? {})) {
			const base = paso(f);
			if (!base) continue;
			const o = f as { respaldo?: unknown; tope?: unknown };
			const respaldo = (Array.isArray(o.respaldo) ? o.respaldo : []).map(paso).filter((x): x is Paso => !!x);
			const tope = typeof o.tope === "number" && o.tope > 0 ? o.tope : undefined;
			filas[puesto.toLowerCase()] = { ...base, respaldo, tope };
		}
		repartos[nombre] = filas;
	}
	const texto = (v: unknown) => Object.fromEntries(Object.entries((v ?? {}) as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"));
	return { activo: typeof crudo.activo === "string" ? crudo.activo : undefined, repartos, familias: texto(crudo.familias), fijados: texto(crudo.fijados) };
}

export function escribirArchivoReparto(carpetaPi: string, a: ArchivoReparto): void {
	mkdirSync(carpetaPi, { recursive: true });
	escribirSeguro(archivoReparto(carpetaPi), `${JSON.stringify(a, null, "\t")}\n`);
}

const norma = (ruta: string) => resolve(ruta).replace(/\\/g, "/").toLowerCase();

export function fijadoDe(a: ArchivoReparto | undefined, cwd: string): { carpeta: string; nombre: string } | undefined {
	if (!a) return undefined;
	const aqui = norma(cwd);
	const f = Object.entries(a.fijados ?? {})
		.filter(([carpeta, nombre]) => a.repartos[nombre] && (aqui === norma(carpeta) || aqui.startsWith(`${norma(carpeta)}/`)))
		.sort((x, y) => norma(y[0]).length - norma(x[0]).length)[0];
	return f ? { carpeta: f[0], nombre: f[1] } : undefined;
}

export const mismaCarpeta = (x: string, y: string) => norma(x) === norma(y);

export function repartoVigente(a: ArchivoReparto | undefined, cwd: string): { nombre: string; reparto: Reparto } | undefined {
	if (!a) return undefined;
	const nombre = fijadoDe(a, cwd)?.nombre ?? (a.activo && a.repartos[a.activo] ? a.activo : Object.keys(a.repartos)[0]);
	return nombre ? { nombre, reparto: a.repartos[nombre]! } : undefined;
}

export function filaDelPuesto(r: Reparto | undefined, puesto: string, nivel: Nivel | undefined): Fila | undefined {
	if (!r) return undefined;
	const id = puesto.toLowerCase();
	if (r[id]) return r[id];
	if (PUESTOS_BASE[id] || !nivel) return undefined;
	return r[BASE_DEL_NIVEL[nivel]];
}

export function cadena(f: Fila): Paso[] {
	const vistos = new Set<string>();
	return [f, ...(f.respaldo ?? []).slice(0, MAX_RESPALDO)].filter((p) => !vistos.has(p.ocupa) && vistos.add(p.ocupa)).map((p) => ({ ocupa: p.ocupa, esfuerzo: p.esfuerzo }));
}

const FAMILIAS: [RegExp, string][] = [
	[/claude|opus|sonnet|haiku|fable/i, "claude"],
	[/\bgpt|codex|\bo[1-9]\b|chatgpt/i, "gpt"],
	[/deepseek/i, "deepseek"],
	[/qwen|qwq/i, "qwen"],
	[/glm|zhipu/i, "glm"],
	[/kimi|moonshot/i, "kimi"],
	[/minimax/i, "minimax"],
	[/gemini|gemma/i, "gemini"],
	[/grok/i, "grok"],
	[/llama/i, "llama"],
	[/mistral|mixtral|codestral|devstral/i, "mistral"],
];

export function familiaDe(modelo: string, correcciones: Record<string, string> = {}): string {
	if (correcciones[modelo]) return correcciones[modelo];
	const id = modelo.includes("/") ? modelo.slice(modelo.indexOf("/") + 1) : modelo;
	for (const [patron, familia] of FAMILIAS) if (patron.test(id)) return familia;
	return id.toLowerCase().replace(/[-_.:]?v?\d[\w.]*$/, "") || id.toLowerCase();
}

export const NOMBRE_DE_FAMILIA: Readonly<Record<string, string>> = { claude: "Claude", gpt: "ChatGPT", deepseek: "DeepSeek", qwen: "Qwen", glm: "GLM", kimi: "Kimi", minimax: "MiniMax", gemini: "Gemini", grok: "Grok", llama: "Llama", mistral: "Mistral" };

export function queUsa(r: Reparto | undefined, correcciones: Record<string, string> = {}): string {
	const familias: string[] = [];
	for (const fila of Object.values(r ?? {}))
		for (const paso of [fila, ...(fila.respaldo ?? [])]) {
			const f = familiaDe(paso.ocupa, correcciones);
			if (!familias.includes(f)) familias.push(f);
		}
	const nombres = familias.map((f) => NOMBRE_DE_FAMILIA[f] ?? f);
	if (!nombres.length) return "todos los puestos usan el modelo de la conversación";
	if (nombres.length === 1) return `ahora con ${nombres[0]}`;
	return `ahora con ${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`;
}

export function repartoInicialClaude(opus = "claude-bridge/claude-opus-5-6", sonnet = "claude-bridge/claude-sonnet-5-6"): ArchivoReparto {
	return {
		activo: "Un proveedor",
		repartos: {
			"Un proveedor": {
				explorador: { ocupa: sonnet, esfuerzo: "low", respaldo: [] },
				verificador: { ocupa: opus, esfuerzo: "medium", respaldo: [{ ocupa: sonnet, esfuerzo: "high" }] },
				redactor: { ocupa: sonnet, respaldo: [] },
			},
		},
		familias: {},
		fijados: {},
	};
}

export const ARCHIVO_CARPETA = join(".nzc-shell", "carpeta.json");

export function esSensible(cwd: string): boolean {
	let dir = resolve(cwd);
	for (;;) {
		const archivo = join(dir, ARCHIVO_CARPETA);
		if (existsSync(archivo)) {
			try {
				if ((JSON.parse(readFileSync(archivo, "utf8")) as { sensible?: unknown }).sensible === true) return true;
			} catch {
			}
		}
		const arriba = dirname(dir);
		if (arriba === dir) return false;
		dir = arriba;
	}
}

export function esLocal(modelo: { baseUrl?: string } | undefined): boolean {
	try {
		const host = new URL(modelo?.baseUrl ?? "").hostname;
		return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
	} catch {
		return false;
	}
}
