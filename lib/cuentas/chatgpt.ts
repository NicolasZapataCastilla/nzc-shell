import { anotarConsumo, type Consumo, consumoDe, type Lector, numero, type Origen, type VentanaDeUso } from "./consumo.ts";

export const CUENTA_CHATGPT = "openai";
export const URL_USO_CHATGPT = "https://chatgpt.com/backend-api/wham/usage";
const PREFIJO = "x-codex-";
const RECLAMO_CUENTA = "https://api.openai.com/auth";

type VentanaCruda = { used_percent?: unknown; limit_window_seconds?: unknown; reset_after_seconds?: unknown; reset_at?: unknown };
type LimiteCrudo = { primary_window?: VentanaCruda | null; secondary_window?: VentanaCruda | null };

function ventanaDeRespuesta(v: VentanaCruda | null | undefined, ahora: number): VentanaDeUso | undefined {
	const uso = numero(v?.used_percent);
	const segundos = numero(v?.limit_window_seconds);
	if (uso === undefined || segundos === undefined || segundos <= 0) return undefined;
	const en = numero(v?.reset_at);
	const tras = numero(v?.reset_after_seconds);
	return { minutos: segundos / 60, uso, reinicio: en !== undefined ? en * 1000 : tras !== undefined ? ahora + tras * 1000 : undefined };
}

const consumo = (ventanas: VentanaDeUso[], origen: Origen, ahora: number, cuenta = CUENTA_CHATGPT): Consumo | undefined =>
	ventanas.length ? { cuenta, nombre: "ChatGPT", via: "suscripcion", origen, ventanas, leido: ahora } : undefined;

export function consumoDeUsoChatgpt(respuesta: unknown, origen: Origen, ahora = Date.now(), cuenta = CUENTA_CHATGPT): Consumo | undefined {
	const limite = (respuesta as { rate_limit?: LimiteCrudo | null } | null)?.rate_limit;
	const ventanas = [ventanaDeRespuesta(limite?.primary_window, ahora), ventanaDeRespuesta(limite?.secondary_window, ahora)].filter((v): v is VentanaDeUso => v !== undefined);
	return consumo(ventanas, origen, ahora, cuenta);
}

function ventanaDeCabeceras(h: Record<string, string>, tipo: "primary" | "secondary"): VentanaDeUso | undefined {
	const uso = Number.parseFloat(h[`${PREFIJO}${tipo}-used-percent`] ?? "");
	const minutos = Number(h[`${PREFIJO}${tipo}-window-minutes`]);
	if (!Number.isFinite(uso) || !Number.isFinite(minutos) || minutos <= 0) return undefined;
	const en = Number.parseInt(h[`${PREFIJO}${tipo}-reset-at`] ?? "", 10);
	return { minutos, uso, reinicio: Number.isFinite(en) ? en * 1000 : undefined };
}

export function consumoDeCabecerasChatgpt(cabeceras: Record<string, string>, origen: Origen, ahora = Date.now(), cuenta = CUENTA_CHATGPT): Consumo | undefined {
	const h = Object.fromEntries(Object.entries(cabeceras).map(([k, v]) => [k.toLowerCase(), v]));
	return consumo([ventanaDeCabeceras(h, "primary"), ventanaDeCabeceras(h, "secondary")].filter((v): v is VentanaDeUso => v !== undefined), origen, ahora, cuenta);
}

export function cuentaDelPermiso(permiso: string): string | undefined {
	const partes = permiso.split(".");
	if (partes.length !== 3) return undefined;
	try {
		const datos = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8")) as Record<string, { chatgpt_account_id?: unknown } | undefined>;
		const id = datos[RECLAMO_CUENTA]?.chatgpt_account_id;
		return typeof id === "string" && id ? id : undefined;
	} catch {
		return undefined;
	}
}

export async function leerChatgpt(permiso: string, o: { url?: string; pedir?: typeof fetch; origen?: Origen; esperaMs?: number; ahora?: () => number; cuenta?: string } = {}): Promise<Consumo | undefined> {
	const pedir = o.pedir ?? fetch;
	const cabeceras: Record<string, string> = { authorization: `Bearer ${permiso}`, accept: "application/json" };
	const cuenta = cuentaDelPermiso(permiso);
	if (cuenta) cabeceras["chatgpt-account-id"] = cuenta;
	try {
		const r = await pedir(o.url ?? URL_USO_CHATGPT, { headers: cabeceras, redirect: "error", signal: AbortSignal.timeout(o.esperaMs ?? 10_000) });
		if (!r.ok) return undefined;
		return consumoDeUsoChatgpt(await r.json(), o.origen ?? "real", (o.ahora ?? Date.now)(), o.cuenta);
	} catch {
		return undefined;
	}
}

export const SIN_LECTURA_CHATGPT = "OpenAI no publica el consumo de esta conexión";

const esPermisoDeSesion = (permiso: string) => permiso.split(".").length === 3;

export type PedirPermiso = (proveedor: string) => Promise<string | undefined>;

const CUENTAS_CHATGPT = [CUENTA_CHATGPT, "openai-codex"] as const;
const CADA_MS = 60_000;
const VIGIA = Symbol.for("organizacion-agentica.chatgpt");
type Vigia = { usos: number; permiso?: PedirPermiso; detener?: () => void };

function vigia(): Vigia {
	const g = globalThis as typeof globalThis & { [VIGIA]?: Vigia };
	if (!g[VIGIA]) g[VIGIA] = { usos: 0 };
	return g[VIGIA];
}

export function vigilarChatgpt(permiso: PedirPermiso, o: { leer?: typeof leerChatgpt; cadaMs?: number } = {}): () => void {
	const v = vigia();
	v.usos++;
	v.permiso = permiso;
	if (!v.detener) {
		const leer = o.leer ?? leerChatgpt;
		let leyendo = false;
		const unaVez = async () => {
			if (leyendo) return;
			leyendo = true;
			try {
				for (const cuenta of CUENTAS_CHATGPT) {
					const p = await Promise.resolve()
						.then(() => v.permiso?.(cuenta))
						.catch(() => undefined);
					if (!p) continue;
					if (!cuentaDelPermiso(p)) {
						if (esPermisoDeSesion(p) && !consumoDe(cuenta)?.ventanas?.length) anotarConsumo({ cuenta, nombre: "ChatGPT", via: "suscripcion", origen: "real", aviso: SIN_LECTURA_CHATGPT, leido: Date.now() });
						continue;
					}
					const c = await leer(p, { cuenta });
					if (c) anotarConsumo(c);
					return;
				}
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

export const lectorChatgpt: Lector = {
	nombre: "ChatGPT",
	cuentas: [...CUENTAS_CHATGPT],
	anotarCabeceras(h, proveedor, ahora) {
		const c = proveedor ? consumoDeCabecerasChatgpt(h as Record<string, string>, "sin probar", ahora, proveedor) : undefined;
		if (c) anotarConsumo(c);
	},
	vigilar: (_modelos, permiso) => (permiso ? vigilarChatgpt(permiso) : () => {}),
};
