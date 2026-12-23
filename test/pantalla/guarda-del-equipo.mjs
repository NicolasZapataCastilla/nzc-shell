import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, relative, resolve, isAbsolute } from "node:path";

const dentroDe = (ruta, base) => {
	const r = relative(resolve(base).toLowerCase(), resolve(ruta).toLowerCase());
	return r === "" || (!r.startsWith("..") && !isAbsolute(r));
};

const leer = (archivo) => {
	try {
		return JSON.parse(readFileSync(archivo, "utf8").replace(/^\uFEFF/, ""));
	} catch {
		return undefined;
	}
};

const limpiarLista = (lista, antes, temporal) =>
	Array.isArray(lista) ? lista.filter((r) => typeof r !== "string" || !dentroDe(r, temporal) || (Array.isArray(antes) && antes.includes(r))) : lista;

export function vigilarElEquipo({ carpeta = join(homedir(), ".organizacion-agentica"), temporal = tmpdir() } = {}) {
	const recientes = join(carpeta, "carpetas-recientes.json");
	const espacios = join(carpeta, "espacios.json");
	const accesos = join(carpeta, "accesos.json");
	const antes = { recientes: leer(recientes), espacios: leer(espacios) };
	return function revisar() {
		const tocados = [];
		const ahoraRecientes = leer(recientes);
		const limpiaRecientes = limpiarLista(ahoraRecientes, antes.recientes, temporal);
		if (Array.isArray(ahoraRecientes) && limpiaRecientes.length !== ahoraRecientes.length) {
			writeFileSync(recientes, JSON.stringify(limpiaRecientes, null, 2));
			tocados.push("carpetas-recientes.json");
		}
		const ahoraEspacios = leer(espacios);
		if (ahoraEspacios && typeof ahoraEspacios === "object" && existsSync(espacios)) {
			let cambio = false;
			const limpio = { ...ahoraEspacios };
			for (const clave of ["proyectos", "trabajos"]) {
				const l = limpiarLista(ahoraEspacios[clave], antes.espacios?.[clave], temporal);
				if (Array.isArray(l) && l.length !== ahoraEspacios[clave].length) {
					limpio[clave] = l;
					cambio = true;
				}
			}
			if (cambio) {
				writeFileSync(espacios, JSON.stringify(limpio, null, 2));
				tocados.push("espacios.json");
			}
		}
		const ahoraAccesos = leer(accesos);
		const queda = Object.entries(ahoraAccesos ?? {}).filter(([ruta]) => !dentroDe(ruta, temporal));
		if (ahoraAccesos && queda.length !== Object.keys(ahoraAccesos).length) {
			writeFileSync(accesos, JSON.stringify(Object.fromEntries(queda), null, 2));
			tocados.push("accesos.json");
		}
		return tocados;
	};
}
