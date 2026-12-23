import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Marked } from "@earendil-works/pi-tui";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

type Tramo = { cls: string; text: string };
type Arte = { width: number; warnings: string[]; plain: string[]; styled: Tramo[][] };
type Tema = { fg: (color: string, texto: string) => string; bold: (texto: string) => string };

let dibujar: ((fuente: string) => Arte | undefined) | undefined;
let tema: Tema | undefined;
const lector = new Marked();

const COLOR: Record<string, string> = { border: "borderMuted", text: "text", edge: "accent", edgeLabel: "muted", title: "accent" };

async function cargarDibujante(): Promise<void> {
	try {
		const requerir = createRequire(process.argv[1] ?? import.meta.url);
		const modulo = (await import(pathToFileURL(requerir.resolve("grok-mermaid")).href)) as { render: (f: string) => Arte | undefined };
		dibujar = modulo.render;
	} catch {
		dibujar = undefined;
	}
}

export function aVertical(fuente: string): string | undefined {
	const cambiado = fuente.replace(/^(\s*(?:flowchart|graph))\s+(?:LR|RL)\b/i, "$1 TD");
	return cambiado === fuente ? undefined : cambiado;
}

function enLineas(arte: Arte): string {
	const filas = tema
		? arte.styled.map((fila) => fila.map((t) => (t.cls === "title" ? tema!.fg("accent", tema!.bold(t.text)) : COLOR[t.cls] ? tema!.fg(COLOR[t.cls], t.text) : t.text)).join(""))
		: arte.plain;
	return `${filas
		.map((fila) => {
			const contenido = fila || " ";
			const mayor = Math.max(0, ...Array.from(contenido.matchAll(/`+/g), (m) => m[0].length));
			const cerca = "`".repeat(mayor + 1);
			const espacio = contenido.startsWith("`") || contenido.endsWith("`") ? " " : "";
			return `${cerca}${espacio}${contenido}${espacio}${cerca}`;
		})
		.join("  \n")}\n`;
}

export function transformar(markdown: string, ancho: number, enCurso: boolean): string {
	if (!markdown.includes("```mermaid") && !markdown.includes("Mermaid diagram not rendered")) return markdown;
	const salida = lector
		.lexer(markdown)
		.map((token) => {
			const t = token as { type: string; lang?: string; text?: string; raw: string };
			if (t.type !== "code" || t.lang?.trim().split(/\s+/, 1)[0]?.toLowerCase() !== "mermaid" || !dibujar) return t.raw;
			const vertical = aVertical(t.text ?? "");
			const arte = vertical ? dibujar(vertical) : undefined;
			if (arte && arte.width <= ancho && arte.warnings.length === 0) return enLineas(arte);
			if (enCurso) return t.raw;
			const dePie = dibujar(t.text ?? "");
			if (dePie && dePie.warnings.length === 0 && dePie.width > ancho) return `${t.raw}\n*El diagrama no entra en este ancho: agranda la ventana para verlo dibujado.*\n`;
			return t.raw;
		})
		.join("");
	return salida.replaceAll("Mermaid diagram not rendered:", "No se pudo dibujar el diagrama:");
}

export default function diagramas(pi: ExtensionAPI): void {
	void cargarDibujante();
	pi.on("session_start", (_e, ctx) => {
		if (ctx.hasUI) tema = ctx.ui.theme as unknown as Tema;
	});
	pi.registerMarkdownTransformer((markdown, contexto) => {
		if (contexto.messageType === "assistant-thinking") return markdown;
		return transformar(markdown, contexto.availableWidth, contexto.isStreaming);
	});
}
