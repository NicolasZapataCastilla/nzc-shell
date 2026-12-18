import { renameSync, unlinkSync, writeFileSync } from "node:fs";

const INTENTOS = 12;
const espera = (intento: number) => 20 * (intento + 1);

const esperar = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export function escribirSeguro(ruta: string, texto: string): void {
	const temporal = `${ruta}.${process.pid}.tmp`;
	writeFileSync(temporal, texto, "utf8");
	for (let i = 0; i < INTENTOS; i++) {
		try {
			renameSync(temporal, ruta);
			return;
		} catch {
			esperar(espera(i));
		}
	}
	try {
		writeFileSync(ruta, texto, "utf8");
	} finally {
		try { unlinkSync(temporal); } catch {  }
	}
}
