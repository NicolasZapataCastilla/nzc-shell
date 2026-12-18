import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { carpetaComun, CARPETA_MEMORIA, esParteComun, escribirProyecto, PARTE_COMUN } from "../memoriam/pi/capa/memoria.ts";
import { guardarInicio, iniciarGit, iniciarGitAnidado, sumarAlGitignore } from "./puntos.ts";
import { marcaIso, marcaLegible } from "../memoriam/pi/wiki/marca.ts";

export { carpetaComun, esParteComun, PARTE_COMUN };
export const PLANTILLA_COMUN = fileURLToPath(new URL("../memoriam/plantilla-comun/", import.meta.url));

export type ResultadoComun = "creada" | "ya-existe" | "error";

function copiarPlantilla(origen: string, destino: string, valores: Record<string, string>): void {
	mkdirSync(destino, { recursive: true });
	for (const nombre of readdirSync(origen)) {
		const de = join(origen, nombre);
		const a = join(destino, nombre.replace(/\.plantilla\.md$/, ".md"));
		if (statSync(de).isDirectory()) {
			copiarPlantilla(de, a, valores);
			continue;
		}
		if (existsSync(a)) continue;
		if (nombre.endsWith(".md")) {
			const texto = readFileSync(de, "utf8").replace(/\r\n/g, "\n").replace(/\{\{(\w+)\}\}/g, (m, k: string) => valores[k] ?? m);
			writeFileSync(a, texto, "utf8");
		} else copyFileSync(de, a);
	}
}

export { marcaIso, marcaLegible } from "../memoriam/pi/wiki/marca.ts";

export function tieneComun(carpetaProyecto: string): boolean {
	const c = join(carpetaProyecto, PARTE_COMUN);
	return existsSync(join(c, "wiki")) || existsSync(join(c, ".git"));
}

export async function asegurarComun(carpetaProyecto: string, nombreProyecto: string, fecha = new Date(), { anidada = existsSync(join(carpetaProyecto, ".git")) }: { anidada?: boolean } = {}): Promise<ResultadoComun> {
	if (tieneComun(carpetaProyecto)) return "ya-existe";
	if (!existsSync(carpetaProyecto)) return "error";
	const parte = join(carpetaProyecto, PARTE_COMUN);
	try {
		mkdirSync(parte, { recursive: true });
		mkdirSync(join(parte, "wiki"));
	} catch {
		return existsSync(join(parte, "wiki")) ? "ya-existe" : "error";
	}
	try {
		copiarPlantilla(PLANTILLA_COMUN, parte, { proyecto: nombreProyecto, marca: marcaIso(fecha), cuando: marcaLegible(fecha) });
		const g = anidada ? await iniciarGitAnidado(parte) : await iniciarGit(parte);
		if (g.estado === "no-apto") return "error";
		sumarAlGitignore(parte, [`${CARPETA_MEMORIA}/`], "La base de la memoria (memoriam/pi/capa/memoria.ts)");
		escribirProyecto(parte, nombreProyecto);
		if (g.estado === "iniciado") await guardarInicio(g.raiz);
		return "creada";
	} catch {
		return "error";
	}
}
