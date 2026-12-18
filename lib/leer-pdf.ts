import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { lugaresDeLaSesion, paqueteEnLaVersion } from "../config/lanzador/aislado.mjs";

export const MEGAS_MAXIMOS = 20;
export const CARACTERES_MAXIMOS = 60_000;

type Unpdf = {
	getDocumentProxy: (datos: Uint8Array) => Promise<unknown>;
	extractText: (pdf: unknown, opciones: { mergePages: false }) => Promise<{ totalPages: number; text: string[] }>;
};

export function rutaDeUnpdf(carpetaPi: string, lugares: { web: string; claude: string } | undefined = lugaresDeLaSesion()): string | undefined {
	const web = lugares ? paqueteEnLaVersion(lugares, "pi-web-access") : join(carpetaPi, "npm", "node_modules", "pi-web-access");
	try {
		return join(dirname(createRequire(join(web, "package.json")).resolve("unpdf")), "index.mjs");
	} catch {
		return undefined;
	}
}

export async function cargarUnpdf(ruta: string): Promise<Unpdf> {
	return (await import(pathToFileURL(ruta).href)) as Unpdf;
}

export type Lectura = { paginas: number; desde: number; hasta: number; texto: string; recortado: boolean; sinTexto: boolean };

export async function textoDePdf(datos: Uint8Array, unpdf: Unpdf, pedido: { desde?: number; hasta?: number } = {}): Promise<Lectura> {
	const pdf = await unpdf.getDocumentProxy(datos.slice());
	const { totalPages, text } = await unpdf.extractText(pdf, { mergePages: false });
	const desde = Math.min(Math.max(1, Math.floor(pedido.desde ?? 1)), Math.max(1, totalPages));
	const hasta = Math.min(Math.max(desde, Math.floor(pedido.hasta ?? totalPages)), totalPages);
	const partes: string[] = [];
	let largo = 0;
	let recortado = false;
	let ultima = desde - 1;
	for (let n = desde; n <= hasta; n++) {
		const pagina = `--- Página ${n} ---\n${(text[n - 1] ?? "").trim()}`;
		if (largo + pagina.length > CARACTERES_MAXIMOS && partes.length > 0) {
			recortado = true;
			break;
		}
		partes.push(pagina.length > CARACTERES_MAXIMOS ? pagina.slice(0, CARACTERES_MAXIMOS) : pagina);
		recortado ||= pagina.length > CARACTERES_MAXIMOS;
		largo += pagina.length + 2;
		ultima = n;
	}
	const sinTexto = text.slice(desde - 1, hasta).every((t) => !t?.trim());
	return { paginas: totalPages, desde, hasta: ultima, texto: partes.join("\n\n"), recortado, sinTexto };
}
