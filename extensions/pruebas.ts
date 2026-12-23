import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import {
	CARPETA_RECETAS, CARPETA_REPORTE, configuracionDe, conRegla, correrComando, correrRecetas, datosConfiguracion, faltaChrome, grabarReceta, LINEAS_GITIGNORE,
	raizProyecto, reglaPruebas, respondeUrl, resumenEnTexto, textoConfiguracion, ultimasLineas, VERSION_PLAYWRIGHT, type Grabacion,
} from "../lib/pruebas.ts";
import { buscarProceso, detenerProcesos, type Proceso } from "../lib/procesos.ts";
import { acciones } from "../lib/acciones.ts";
import { iniciar } from "../lib/segundo-plano.ts";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { enEspanol } from "../lib/herramientas.ts";

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["accion"],
	properties: {
		accion: { type: "string", enum: ["preparar", "correr", "grabar"], description: "preparar: set up Playwright in this project (once). correr: run the recipes and get a short summary. grabar: open the recorder so the PERSON shows the steps in Chrome; it waits until they close Chrome and returns the recorded recipe (offer it when the person can show a flow more easily than describe it)." },
		url: { type: "string", description: "For preparar: where the page answers when it runs locally, for example http://localhost:3000." },
		servidor: { type: "string", description: "For preparar (optional): the command that starts the page, for example npm run dev. Playwright starts it by itself when the recipes run (and reuses it if it is already running)." },
		filtro: { type: "string", description: "For correr (optional): run only the recipes whose title or file contains this text." },
	},
} as const;
type Params = { accion: "preparar" | "correr" | "grabar"; url?: string; servidor?: string; filtro?: string };

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function grabarEnProyecto(proyecto: string, senal?: AbortSignal): Promise<Grabacion> {
	const { url, servidor } = datosConfiguracion(proyecto);
	if (!url) return { error: "La configuración de Playwright no dice la dirección de la página (baseURL)." };
	let lanzado: Proceso | undefined;
	if (!(await respondeUrl(url))) {
		if (!servidor) return { error: `La página no responde en ${url} y la configuración no dice cómo levantarla.` };
		const p = iniciar(servidor, proyecto, "página para grabar una receta");
		if (typeof p === "string") return { error: p };
		lanzado = p;
		for (let i = 0; i < 60 && !(await respondeUrl(url)); i++) await esperar(500);
		if (!(await respondeUrl(url))) {
			detenerProcesos([buscarProceso(p.id) ?? p]);
			return { error: `La página no respondió en ${url} después de levantarla con "${servidor}".` };
		}
	}
	try {
		return await grabarReceta(proyecto, url, senal);
	} finally {
		if (lanzado) detenerProcesos([buscarProceso(lanzado.id) ?? lanzado]);
	}
}

