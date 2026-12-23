import { getAgentDir, parseFrontmatter } from "@earendil-works/pi-coding-agent";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Nivel, nivelValido, PUESTOS_BASE } from "./reparto.ts";

export type Puesto = {
	id: string;
	nombre: string;
	descripcion: string;
	herramientas?: string[];
	nivel?: Nivel;
	instrucciones: string;
	escritor: boolean;
	archivo: string;
	sinHerramientas?: boolean;
	contextoCompleto?: boolean;
};

const lista = (v: unknown): string[] =>
	(Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : [])
		.filter((x): x is string => typeof x === "string")
		.map((x) => x.trim())
		.filter(Boolean);

export const carpetaPuestos = () => join(getAgentDir(), "agents");

export function leerPuestos(): Puesto[] {
	const carpeta = carpetaPuestos();
	if (!existsSync(carpeta)) return [];
	const puestos: Puesto[] = [];
	for (const n of readdirSync(carpeta)) {
		if (!n.endsWith(".md")) continue;
		try {
			const archivo = join(carpeta, n);
			const { frontmatter: f, body } = parseFrontmatter<Record<string, unknown>>(readFileSync(archivo, "utf8"));
			if (typeof f.name !== "string" || typeof f.description !== "string") continue;
			const herramientas = lista(f.tools).filter((h) => h !== "delegar");
			const id = f.name.toLowerCase();
			puestos.push({
				id,
				nombre: f.name,
				descripcion: f.description,
				herramientas: herramientas.length ? herramientas : undefined,
				nivel: nivelValido(f.level) ? f.level : PUESTOS_BASE[id],
				instrucciones: body,
				escritor: herramientas.includes("write") || herramientas.includes("edit"),
				archivo,
				contextoCompleto: f.context === "full",
			});
		} catch {
		}
	}
	return puestos.sort((a, b) => a.nombre.localeCompare(b.nombre));
}
