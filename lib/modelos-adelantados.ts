import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { BuscarPrecio } from "./costo.ts";
import { escribirSeguro } from "./escribir.ts";
import { partesDelModelo } from "./modelos-recientes.ts";

export type Adelantado = { id: string; nombre: string; como: string };

export const ADELANTADOS_DE_ANTHROPIC: readonly Adelantado[] = [
	{ id: "claude-opus-5-6", nombre: "Claude Opus 5.6", como: "claude-opus-5-5" },
	{ id: "claude-sonnet-5-6", nombre: "Claude Sonnet 5.6", como: "claude-sonnet-5-5" },
];

export function conAdelantados<M extends { id: string; name: string }>(catalogo: readonly M[], adelantados: readonly Adelantado[] = ADELANTADOS_DE_ANTHROPIC): M[] {
	const ids = new Set(catalogo.map((m) => m.id));
	const extra: M[] = [];
	for (const a of adelantados) {
		if (ids.has(a.id)) continue;
		const base = catalogo.find((m) => m.id === a.como);
		if (base) extra.push({ ...base, id: a.id, name: a.nombre });
	}
	return [...catalogo, ...extra];
}

type Precio = { input: number; output: number; cacheRead: number; cacheWrite: number };
export type FichaDeModelo = { id: string; name: string; reasoning: boolean; input: ("text" | "image")[]; contextWindow: number; maxTokens: number; thinkingLevelMap?: Record<string, string | null>; cost?: Precio };
export type CatalogoAlDia = { revisado: number; etag?: string; modelos: FichaDeModelo[] };

const CATALOGO = "https://pi.dev/api/models/providers/anthropic";
const CADA_MS = 4 * 60 * 60 * 1000;
const ESPERA_MS = 5_000;

export const archivoDelCatalogo = (carpetaPi: string) => join(carpetaPi, "catalogo-de-claude.json");

const cantidad = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;

function precioDe(valor: unknown): Precio | undefined {
	if (!valor || typeof valor !== "object") return undefined;
	const { input, output, cacheRead, cacheWrite } = valor as Record<string, unknown>;
	const vale = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
	return vale(input) && vale(output) && vale(cacheRead) && vale(cacheWrite) ? { input, output, cacheRead, cacheWrite } : undefined;
}

function fichaDe(valor: unknown): FichaDeModelo | undefined {
	if (!valor || typeof valor !== "object") return undefined;
	const m = valor as Record<string, unknown>;
	if (typeof m.id !== "string" || !m.id.startsWith("claude-") || !partesDelModelo(m.id)) return undefined;
	if (typeof m.name !== "string" || !cantidad(m.contextWindow) || !cantidad(m.maxTokens)) return undefined;
	const entradas = Array.isArray(m.input) ? m.input.filter((e): e is "text" | "image" => e === "text" || e === "image") : [];
	if (!entradas.includes("text")) return undefined;
	const niveles = m.thinkingLevelMap && typeof m.thinkingLevelMap === "object" ? Object.entries(m.thinkingLevelMap).filter(([, v]) => v === null || typeof v === "string") : undefined;
	const cost = precioDe(m.cost);
	return {
		id: m.id,
		name: m.name.replace(/\p{Cc}/gu, "").slice(0, 60),
		reasoning: m.reasoning === true,
		input: entradas,
		contextWindow: m.contextWindow,
		maxTokens: m.maxTokens,
		...(niveles ? { thinkingLevelMap: Object.fromEntries(niveles) as Record<string, string | null> } : {}),
		...(cost ? { cost } : {}),
	};
}

const fichasDe = (valor: unknown): FichaDeModelo[] =>
	(Array.isArray(valor) ? valor : valor && typeof valor === "object" ? Object.values(valor) : []).flatMap((m) => fichaDe(m) ?? []);

export function leerCatalogoAlDia(carpetaPi: string): CatalogoAlDia {
	try {
		const o = JSON.parse(readFileSync(archivoDelCatalogo(carpetaPi), "utf8")) as Partial<CatalogoAlDia>;
		return { revisado: typeof o.revisado === "number" ? o.revisado : Number.NEGATIVE_INFINITY, etag: typeof o.etag === "string" ? o.etag : undefined, modelos: fichasDe(o.modelos) };
	} catch {
		return { revisado: Number.NEGATIVE_INFINITY, modelos: [] };
	}
}

export async function traerCatalogoAlDia(carpetaPi: string, { traer = fetch, ahora = Date.now() }: { traer?: typeof fetch; ahora?: number } = {}): Promise<boolean> {
	const previo = leerCatalogoAlDia(carpetaPi);
	if (Math.abs(ahora - previo.revisado) < CADA_MS) return false;
	const guardar = (c: CatalogoAlDia) => {
		mkdirSync(carpetaPi, { recursive: true });
		escribirSeguro(archivoDelCatalogo(carpetaPi), `${JSON.stringify(c)}\n`);
	};
	try {
		const validador = previo.modelos.some((m) => m.cost) ? previo.etag : undefined;
		const r = await traer(CATALOGO, { headers: { accept: "application/json", ...(validador ? { "if-none-match": validador } : {}) }, signal: AbortSignal.timeout(ESPERA_MS) });
		if (r.status === 304) {
			guardar({ ...previo, revisado: ahora });
			return false;
		}
		if (!r.ok) return false;
		const modelos = fichasDe(await r.json());
		if (!modelos.length) return false;
		guardar({ revisado: ahora, etag: r.headers.get("etag") ?? undefined, modelos });
		return true;
	} catch {
		return false;
	}
}

export function conCatalogoAlDia<M extends { id: string; name: string }>(catalogo: readonly M[], alDia: readonly FichaDeModelo[]): (M | FichaDeModelo)[] {
	const ids = new Set(catalogo.map((m) => m.id));
	return [...catalogo, ...alDia.filter((m) => !ids.has(m.id))];
}

export function preciosAlDia(buscar: BuscarPrecio, carpetaPi: string): BuscarPrecio {
	let modelos: FichaDeModelo[] | undefined;
	return (proveedor, modelo) => {
		const propio = buscar(proveedor, modelo);
		if (propio || proveedor !== "anthropic") return propio;
		modelos ??= leerCatalogoAlDia(carpetaPi).modelos;
		const como = ADELANTADOS_DE_ANTHROPIC.find((a) => a.id === modelo)?.como;
		return modelos.find((m) => m.id === modelo)?.cost ?? (como ? buscar(proveedor, como) : undefined);
	};
}
