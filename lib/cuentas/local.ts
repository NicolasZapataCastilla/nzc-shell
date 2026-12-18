import type { Consumo, Origen } from "./consumo.ts";

export async function leerLocal(cuenta: string, nombre: string, direccion: string, o: { pedir?: typeof fetch; origen?: Origen; esperaMs?: number; ahora?: () => number } = {}): Promise<Consumo> {
	const pedir = o.pedir ?? fetch;
	let encendido = false;
	try {
		const r = await pedir(`${direccion.replace(/\/+$/, "")}/models`, { signal: AbortSignal.timeout(o.esperaMs ?? 2_000) });
		encendido = r.ok;
	} catch {
	}
	return { cuenta, nombre, via: "local", origen: o.origen ?? "sin probar", encendido, leido: (o.ahora ?? Date.now)() };
}
