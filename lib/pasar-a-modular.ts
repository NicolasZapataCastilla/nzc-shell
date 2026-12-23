import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { CARPETA_MEMORIA, FICHA_DE_PROYECTO, nombreDeFicha, PARTE_COMUN } from "../memoriam/pi/capa/memoria.ts";
import type { Alta } from "./alta-en-sitio.ts";
import { borrar } from "./borrar.ts";
import { asegurarComun } from "./comun.ts";
import { espaciosDeProyectos, MODULAR, olvidarCarpeta, parteValida, raicesDe, siguienteCodigo } from "./espacios-lista.ts";
import { instruccionesDeTrabajoAParte } from "./instrucciones.ts";
import { copiarCarpeta, motivoParaNoCopiar } from "./mover-a-monolitico.ts";
import { copiarConversacionesDe } from "./mudanza.ts";
import { prepararParte } from "./partes.ts";
import { CARPETA_PROPOSITOS, esDeUnSoloTrabajo, reponerEspejos, rutasDelProposito } from "./proyectos.ts";
import { guardar, hayPreparado, nombreDeCarpeta, pendientes } from "./puntos.ts";

const normal = (r: string) => resolve(r).toLowerCase();
const dentroOIgual = (madre: string, ruta: string) => {
	const rel = relative(normal(madre), normal(ruta));
	return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
};
const barras = (r: string) => r.replace(/\\/g, "/");
const DEL_PROYECTO = [PARTE_COMUN, CARPETA_PROPOSITOS, FICHA_DE_PROYECTO];
const esDelProyecto = (rel: string) => DEL_PROYECTO.includes(barras(rel).split("/")[0]!);
const enLaBase = join(PARTE_COMUN, CARPETA_MEMORIA) + sep;
const TEMPORALES_DEL_MOTOR = enLaBase + "tmp";
const seCopiaAparte = (rel: string) => rel === TEMPORALES_DEL_MOTOR || (rel.startsWith(enLaBase) && /\.db(-wal|-shm|-journal)?$/i.test(rel));

export const enModular = (carpeta: string, espacios: string[]): boolean => espacios.some((e) => normal(carpeta) !== normal(join(e, MODULAR)) && dentroOIgual(join(e, MODULAR), carpeta));

export type EnUso = { sesiones: { pid: number; numero: number; carpeta: string }[]; procesos: { nombre: string; carpeta: string; fin?: number }[]; yo: number };

export function motivoParaNoPasar(carpeta: string, uso: EnUso): string | undefined {
	const otras = uso.sesiones.filter((s) => s.pid !== uso.yo && dentroOIgual(carpeta, s.carpeta));
	if (otras.length) return `hay ${otras.length === 1 ? "otra sesión abierta" : `otras ${otras.length} sesiones abiertas`} en esta carpeta: ciérrala${otras.length === 1 ? "" : "s"} primero`;
	const corriendo = uso.procesos.find((p) => p.fin === undefined && dentroOIgual(carpeta, p.carpeta));
	if (corriendo) return `"${corriendo.nombre}" está corriendo en esta carpeta: detenlo primero en MAIN`;
	return motivoParaNoCopiar(carpeta);
}

const GUION_DE_LA_BASE = `
const { DatabaseSync, backup } = require("node:sqlite");
const [, origen, destino] = process.argv;
const contar = (db) => {
	const tablas = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
	return JSON.stringify(tablas.map(({ name }) => [name, db.prepare('SELECT count(*) AS n FROM "' + name.replaceAll('"', '""') + '"').get().n]));
};
(async () => {
	const a = new DatabaseSync(origen, { readOnly: true });
	await backup(a, destino);
	const b = new DatabaseSync(destino);
	const sana = b.prepare("PRAGMA integrity_check").get().integrity_check;
	if (sana !== "ok") throw new Error(sana);
	if (contar(a) !== contar(b)) throw new Error("no tiene lo mismo que la original");
	b.close();
	a.close();
})().catch((e) => {
	console.error(e.message);
	process.exit(1);
});
`;

function copiarBase(origen: string, destino: string): Promise<void> {
	return new Promise((listo, falla) => {
		execFile(process.execPath, ["--no-warnings", "-e", GUION_DE_LA_BASE, origen, destino], { windowsHide: true, timeout: 120000, encoding: "utf8" }, (e, _salida, error) => {
			if (e) falla(new Error(`La memoria no se pudo copiar (${error.trim().split("\n")[0] || e.message.split("\n")[0]}).`));
			else listo();
		});
	});
}

async function copiarBases(origen: string, copia: string): Promise<void> {
	const madre = join(origen, PARTE_COMUN, CARPETA_MEMORIA);
	const bases = existsSync(madre) ? readdirSync(madre).filter((n) => /\.db$/i.test(n)) : [];
	for (const n of bases) await copiarBase(join(madre, n), join(copia, PARTE_COMUN, CARPETA_MEMORIA, n));
}

