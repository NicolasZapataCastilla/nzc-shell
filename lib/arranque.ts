import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type Presupuesto = { techoArranque: number; metaArranque: number | null; topeArchivoDeContexto: number; limiteBusquedaDeHerramientas: number };
export type PesoDeArranque = {
	instrucciones: number;
	archivos: { ruta: string; tokens: number; caracteres: number }[];
	herramientas: { nombre: string; tokens: number }[];
	total: number;
};

const PAQUETE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const POR_DEFECTO: Presupuesto = { techoArranque: 30000, metaArranque: null, topeArchivoDeContexto: 5000, limiteBusquedaDeHerramientas: 3 };

export const estimarTokens = (texto: string) => Math.round(texto.length / 4);

export function leerPresupuesto(archivo = join(PAQUETE, "config", "presupuesto.json")): Presupuesto {
	try {
		const p = JSON.parse(readFileSync(archivo, "utf8")) as Partial<Presupuesto>;
		const numero = (v: unknown, si: number) => (typeof v === "number" && v > 0 ? v : si);
		return {
			techoArranque: numero(p.techoArranque, POR_DEFECTO.techoArranque),
			metaArranque: typeof p.metaArranque === "number" && p.metaArranque > 0 ? p.metaArranque : null,
			topeArchivoDeContexto: numero(p.topeArchivoDeContexto, POR_DEFECTO.topeArchivoDeContexto),
			limiteBusquedaDeHerramientas: numero(p.limiteBusquedaDeHerramientas, POR_DEFECTO.limiteBusquedaDeHerramientas),
		};
	} catch {
		return { ...POR_DEFECTO };
	}
}

export function pesoDeArranque(entrada: {
	instrucciones: string;
	archivos: { path: string; content: string }[];
	herramientas: { name: string; description?: string; parameters?: unknown }[];
}): PesoDeArranque {
	const instrucciones = estimarTokens(entrada.instrucciones);
	const archivos = entrada.archivos
		.map((a) => ({ ruta: a.path, tokens: estimarTokens(a.content), caracteres: a.content.length }))
		.sort((a, b) => b.tokens - a.tokens);
	const herramientas = entrada.herramientas
		.map((h) => ({ nombre: h.name, tokens: estimarTokens(JSON.stringify({ name: h.name, description: h.description, parameters: h.parameters })) }))
		.sort((a, b) => b.tokens - a.tokens);
	const total = instrucciones + herramientas.reduce((s, h) => s + h.tokens, 0);
	return { instrucciones, archivos, herramientas, total };
}

const MARGEN_DEL_AVISO = 1.1;

export function avisoDeTecho(peso: PesoDeArranque, presupuesto: Presupuesto): string | undefined {
	if (peso.total <= presupuesto.techoArranque * MARGEN_DEL_AVISO) return undefined;
	const mayores = peso.herramientas.slice(0, 3).map((h) => `${h.nombre} ≈ ${h.tokens.toLocaleString("es-PE").replace(/,/g, ".")}`).join(", ");
	const f = (n: number) => n.toLocaleString("es-PE").replace(/,/g, ".");
	return `Esta conversación arranca con más de lo recomendado: cada pedido gasta un poco más. (≈ ${f(peso.total)} tokens, por encima del techo de ${f(presupuesto.techoArranque)}; instrucciones ≈ ${f(peso.instrucciones)}; lo que más pesa: ${mayores}. El detalle: clic en el medidor «ctx» de la barra → En qué se va el contexto.)`;
}

const nombreYCarpeta = (ruta: string, marca: string) => {
	const corte = Math.max(ruta.lastIndexOf("/"), ruta.lastIndexOf("\\"));
	return corte < 0 ? `${ruta}${marca}` : `${ruta.slice(corte + 1)}${marca} en ${ruta.slice(0, corte)}`;
};

export function seccionArranque(peso: PesoDeArranque, presupuesto: Presupuesto, real?: number, usos: Map<string, number> = new Map(), lugar?: { lugar: string; diferidas: string[] }): string {
	const f = (n: number) => n.toLocaleString("es-PE").replace(/,/g, ".");
	const p: string[] = ["## Arranque", ""];
	p.push(`Lo que el modelo recibe en **cada** pedido antes de la conversación, estimado en el equipo (1 token ≈ 4 letras): **≈ ${f(peso.total)} tokens**.`);
	const estado = peso.total > presupuesto.techoArranque ? "por encima del techo" : "dentro del techo";
	p.push(`Techo: ${f(presupuesto.techoArranque)} (${estado})${presupuesto.metaArranque ? `; meta: ${f(presupuesto.metaArranque)}` : ""}.${real ? ` Real del primer pedido según el modelo: ${f(real)}.` : ""}`);
	if (lugar) {
		p.push("");
		p.push(`**Lugar: ${lugar.lugar}.** Se declaran las herramientas de este lugar (config/herramientas.json). Diferidas, al alcance de la búsqueda de herramientas (${lugar.diferidas.length}): ${lugar.diferidas.join(", ") || "ninguna"}.`);
	}
	p.push("");
	p.push("| Parte | Tokens |");
	p.push("|---|---:|");
	p.push(`| Instrucciones (con los archivos de contexto) | ≈ ${f(peso.instrucciones)} |`);
	p.push(`| Herramientas declaradas (${peso.herramientas.length}) | ≈ ${f(peso.herramientas.reduce((s, h) => s + h.tokens, 0))} |`);
	p.push("");
	if (peso.archivos.length) {
		p.push(`**Archivos de contexto (${peso.archivos.length})**`);
		p.push(`Se cargan solos en cada sesión, desde la carpeta de trabajo y todas las de arriba. Tope por archivo: ${f(presupuesto.topeArchivoDeContexto)} caracteres.`);
		p.push("");
		p.push("| Archivo | Caracteres | Tokens |");
		p.push("|---|---:|---:|");
		for (const a of peso.archivos) p.push(`| ${nombreYCarpeta(a.ruta, a.caracteres > presupuesto.topeArchivoDeContexto ? " ⚠" : "")} | ${f(a.caracteres)} | ≈ ${f(a.tokens)} |`);
		p.push("");
	}
	p.push("**Herramientas declaradas, de la que más pesa a la que menos**");
	p.push("");
	p.push("| Herramienta | Tokens | Usos en esta conversación |");
	p.push("|---|---:|---:|");
	for (const h of peso.herramientas) p.push(`| ${h.nombre} | ≈ ${f(h.tokens)} | ${usos.get(h.nombre) ?? 0} |`);
	return p.join("\n");
}
