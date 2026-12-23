import { lectorDeepseek } from "./api.ts";
import { lectorChatgpt } from "./chatgpt.ts";
import { lectorClaude } from "./claude.ts";
import type { Lector } from "./consumo.ts";

export const LECTORES: readonly Lector[] = [lectorClaude, lectorChatgpt, lectorDeepseek];

export function anotarCabeceras(cabeceras: Readonly<Record<string, string>>, proveedor: string | undefined, ahora = Date.now(), lectores = LECTORES): void {
	const h = Object.fromEntries(Object.entries(cabeceras).map(([k, v]) => [k.toLowerCase(), v]));
	for (const l of lectores) {
		try {
			l.anotarCabeceras?.(h, proveedor, ahora);
		} catch {
		}
	}
}

export function vigilarLectores(modelos: readonly { provider: string }[], lectores = LECTORES, permiso?: (proveedor: string) => Promise<string | undefined>): () => void {
	const detener: (() => void)[] = [];
	for (const l of lectores) {
		try {
			const d = l.vigilar?.(modelos, permiso);
			if (d) detener.push(d);
		} catch {
		}
	}
	return () => {
		for (const d of detener) {
			try { d(); } catch {  }
		}
	};
}

export const nombreDeLaCuenta = (cuenta: string, lectores = LECTORES): string | undefined => lectores.find((l) => l.cuentas.includes(cuenta))?.nombre;

export function esSuscripcion(modelo: { provider: string } | undefined, usaInicioDeSesion?: (m: never) => boolean, lectores = LECTORES): boolean {
	if (!modelo) return false;
	if (lectores.some((l) => l.puentes?.includes(modelo.provider))) return true;
	try {
		return !!usaInicioDeSesion?.(modelo as never);
	} catch {
		return false;
	}
}
