import { spawnSync } from "node:child_process";
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { borrarTodo } from "./borrar.mjs";

const ACTUAL = "actual.txt";
const ANTERIOR = "anterior.txt";

export const esVersion = (texto) => typeof texto === "string" && /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(texto);

export function carpetaDeVersion(carpeta, version) {
	if (!esVersion(version)) throw new Error(`«${version}» no es un número de versión`);
	return join(carpeta, "versiones", version);
}
export const codigoDeVersion = (carpeta, version) => join(carpetaDeVersion(carpeta, version), "nzc-shell");

const leerLinea = (ruta) => {
	try {
		return readFileSync(ruta, "utf8").trim() || undefined;
	} catch {
		return undefined;
	}
};

export function leerPuntero(carpeta) {
	const leer = (nombre) => {
		const linea = leerLinea(join(carpeta, nombre));
		return esVersion(linea) ? linea : undefined;
	};
	return { actual: leer(ACTUAL), anterior: leer(ANTERIOR) };
}

function escribirSeguro(ruta, texto) {
	const temporal = `${ruta}.nzc-${process.pid}`;
	writeFileSync(temporal, texto);
	renameSync(temporal, ruta);
}

export function archivosDelCodigo(raiz) {
	const r = spawnSync("git", ["-C", raiz, "ls-files", "-z", "--recurse-submodules"], { encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
	if (r.status !== 0) return undefined;
	return r.stdout.split("\0").filter((f) => f && existsSync(join(raiz, f)) && statSync(join(raiz, f)).isFile());
}

export function copiarCodigo(raiz, destino) {
	const archivos = archivosDelCodigo(raiz);
	if (!archivos?.length) return { ok: false, mensaje: `no pude leer los archivos de ${raiz} con Git` };
	if (!archivos.includes("memoriam/pi/package.json")) return { ok: false, mensaje: "falta Memoriam en el repositorio (git submodule update --init)" };
	const trabajo = `${destino}.armando-${process.pid}`;
	borrarTodo(trabajo);
	try {
		for (const f of archivos) {
			const hacia = join(trabajo, f);
			mkdirSync(dirname(hacia), { recursive: true });
			copyFileSync(join(raiz, f), hacia);
		}
	} catch (e) {
		borrarTodo(trabajo);
		return { ok: false, mensaje: `no pude copiar el código (${ (e).message})` };
	}
	const viejo = `${destino}.viejo-${process.pid}`;
	if (existsSync(destino)) {
		try {
			renameSync(destino, viejo);
		} catch {
			borrarTodo(trabajo);
			return { ok: false, mensaje: `el código de esta versión está en uso (${destino}): cierra las pestañas de nzc-shell y vuelve a correr el instalador` };
		}
	}
	renameSync(trabajo, destino);
	borrarTodo(viejo);
	return { ok: true, mensaje: `${archivos.length} archivos en ${destino}` };
}

export function comprobarVersion(carpeta, version, env = process.env) {
	const codigo = codigoDeVersion(carpeta, version);
	const node = join(carpetaDeVersion(carpeta, version), "node", process.platform === "win32" ? "node.exe" : "node");
	const lanzador = join(codigo, "config", "lanzador", "nzc.mjs");
	for (const [ruta, que] of [
		[node, "su Node"],
		[lanzador, "su código"],
	])
		if (!existsSync(ruta)) return { ok: false, mensaje: `falta ${que} (${ruta})` };
	const r = spawnSync(node, [lanzador, "--nzc-comprobar"], { env: { ...env, NZC_SHELL_CARPETA: carpeta }, encoding: "utf8", windowsHide: true, timeout: 60_000 });
	const salida = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
	const ultima = salida.split(/\r?\n/).at(-1) ?? "";
	if (r.status === 0 && (r.stdout ?? "").includes(`nzc-shell ${version} lista`)) return { ok: true, mensaje: ultima };
	return { ok: false, mensaje: ultima || `su lanzador salió con ${r.status ?? r.error?.message}` };
}

export function activar(carpeta, version) {
	const { actual } = leerPuntero(carpeta);
	if (actual && actual !== version) escribirSeguro(join(carpeta, ANTERIOR), `${actual}\n`);
	if (actual !== version) escribirSeguro(join(carpeta, ACTUAL), `${version}\n`);
	return actual;
}

export function volver(carpeta, env = process.env) {
	const { actual, anterior } = leerPuntero(carpeta);
	if (!anterior) return { ok: false, mensaje: "no hay una versión anterior a la que volver" };
	const prueba = comprobarVersion(carpeta, anterior, env);
	if (!prueba.ok) return { ok: false, mensaje: `la versión ${anterior} no pasó su comprobación (${prueba.mensaje}); sigue la ${actual}` };
	escribirSeguro(join(carpeta, ACTUAL), `${anterior}\n`);
	if (actual) escribirSeguro(join(carpeta, ANTERIOR), `${actual}\n`);
	return { ok: true, mensaje: `nzc-shell vuelve a la ${anterior}; la ${actual} queda como la de antes. Las pestañas abiertas siguen con la que tenían; abre nzc de nuevo.` };
}

export function carpetaEnUso(ruta) {
	let nombres;
	try {
		nombres = readdirSync(ruta, { withFileTypes: true });
	} catch {
		return false;
	}
	for (const e of nombres) {
		const hijo = join(ruta, e.name);
		if (e.isDirectory()) {
			if (carpetaEnUso(hijo)) return true;
		} else if (e.isFile() && /\.(exe|dll|node)$/i.test(e.name)) {
			try {
				closeSync(openSync(hijo, "r+"));
			} catch (error) {
				if (["EBUSY", "EPERM", "EACCES"].includes( (error).code ?? "")) return true;
			}
		}
	}
	return false;
}

function borrarSiNadieLaUsa(ruta) {
	if (process.platform === "win32" && carpetaEnUso(ruta)) return false;
	const aparte = `${ruta}.borrando-${process.pid}`;
	try {
		renameSync(ruta, aparte);
	} catch {
		return false;
	}
	borrarTodo(aparte);
	return true;
}

export function quitarVersion(carpeta, version) {
	const { actual, anterior } = leerPuntero(carpeta);
	const ruta = carpetaDeVersion(carpeta, version);
	if (version === actual || version === anterior || !existsSync(ruta)) return false;
	return borrarSiNadieLaUsa(ruta);
}

export function limpiarVersiones(carpeta) {
	const { actual, anterior } = leerPuntero(carpeta);
	const versiones = join(carpeta, "versiones");
	const quitadas = [];
	const enUso = [];
	if (!existsSync(versiones)) return { quitadas, enUso };
	for (const nombre of readdirSync(versiones)) {
		if (nombre === actual || nombre === anterior || !statSync(join(versiones, nombre)).isDirectory()) continue;
		(borrarSiNadieLaUsa(join(versiones, nombre)) ? quitadas : enUso).push(nombre);
	}
	return { quitadas, enUso };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const [orden, ...resto] = process.argv.slice(2);
	const version = resto.at(-1);
	if ((orden === "copiar" || orden === "activar") && !esVersion(version)) {
		console.log(`«${version}» no es un número de versión`);
		process.exit(2);
	}
	if (orden === "copiar" && resto.length === 3) {
		const [raiz, carpeta, version] = resto;
		const r = copiarCodigo(raiz, codigoDeVersion(carpeta, version));
		console.log(r.mensaje);
		process.exit(r.ok ? 0 : 1);
	} else if (orden === "activar" && resto.length === 2) {
		const [carpeta, version] = resto;
		const prueba = comprobarVersion(carpeta, version);
		if (!prueba.ok) {
			const { actual, anterior } = leerPuntero(carpeta);
			const propia = version !== actual && version !== anterior;
			const conSuNode = resolve(process.execPath).toLowerCase().startsWith(`${resolve(carpetaDeVersion(carpeta, version)).toLowerCase()}${sep}`);
			const quitada = propia && !conSuNode && quitarVersion(carpeta, version);
			console.log(`la versión ${version} no pasó su comprobación (${prueba.mensaje}): no se activó${quitada ? " y se borró lo que se instaló" : ""}${actual ? `; sigue la ${actual}` : ""}`);
			process.exit(propia && conSuNode ? 3 : 1);
		}
		const antes = activar(carpeta, version);
		const { quitadas, enUso } = limpiarVersiones(carpeta);
		const partes = [`${prueba.mensaje}; activa${antes && antes !== version ? ` (la de antes, ${antes}, queda para volver con nzc volver)` : ""}`];
		if (quitadas.length) partes.push(`versiones viejas borradas: ${quitadas.join(", ")}`);
		if (enUso.length) partes.push(`en uso, quedan hasta la próxima: ${enUso.join(", ")}`);
		console.log(partes.join(". "));
	} else {
		console.log("Uso: node versiones.mjs copiar <repositorio> <carpeta> <versión> | activar <carpeta> <versión>");
		process.exit(2);
	}
}
