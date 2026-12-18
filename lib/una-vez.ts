import { acciones } from "./acciones.ts";

const CLAVE = Symbol.for("organizacion-agentica.una-vez");
const ESPERA_MAXIMA = 3000;

type Estado = { ocupado: boolean; empezado: boolean; temporizador?: ReturnType<typeof setTimeout> };
const global = globalThis as unknown as Record<symbol, Estado | undefined>;
const estado = (): Estado => (global[CLAVE] ??= { ocupado: false, empezado: false });

export function ocupado(): boolean {
	return estado().ocupado;
}

export function reservar(): boolean {
	const e = estado();
	if (e.ocupado) return false;
	e.ocupado = true;
	e.empezado = false;
	clearTimeout(e.temporizador);
	e.temporizador = setTimeout(() => {
		if (!e.empezado) liberar();
	}, ESPERA_MAXIMA);
	return true;
}

export function liberar(): void {
	const e = estado();
	clearTimeout(e.temporizador);
	e.ocupado = false;
	e.empezado = false;
}

export function unaVez<A extends unknown[]>(manejador: (...args: A) => unknown): (...args: A) => Promise<void> {
	return async (...args: A) => {
		const e = estado();
		e.ocupado = true;
		e.empezado = true;
		clearTimeout(e.temporizador);
		try {
			await manejador(...args);
		} finally {
			liberar();
		}
	};
}

export async function conUnaVez(fn: () => Promise<unknown> | unknown): Promise<void> {
	if (!reservar()) return;
	estado().empezado = true;
	try {
		await fn();
	} catch (error) {
		const motivo = error instanceof Error ? error.message : String(error);
		try {
			acciones().avisoEnPantalla?.(`Algo falló en ese botón: ${motivo.split("\n")[0].slice(0, 200)}. La sesión sigue abierta.`, "error");
		} catch {
		}
	} finally {
		liberar();
	}
}
