import { borrar } from "../lib/borrar.ts";

const TOMADA = new Set(["EBUSY", "EPERM", "EACCES", "ENOTEMPTY"]);

export function borrarCarpeta(ruta, { reintentos = 0, espera = 300 } = {}) {
	for (let intento = 0; ; intento++) {
		try {
			return borrar(ruta, { carpeta: true });
		} catch (e) {
			if (intento >= reintentos || !TOMADA.has(e?.code)) throw e;
			Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, espera);
		}
	}
}
