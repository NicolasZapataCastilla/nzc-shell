import { chmodSync, lstatSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

export function borrarTodo(ruta) {
	let info;
	try {
		info = lstatSync(ruta);
	} catch (e) {
		if ( (e).code === "ENOENT") return;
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
		try {
			unlinkSync(ruta);
		} catch (e) {
			const codigo =  (e).code;
			if (codigo !== "EPERM" && codigo !== "EACCES") throw e;
			chmodSync(ruta, 0o666);
			unlinkSync(ruta);
		}
		return;
	}
	for (const nombre of readdirSync(ruta)) borrarTodo(join(ruta, nombre));
	rmdirSync(ruta);
}
