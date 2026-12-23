import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { CARPETA_MEMORIA, escribirProyecto, FICHA_DE_PROYECTO } from "../memoriam/pi/capa/memoria.ts";
import { guardarInicio, iniciarGit, motivoNoApto, nombreDeCarpeta, raizRepo, repoAjeno, sumarAlGitignore } from "./puntos.ts";
import { asegurarComun, PARTE_COMUN } from "./comun.ts";
import { crearInstrucciones, PLANTILLA_TRABAJO } from "./instrucciones.ts";
import { agregarTrabajo, esCarpetaProtegida, MONOLITICO } from "./espacios-lista.ts";
import { proyectoDeCarpeta } from "./proyectos.ts";
import { carpetaDelProyectoDe } from "./mudanza.ts";

export type Alta = { carpetaProyecto: string; parte: string; id: string; teniaTrabajo?: boolean };

export const PEDIDO_DE_MAPA = "Lee este proyecto una vez y deja su mapa en la wiki: qué es, cómo está ordenado, qué tiene hecho según su Git y qué falta.";

function escribirJson(ruta: string, datos: unknown): void {
	mkdirSync(dirname(ruta), { recursive: true });
	writeFileSync(ruta + ".tmp", JSON.stringify(datos, null, 2), "utf8");
	renameSync(ruta + ".tmp", ruta);
}

export const MOTIVO_REPO_AJENO = "su Git es de otro usuario de Windows: primero confía en ella en la pestaña GIT (▶ Confiar en esta carpeta)";

export async function motivoParaNoSerTrabajo(carpeta: string): Promise<string | undefined> {
	const ruta = resolve(carpeta);
	if (!existsSync(ruta)) return "la carpeta no existe";
	if (esCarpetaProtegida(ruta)) return "es la raíz de un disco, tu carpeta personal, un espacio de proyectos o su carpeta Monolítico o Modular";
	if (await repoAjeno(ruta)) return MOTIVO_REPO_AJENO;
	if (proyectoDeCarpeta(ruta) || carpetaDelProyectoDe(ruta)) return "ya es un proyecto o está dentro de uno";
	const raiz = await raizRepo(ruta);
	if (raiz && resolve(raiz).toLowerCase() !== ruta.toLowerCase()) return `está dentro de otro repositorio de Git (${raiz})`;
	return motivoNoApto(ruta);
}

export async function darDeAltaMonolitico(datos: { nombre: string; espacio: string }, fecha = new Date()): Promise<Alta> {
	const nombre = nombreDeCarpeta(datos.nombre);
	const ruta = join(resolve(datos.espacio), MONOLITICO, nombre);
	if (existsSync(ruta)) throw new Error(`Ya hay una carpeta "${nombre}" en ${MONOLITICO}.`);
	mkdirSync(ruta, { recursive: true });
	return darDeAltaEnSitio(ruta, fecha);
}

export async function darDeAltaEnSitio(carpeta: string, fecha = new Date()): Promise<Alta> {
	const ruta = resolve(carpeta);
	const motivo = await motivoParaNoSerTrabajo(ruta);
	if (motivo) throw new Error(`Esta carpeta no puede ser un proyecto de un solo trabajo: ${motivo}.`);
	const nombre = basename(ruta);
	const teniaTrabajo = readdirSync(ruta).length > 0;
	const g = await iniciarGit(ruta);
	if (g.estado === "no-apto") throw new Error(`Esta carpeta no puede ser un proyecto de un solo trabajo: ${g.motivo}.`);
	escribirJson(join(ruta, FICHA_DE_PROYECTO), { nombre, creado: fecha.getTime(), ubicacion: ruta, modo: "unico" });
	sumarAlGitignore(ruta, [`/${FICHA_DE_PROYECTO}`, "/.propositos/", `/${PARTE_COMUN}/`, `/${CARPETA_MEMORIA}/`, "/worktrees/"], "Del entorno: la ficha, los propósitos, la memoria (con su propio Git) y las ramas");
	escribirProyecto(ruta, nombre);
	crearInstrucciones(ruta, PLANTILLA_TRABAJO, { lugar: nombre });
	await asegurarComun(ruta, nombre, fecha);
	if (g.estado === "iniciado") await guardarInicio(g.raiz);
	agregarTrabajo(ruta);
	return { carpetaProyecto: ruta, parte: ruta, id: nombre, teniaTrabajo };
}
