import type { Consumo, Origen } from "./consumo.ts";

export const URL_SALDO_DEEPSEEK = "https://api.deepseek.com/user/balance";

type SaldoCrudo = { currency?: unknown; total_balance?: unknown };

export function consumoDeSaldoDeepseek(respuesta: unknown, origen: Origen, ahora = Date.now(), moneda = "USD"): Consumo | undefined {
	const saldos = ((respuesta as { balance_infos?: unknown } | null)?.balance_infos ?? []) as SaldoCrudo[];
	if (!Array.isArray(saldos)) return undefined;
	const legibles = saldos
		.map((s) => ({ moneda: typeof s.currency === "string" ? s.currency.toUpperCase() : "", monto: Number.parseFloat(String(s.total_balance ?? "")) }))
		.filter((s) => s.moneda && Number.isFinite(s.monto));
	const elegido = legibles.find((s) => s.moneda === moneda.toUpperCase()) ?? legibles[0];
	return elegido ? { cuenta: "deepseek", nombre: "DeepSeek", via: "api", origen, saldo: elegido, leido: ahora } : undefined;
}

export async function leerSaldoDeepseek(clave: string, o: { url?: string; pedir?: typeof fetch; origen?: Origen; esperaMs?: number; ahora?: () => number } = {}): Promise<Consumo | undefined> {
	const pedir = o.pedir ?? fetch;
	try {
		const r = await pedir(o.url ?? URL_SALDO_DEEPSEEK, { headers: { authorization: `Bearer ${clave}`, accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(o.esperaMs ?? 10_000) });
		if (!r.ok) return undefined;
		return consumoDeSaldoDeepseek(await r.json(), o.origen ?? "sin probar", (o.ahora ?? Date.now)());
	} catch {
		return undefined;
	}
}

export const LECTORES_DE_SALDO: Record<string, typeof leerSaldoDeepseek> = { deepseek: leerSaldoDeepseek };
