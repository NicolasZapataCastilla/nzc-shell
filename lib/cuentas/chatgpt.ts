import { anotarConsumo, type Consumo, type Lector, numero, type Origen, type VentanaDeUso } from "./consumo.ts";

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

export function consumoDeUsoChatgpt(respuesta: unknown, origen: Origen, ahora = Date.now()): Consumo | undefined {
	const limite = (respuesta as { rate_limit?: LimiteCrudo | null } | null)?.rate_limit;
	const ventanas = [ventanaDeRespuesta(limite?.primary_window, ahora), ventanaDeRespuesta(limite?.secondary_window, ahora)].filter((v): v is VentanaDeUso => v !== undefined);
	return consumo(ventanas, origen, ahora);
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

export async function leerChatgpt(permiso: string, o: { url?: string; pedir?: typeof fetch; origen?: Origen; esperaMs?: number; ahora?: () => number } = {}): Promise<Consumo | undefined> {
	const pedir = o.pedir ?? fetch;
	const cabeceras: Record<string, string> = { authorization: `Bearer ${permiso}`, accept: "application/json" };
	const cuenta = cuentaDelPermiso(permiso);
	if (cuenta) cabeceras["chatgpt-account-id"] = cuenta;
	try {
		const r = await pedir(o.url ?? URL_USO_CHATGPT, { headers: cabeceras, redirect: "error", signal: AbortSignal.timeout(o.esperaMs ?? 10_000) });
		if (!r.ok) return undefined;
		return consumoDeUsoChatgpt(await r.json(), o.origen ?? "sin probar", (o.ahora ?? Date.now)());
	} catch {
		return undefined;
	}
}

export const lectorChatgpt: Lector = {
	nombre: "ChatGPT",
	cuentas: [CUENTA_CHATGPT, "openai-codex"],
	anotarCabeceras(h, proveedor, ahora) {
		const c = proveedor ? consumoDeCabecerasChatgpt(h as Record<string, string>, "sin probar", ahora, proveedor) : undefined;
		if (c) anotarConsumo(c);
	},
};
