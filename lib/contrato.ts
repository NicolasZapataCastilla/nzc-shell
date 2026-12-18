import { dirname, isAbsolute, relative, resolve } from "node:path";

export const PEDIDO_CONTRATO = [
	"End your report with this block, exactly, as the last lines:",
	"RESULT",
	"status: done | partial | failed",
	"summary: <one line>",
	"files: <comma-separated relative paths you changed, or for a read-only task the files your answer relies on; none if there are none>",
	"risks: <one line, or none>",
	"next: <one line>",
].join("\n");

export type Contrato = { estado: "done" | "partial" | "failed"; resumen: string; archivos: string[]; riesgos: string; siguiente: string };

const CAMPOS = ["status", "summary", "files", "risks", "next"] as const;

export function lecturasDeRuta(ruta: string, cwd: string, temporal: string): string[] {
	const limpia = ruta.trim().replace(/^"|"$/g, "");
	const lecturas = [resolve(cwd, limpia)];
	const disco = /^\/([a-zA-Z])(\/.*)?$/.exec(limpia);
	if (disco) lecturas.push(resolve(`${disco[1]!.toUpperCase()}:\\`, `.${disco[2] ?? "/"}`));
	const tmp = /^\/tmp(\/.*)?$/.exec(limpia);
	if (tmp) lecturas.push(resolve(temporal, `.${tmp[1] ?? "/"}`));
	if (!isAbsolute(limpia) && !limpia.startsWith("/") && /[\\/]/.test(limpia)) {
		const base = resolve(cwd);
		const adentro = (r: string) => {
			const rel = relative(base, r);
			return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
		};
		for (let arriba = dirname(base); ; arriba = dirname(arriba)) {
			const lectura = resolve(arriba, limpia);
			if (adentro(lectura)) lecturas.push(lectura);
			if (dirname(arriba) === arriba) break;
		}
	}
	return lecturas;
}

export function leerContrato(texto: string): Contrato | undefined {
	const lineas = texto.replace(/\r\n/g, "\n").split("\n");
	const inicio = lineas.map((l) => l.trim()).lastIndexOf("RESULT");
	if (inicio < 0) return undefined;
	const valores: Partial<Record<(typeof CAMPOS)[number], string>> = {};
	for (const l of lineas.slice(inicio + 1)) {
		const m = /^\s*(status|summary|files|risks|next)\s*:\s*(.*)$/i.exec(l);
		if (m) valores[m[1]!.toLowerCase() as (typeof CAMPOS)[number]] = m[2]!.trim();
	}
	if (CAMPOS.some((c) => valores[c] === undefined)) return undefined;
	const estado = valores.status!.toLowerCase();
	if (estado !== "done" && estado !== "partial" && estado !== "failed") return undefined;
	const archivos = /^none$/i.test(valores.files!) ? [] : valores.files!.split(",").map((a) => a.trim().replace(/^`|`$/g, "")).filter(Boolean);
	return { estado, resumen: valores.summary!, archivos, riesgos: valores.risks!, siguiente: valores.next! };
}

export type Comprobacion = {
	escritor: boolean;
	declarados: string[];
	cambiados?: Set<string>;
	nuevos?: Set<string>;
	existe: (ruta: string) => boolean;
	normalizar: (ruta: string) => string;
};

export function revisarContrato(c: Contrato | undefined, o: Comprobacion): string[] {
	if (!c) return ["no RESULT block: its claims could not be checked"];
	const problemas: string[] = [];
	const nombrados = c.archivos.map((a) => ({ a, n: o.normalizar(a) }));
	if (o.escritor) {
		const declarados = new Set(o.declarados);
		for (const { a, n } of nombrados) if (!declarados.has(n)) problemas.push(`says it changed ${a}, which was not among its declared files`);
		if (o.cambiados) {
			for (const { a, n } of nombrados) if (declarados.has(n) && !o.cambiados.has(n)) problemas.push(`says it changed ${a}, but Git shows no change there`);
			const nuevos = o.nuevos ?? o.cambiados;
			if (!nombrados.length && [...nuevos].some((f) => declarados.has(f))) problemas.push("says it changed nothing, but Git shows new changes in its declared files");
		}
	} else {
		for (const { a } of nombrados) if (!o.existe(a)) problemas.push(`relies on ${a}, which does not exist`);
	}
	return problemas;
}
