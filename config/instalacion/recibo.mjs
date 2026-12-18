import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ARCHIVO = "recibo.json";
export const TIPOS = ["path", "fragmento", "cortafuegos", "chrome"];

export const huellaDe = (ruta) => createHash("sha256").update(readFileSync(ruta)).digest("hex");

export function leerRecibo(carpeta) {
	try {
		const datos = JSON.parse(readFileSync(join(carpeta, ARCHIVO), "utf8"));
		if (datos?.schema === 1 && datos.entradas && typeof datos.entradas === "object") return datos;
	} catch {
	}
	return { schema: 1, entradas: {} };
}

function guardar(carpeta, recibo) {
	const destino = join(carpeta, ARCHIVO);
	const temporal = `${destino}.${process.pid}`;
	writeFileSync(temporal, `${JSON.stringify(recibo, null, "\t")}\n`);
	renameSync(temporal, destino);
}

export function huellasDeCarpeta(carpeta) {
	const archivos = {};
	for (const nombre of readdirSync(carpeta)) {
		const ruta = join(carpeta, nombre);
		if (lstatSync(ruta).isFile()) archivos[nombre] = huellaDe(ruta);
	}
	return archivos;
}

export function anotar(carpeta, tipo, datos) {
	if (!TIPOS.includes(tipo)) throw new Error(`tipo de entrada desconocido: ${tipo}`);
	if (!existsSync(carpeta)) throw new Error(`no existe la carpeta de nzc-shell: ${carpeta}`);
	const entrada = { ...datos };
	if (tipo === "fragmento") {
		if (!entrada.carpeta) throw new Error("falta carpeta=<ruta> del fragmento");
		entrada.archivos = huellasDeCarpeta(entrada.carpeta);
	}
	const recibo = leerRecibo(carpeta);
	recibo.entradas[tipo] = entrada;
	guardar(carpeta, recibo);
	return recibo;
}

export function quitarEntrada(carpeta, tipo) {
	const recibo = leerRecibo(carpeta);
	if (!(tipo in recibo.entradas)) return false;
	delete recibo.entradas[tipo];
	guardar(carpeta, recibo);
	return true;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const [orden, carpeta, tipo, ...pares] = process.argv.slice(2);
	if (orden !== "anotar" || !carpeta || !tipo) {
		console.log("Uso: node recibo.mjs anotar <carpeta de nzc-shell> <tipo> clave=valor ...");
		process.exit(2);
	}
	try {
		const datos = Object.fromEntries(pares.map((p) => [p.slice(0, p.indexOf("=")), p.slice(p.indexOf("=") + 1)]));
		anotar(resolve(carpeta), tipo, datos);
		console.log(`anotado en el recibo: ${tipo}`);
	} catch (error) {
		console.log(`no se anotó en el recibo: ${ (error).message}`);
		process.exitCode = 1;
	}
}
