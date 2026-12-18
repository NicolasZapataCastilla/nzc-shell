import { calculateCost, type Model, type Usage } from "@earendil-works/pi-ai";

export const PRECIO_DE_LISTA: Readonly<Record<string, string>> = { "claude-bridge": "anthropic" };

type Precio = Model<never>["cost"];
export type BuscarPrecio = (proveedor: string, modelo: string) => Precio | undefined;

export function costoPorApi(proveedor: string, modelo: string, t: { input: number; output: number; cacheRead: number; cacheWrite: number }, buscar: BuscarPrecio): number | undefined {
	const lista = PRECIO_DE_LISTA[proveedor];
	const precio = lista ? buscar(lista, modelo) : undefined;
	if (!precio) return undefined;
	const uso = { ...t, totalTokens: t.input + t.output + t.cacheRead + t.cacheWrite, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } } as Usage;
	calculateCost({ cost: precio } as Model<never>, uso);
	return uso.cost.total;
}

type Mensaje = { role?: unknown; provider?: unknown; model?: unknown; usage?: Usage };

export function tasarRespuesta<T extends Mensaje>(m: T, buscar: BuscarPrecio): T | undefined {
	const lista = typeof m.provider === "string" ? PRECIO_DE_LISTA[m.provider] : undefined;
	if (m.role !== "assistant" || !lista || typeof m.model !== "string") return undefined;
	const uso = m.usage;
	if (uso?.cost?.total !== 0) return undefined;
	const precio = buscar(lista, m.model);
	if (!precio) return undefined;
	const tasado: Usage = { ...uso, cost: { ...uso.cost } };
	calculateCost({ cost: precio } as Model<never>, tasado);
	return { ...m, usage: tasado };
}
