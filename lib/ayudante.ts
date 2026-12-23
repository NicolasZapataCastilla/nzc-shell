import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lugaresDeLaSesion, paqueteEnLaVersion } from "../config/lanzador/aislado.mjs";
import { temperaturaDelAyudante } from "./temperatura.ts";

const PAQUETE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PAQUETE_DE_PROVEEDOR: Record<string, string> = { "claude-bridge": "pi-claude-bridge" };
const HERRAMIENTAS_WEB = new Set(["web_search", "fetch_content", "code_search", "get_search_content"]);
const HERRAMIENTAS_CON_EFECTO = new Set(["bash", "edit", "write"]);

export function extensionesDePaquete(nombre: string, carpetaPi: string, lugares: { web: string; claude: string } | undefined = lugaresDeLaSesion()): string[] {
	const raiz = lugares ? paqueteEnLaVersion(lugares, nombre) : join(carpetaPi, "npm", "node_modules", nombre);
	try {
		const pkg = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8")) as { pi?: { extensions?: string[] } };
		return (pkg.pi?.extensions ?? []).map((e) => resolve(raiz, e));
	} catch {
		return [];
	}
}

export function extensionesDelAyudante(
	p: { nombre?: string; herramientas?: string[]; sinHerramientas?: boolean },
	modelo: string | undefined,
	paquetes: (nombre: string) => string[],
	conTablero = false,
): string[] {
	const salida = [join(PAQUETE, "extensions", "ocultar-claves.ts")];
	const proveedor = modelo?.includes("/") ? modelo.split("/")[0] : undefined;
	const delProveedor = proveedor ? PAQUETE_DE_PROVEEDOR[proveedor] : undefined;
	if (delProveedor) salida.push(...paquetes(delProveedor));
	if (proveedor === "claude-bridge") salida.push(join(PAQUETE, "extensions", "modelos-adelantados.ts"));
	const herramientas = p.sinHerramientas ? [] : p.herramientas;
	if (herramientas === undefined || herramientas.some((h) => HERRAMIENTAS_WEB.has(h))) salida.push(...paquetes("pi-web-access"));
	if (herramientas === undefined || herramientas.some((h) => HERRAMIENTAS_CON_EFECTO.has(h))) salida.push(join(PAQUETE, "extensions", "guardia.ts"));
	if (conTablero) salida.push(join(PAQUETE, "extensions", "tablero-de-tareas.ts"));
	if (p.nombre && temperaturaDelAyudante(p.nombre, modelo) !== undefined) salida.push(join(PAQUETE, "extensions", "temperatura.ts"));
	return salida;
}

export function argumentosLivianos(p: { nombre?: string; herramientas?: string[]; sinHerramientas?: boolean }, modelo: string | undefined, carpetaPi: string, conTablero = false): string[] {
	const args = ["--no-extensions", "--no-skills"];
	for (const e of extensionesDelAyudante(p, modelo, (n) => extensionesDePaquete(n, carpetaPi), conTablero)) args.push("-e", e);
	if (!p.sinHerramientas) args.push("--no-mcp");
	return args;
}

export const EXTENSION_DEL_TOPE = join(PAQUETE, "extensions", "aviso-del-tope.ts");

const TOPE_QUE_HACE = 60;
const VERBO: Record<string, string> = { read: "lee", edit: "edita", write: "escribe" };

export function queHace(herramienta: string, args: { path?: string; file_path?: string; command?: string; accion?: string } | undefined): string {
	const corto = (t: string) => {
		const limpio = t.replace(/\s+/g, " ").trim();
		return limpio.length > TOPE_QUE_HACE ? `${limpio.slice(0, TOPE_QUE_HACE - 1).trimEnd()}…` : limpio;
	};
	const ruta = (args?.path ?? args?.file_path ?? "").replace(/\\/g, "/");
	const verbo = VERBO[herramienta];
	if (verbo) return corto(ruta ? `${verbo} ${ruta}` : verbo);
	if (herramienta === "bash") return corto(`corre ${(args?.command ?? "").split("\n")[0]}`);
	if (herramienta === "tablero") return args?.accion === "nota" ? "deja una nota en el tablero" : "mira el tablero";
	return corto(`usa ${herramienta}`);
}

export type SkillDisponible = { nombre: string; ruta: string };

export function skillsPedidas(nombres: string[] | undefined, disponibles: SkillDisponible[]): { elegidas: SkillDisponible[]; faltan: string[] } {
	const elegidas: SkillDisponible[] = [];
	const faltan: string[] = [];
	for (const n of new Set((nombres ?? []).map((x) => x.trim().replace(/^\/?skill:/, "")).filter(Boolean))) {
		const s = disponibles.find((d) => d.nombre === n);
		if (s) elegidas.push(s);
		else faltan.push(n);
	}
	return { elegidas, faltan };
}

export const pedidoDeSkills = (skills: SkillDisponible[]) =>
	skills.length ? `\n\nBefore anything else, read these skills whole and follow them; your report names each one you applied:\n${skills.map((s) => `- ${s.nombre}: ${s.ruta.replace(/\\/g, "/")}`).join("\n")}` : "";
