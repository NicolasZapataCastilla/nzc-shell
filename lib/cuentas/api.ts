import { anotarConsumo, type Consumo, type Lector, type Origen } from "./consumo.ts";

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
		return consumoDeSaldoDeepseek(await r.json(), o.origen ?? "real", (o.ahora ?? Date.now)());
	} catch {
		return undefined;
	}
}

export const LECTORES_DE_SALDO: Record<string, typeof leerSaldoDeepseek> = { deepseek: leerSaldoDeepseek };

export type PedirClave = (proveedor: string) => Promise<string | undefined>;

const CUENTA_DEEPSEEK = "deepseek";
const CADA_MS = 60_000;
const VIGIA = Symbol.for("organizacion-agentica.deepseek");
type Vigia = { usos: number; pedir?: PedirClave; detener?: () => void };

function vigia(): Vigia {
	const g = globalThis as typeof globalThis & { [VIGIA]?: Vigia };
	if (!g[VIGIA]) g[VIGIA] = { usos: 0 };
	return g[VIGIA];
}

export function vigilarDeepseek(pedirClave: PedirClave, o: { leer?: typeof leerSaldoDeepseek; cadaMs?: number } = {}): () => void {
	const v = vigia();
	v.usos++;
	v.pedir = pedirClave;
	if (!v.detener) {
		const leer = o.leer ?? leerSaldoDeepseek;
		let leyendo = false;
		const unaVez = async () => {
			if (leyendo) return;
			leyendo = true;
			try {
				const c = await Promise.resolve()
					.then(() => v.pedir?.(CUENTA_DEEPSEEK))
					.catch(() => undefined);
				if (!c) return;
				const consumo = await leer(c);
				if (consumo) anotarConsumo(consumo);
			} finally {
				leyendo = false;
			}
		};
		void unaVez();
		const reloj = setInterval(() => void unaVez(), o.cadaMs ?? CADA_MS);
		reloj.unref();
		v.detener = () => clearInterval(reloj);
	}
	let suelto = false;
	return () => {
		if (suelto) return;
		suelto = true;
		v.usos--;
		if (v.usos <= 0) {
			v.usos = 0;
			v.detener?.();
			v.detener = undefined;
		}
	};
}

export const lectorDeepseek: Lector = {
	nombre: "DeepSeek",
	cuentas: [CUENTA_DEEPSEEK],
	vigilar: (_modelos, permiso) => (permiso ? vigilarDeepseek(permiso) : () => {}),
};