export default function pruebas(pi: ExtensionAPI): void {
	pi.registerTool({
		name: "pruebas",
		exposure: "deferred",
		label: "Pruebas",
		description: enEspanol("pruebas, navegador, Playwright",
			`Automated browser tests with Playwright ${VERSION_PLAYWRIGHT} and the installed Chrome. Recipes are written once in ./${CARPETA_RECETAS} and run without AI (no tokens). ` +
			"preparar sets it up in the project of this session (the root of its Git); correr runs the recipes and returns how many passed and, for each failure, what was expected, what was found and its screenshot."),
		promptSnippet: "Set up and run Playwright test recipes for a web project",
		parameters: PARAMETROS,
		executionMode: "sequential",
		renderCall(args, theme) {
			const p = args as Params;
			return new Text(theme.fg("toolTitle", `🧪 pruebas · ${p.accion}`) + (p.filtro ? theme.fg("muted", ` · ${p.filtro}`) : ""), 0, 0);
		},
		renderResult(resultado, opciones, theme) {
			const texto = resultado.content.map((p) => (p.type === "text" ? p.text : "")).join("\n");
			return new Text(opciones.expanded ? texto : theme.fg("muted", texto.split("\n")[0] ?? ""), 0, 0);
		},
		async execute(_id, params, senal, _alActualizar, ctx) {
			const p = params as Params;
			const responder = (t: string, details: Record<string, unknown> = {}) => ({ content: [{ type: "text" as const, text: t }], details });
			const proyecto = raizProyecto(ctx.cwd);

			if (p.accion === "preparar") {
				const ya = configuracionDe(proyecto);
				if (ya) return responder(`Playwright is already set up in ${proyecto} (${basename(ya)}). Write recipes in ./${CARPETA_RECETAS} and run them with accion correr.`);
				if (!p.url?.trim()) return responder("Missing url: where the page answers locally, for example http://localhost:3000.");
				const sinChrome = faltaChrome("correr");
				if (sinChrome) return responder(`Playwright was not set up. Tell the person, in their language: ${sinChrome}`);
				if (!existsSync(join(proyecto, "package.json"))) {
					writeFileSync(join(proyecto, "package.json"), JSON.stringify({ name: basename(proyecto).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "proyecto", private: true }, null, 2) + "\n", "utf8");
				}
				const instalar = await correrComando(`npm install --save-dev --save-exact @playwright/test@${VERSION_PLAYWRIGHT}`, proyecto, {}, 5 * 60_000, senal);
				if (instalar.codigo !== 0) return responder(`npm could not install Playwright (exit code ${instalar.codigo}). Is there internet? Last lines:\n${ultimasLineas(instalar.salida)}`);
				writeFileSync(join(proyecto, "playwright.config.mjs"), textoConfiguracion(p.url.trim(), p.servidor), "utf8");
				mkdirSync(join(proyecto, CARPETA_RECETAS), { recursive: true });
				const ignorar = join(proyecto, ".gitignore");
				const actuales = existsSync(ignorar) ? readFileSync(ignorar, "utf8").split(/\r?\n/).map((l) => l.trim()) : [];
				const faltan = LINEAS_GITIGNORE.filter((l) => !actuales.includes(l));
				if (faltan.length) appendFileSync(ignorar, (actuales.length && actuales.at(-1) !== "" ? "\n" : "") + faltan.join("\n") + "\n", "utf8");
				return responder(
					`Playwright ${VERSION_PLAYWRIGHT} is ready in ${proyecto}: playwright.config.mjs (installed Chrome, base URL ${p.url.trim()}${p.servidor ? `, starts the page with "${p.servidor}"` : ", the page must already be running"}), ./${CARPETA_RECETAS} for the recipes, and ${faltan.length ? faltan.join(", ") + " added to .gitignore" : ".gitignore already fine"}. Now write the recipes as ./${CARPETA_RECETAS}/<tema>.spec.mjs and run them with accion correr.`,
				);
			}

			if (p.accion === "grabar") {
				if (!configuracionDe(proyecto)) return responder(`Playwright is not set up in ${proyecto}. Use accion preparar first.`);
				ctx.ui?.notify?.("Se abre Chrome con el grabador: haz los pasos y cierra Chrome para terminar.", "info");
				const g = await grabarEnProyecto(proyecto, senal);
				if (g.error) return responder(`Could not record: ${g.error}`);
				if (g.vacia) return responder("The person closed the recorder without doing anything; nothing was saved.");
				return responder(`Recorded recipe saved as ./${g.relativo}. Give it a Spanish title that says what the business expects, add the checks (expect) that the steps should prove, then run it with accion correr.

${g.texto}`);
			}

			if (!configuracionDe(proyecto)) return responder(`Playwright is not set up in ${proyecto}. Use accion preparar first.`);
			const r = await correrRecetas(proyecto, p.filtro, senal);
			if (r.error || !r.resumen) return responder(`The recipes could not run. ${r.error ?? ""}`);
			if (!r.resumen.total) return responder(`No recipes found in ./${CARPETA_RECETAS}${p.filtro ? ` matching "${p.filtro}"` : ""}.`);
			return responder(`${resumenEnTexto(r.resumen)}
Full report: ./${CARPETA_REPORTE}/index.html`, { resumen: r.resumen, proyecto });
		},
	});

	let ctxActual: ExtensionContext | undefined;
	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});
	pi.on("session_start", (_e, ctx) => { ctxActual = ctx; });
	acciones().grabarReceta = async (proyecto: string) => {
		const ctx = ctxActual;
		ctx?.ui.notify("Se abre Chrome con el grabador: haz los pasos (clics, textos) y cierra Chrome para terminar.", "info");
		const g = await grabarEnProyecto(proyecto);
		if (g.error) return ctx?.ui.notify(`No se pudo grabar: ${g.error}`, "error");
		if (g.vacia) return ctx?.ui.notify("Cerraste el grabador sin hacer pasos: no se guardó nada.", "info");
		ctx?.ui.notify(`Receta grabada en ${g.relativo}.`, "info");
		acciones().abrirTexto?.({
			id: "pruebas-grabada",
			titulo: "RECETA GRABADA",
			subtitulo: g.relativo ?? "",
			markdown:
				"```js\n" + (g.texto ?? "") + "\n```\n\n" +
				"Para que quede como receta completa, pídele al agente: **\"ordena la receta grabada\"** (le pone un título que diga qué se espera y las verificaciones). Después se corre con ▶ Correr pruebas.",
		});
	};

	pi.on("before_agent_start", (evento, ctx) => {
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		const preparado = !!configuracionDe(raizProyecto(ctx.cwd));
		opciones.appendSystemPrompt = conRegla(opciones.appendSystemPrompt ?? "", reglaPruebas(preparado));
		return undefined;
	});
}
