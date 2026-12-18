import { chmodSync, lstatSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const codigo = (e: unknown) => (e as NodeJS.ErrnoException).code;

function borrarArchivo(ruta: string): void {
	try {
		unlinkSync(ruta);
	} catch (e) {
		if (codigo(e) === "ENOENT") return;
		if (codigo(e) !== "EPERM" && codigo(e) !== "EACCES") throw e;
		chmodSync(ruta, 0o666);
		unlinkSync(ruta);
	}
}

export function borrar(ruta: string, { carpeta = false }: { carpeta?: boolean } = {}): void {
	let info: ReturnType<typeof lstatSync>;
	try {
		info = lstatSync(ruta);
	} catch (e) {
		if (codigo(e) === "ENOENT") return;
		throw e;
	}
	if (info.isSymbolicLink()) {
		try {
			unlinkSync(ruta);
		} catch {
			rmdirSync(ruta);
		}
		return;
	}
	if (!info.isDirectory()) {
		borrarArchivo(ruta);
		return;
	}
	if (!carpeta) throw Object.assign(new Error(`Es una carpeta y no se pidió borrarla con lo que tiene: ${ruta}`), { code: "EISDIR" });
	for (const nombre of readdirSync(ruta)) borrar(join(ruta, nombre), { carpeta: true });
	rmdirSync(ruta);
}