const leerJson = (ruta: string) => JSON.parse(readFileSync(ruta, "utf8").replace(/^\uFEFF/, "")) as Record<string, unknown>;
const escribirJson = (ruta: string, datos: unknown) => {
	writeFileSync(ruta + ".tmp", JSON.stringify(datos, null, 2), "utf8");
	renameSync(ruta + ".tmp", ruta);
};

function propositosALaParte(carpetaProyecto: string, origen: string, parte: string): void {
	const madre = join(carpetaProyecto, CARPETA_PROPOSITOS);
	const nueva = (ruta: string) => {
		if (isAbsolute(ruta) && !dentroOIgual(origen, ruta)) return ruta;
		const rel = barras(isAbsolute(ruta) ? relative(resolve(origen), resolve(ruta)) : ruta).replace(/^\.\/?/, "");
		return esDelProyecto(rel) ? rel : [parte, rel].filter(Boolean).join("/");
	};
	for (const id of existsSync(madre) ? readdirSync(madre) : []) {
		const ruta = join(madre, id, "proposito.json");
		if (existsSync(ruta)) escribirJson(ruta, rutasDelProposito(leerJson(ruta), nueva));
	}
}

export type DatosDelPase = { origen: string; espacio: string; parte: string; perfil?: string; nombre?: string; carpetaPi: string };
export type Pase = Alta & { chats: number; fallaDeChats?: string };

export async function pasarAModular(datos: DatosDelPase, fecha = new Date()): Promise<Pase> {
	const origen = resolve(datos.origen);
	const nombreParte = datos.parte.trim().replace(/\s+/g, " ");
	if (!parteValida(nombreParte)) throw new Error(`"${datos.parte}" no sirve como nombre de la primera parte.`);
	const motivo = dentroOIgual(origen, datos.espacio) ? "tu carpeta de proyectos está adentro" : motivoParaNoCopiar(origen);
	if (motivo) throw new Error(`No se puede pasar a ${MODULAR}: ${motivo}.`);
	const eraProyecto = esDeUnSoloTrabajo(origen) ? nombreDeFicha(origen) : undefined;
	const nombre = eraProyecto ?? (datos.nombre?.trim().replace(/\s+/g, " ") || basename(origen));
	const espacio = resolve(datos.espacio);
	const codigo = siguienteCodigo(raicesDe([...new Set([...espaciosDeProyectos(), espacio])]), fecha);
	const id = `${codigo} ${nombreDeCarpeta(nombre)}`;
	const carpetaProyecto = join(espacio, MODULAR, id);
	if (existsSync(carpetaProyecto)) throw new Error(`Ya existe la carpeta ${carpetaProyecto}.`);
	mkdirSync(carpetaProyecto, { recursive: true });
	const parte = join(carpetaProyecto, nombreParte);
	try {
		copiarCarpeta(origen, parte, eraProyecto ? seCopiaAparte : undefined);
		if (eraProyecto) {
			await copiarBases(origen, parte);
			for (const n of DEL_PROYECTO) if (existsSync(join(parte, n))) renameSync(join(parte, n), join(carpetaProyecto, n));
			const { modo: _modo, ...ficha } = leerJson(join(carpetaProyecto, FICHA_DE_PROYECTO));
			escribirJson(join(carpetaProyecto, FICHA_DE_PROYECTO), { ...ficha, codigo, ubicacion: carpetaProyecto });
			propositosALaParte(carpetaProyecto, origen, nombreParte);
			const limpia = !(await pendientes(parte)).length && !(await hayPreparado(parte));
			if (instruccionesDeTrabajoAParte(parte, nombreParte, nombre) && limpia) await guardar(parte, `Pasar a ${MODULAR}: parte ${nombreParte}`);
		} else {
			escribirJson(join(carpetaProyecto, FICHA_DE_PROYECTO), { nombre: id, codigo, creado: fecha.getTime(), ubicacion: carpetaProyecto });
			await asegurarComun(carpetaProyecto, id, fecha);
		}
		await prepararParte(carpetaProyecto, eraProyecto ?? id, nombreParte, { perfil: datos.perfil?.trim() || undefined, recibeDe: [] });
	} catch (e) {
		borrar(carpetaProyecto, { carpeta: true });
		throw e;
	}
	if (eraProyecto) reponerEspejos({ id, nombre, creado: 0, carpeta: carpetaProyecto });
	let chats = 0;
	let fallaDeChats: string | undefined;
	try {
		chats = copiarConversacionesDe(datos.carpetaPi, origen, (rel) => join(eraProyecto && esDelProyecto(rel) ? carpetaProyecto : parte, rel));
	} catch (e) {
		fallaDeChats = (e as Error).message;
	}
	olvidarCarpeta(origen);
	return { carpetaProyecto, parte, id: eraProyecto ?? id, chats, ...(fallaDeChats ? { fallaDeChats } : {}) };
}
