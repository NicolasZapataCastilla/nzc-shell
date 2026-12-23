import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrar } from "./borrar.ts";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { chromeDelEquipo } from "./chrome.ts";
import { COMO_MIRAR_CORTO } from "./mirar.ts";

export const VERSION_PLAYWRIGHT = "1.65.1";
export const CARPETA_RECETAS = "pruebas";
export const CARPETA_REPORTE = "reporte";
const CONFIGS = ["playwright.config.mjs", "playwright.config.ts", "playwright.config.js"];

export function raizProyecto(cwd: string): string {
	try {
		return execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim().replace(/\//g, "\\") || cwd;
	} catch {
		return cwd;
	}
}

export function configuracionDe(proyecto: string): string | undefined {
	return CONFIGS.map((n) => join(proyecto, n)).find((r) => existsSync(r));
}

export function textoConfiguracion(url: string, servidor?: string): string {
	const webServer = servidor?.trim()
		? `\n  webServer: { command: ${JSON.stringify(servidor.trim())}, url: ${JSON.stringify(url)}, reuseExistingServer: true, timeout: 120_000 },`
		: "";
	return `import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./${CARPETA_RECETAS}",
  reporter: [["list"], ["html", { open: "never", outputFolder: "${CARPETA_REPORTE}" }]],
  use: { baseURL: ${JSON.stringify(url)}, screenshot: "only-on-failure", trace: "retain-on-failure" },
  projects: [{ name: "Chrome", use: { ...devices["Desktop Chrome"], ...(process.env.NZC_CHROME ? { launchOptions: { executablePath: process.env.NZC_CHROME } } : { channel: "chrome" }) } }],${webServer}
});
`;
}

export const LINEAS_GITIGNORE = ["node_modules/", `${CARPETA_REPORTE}/`, "test-results/"];

export type Falla = { titulo: string; archivo: string; linea: number; error: string; captura?: string };
export type EstadoReceta = "paso" | "fallo" | "omitida" | "inestable";
export type Receta = { titulo: string; archivo: string; linea: number; estado: EstadoReceta };
export type Resumen = { total: number; pasaron: number; fallaron: number; omitidas: number; inestables: number; segundos: number; fallas: Falla[]; recetas: Receta[] };

type Spec = { title: string; file: string; line: number; tests: { status: string; results: { status: string; error?: { message?: string }; errors?: { message?: string }[]; attachments?: { name: string; path?: string; contentType?: string }[] }[] }[] };
type Suite = { title?: string; specs?: Spec[]; suites?: Suite[] };
type Reporte = { stats?: { expected?: number; unexpected?: number; skipped?: number; flaky?: number; duration?: number }; suites?: Suite[]; errors?: { message?: string }[] };

const limpiar = (t: string) => t.replace(/\x1b\[[0-9;]*m/g, "").trim();

export function resumir(reporte: Reporte, proyecto: string): Resumen {
	const s = reporte.stats ?? {};
	const fallas: Falla[] = [];
	const recetas: Receta[] = [];
	const ESTADO: Record<string, EstadoReceta> = { expected: "paso", unexpected: "fallo", skipped: "omitida", flaky: "inestable" };
	const recorrer = (suites: Suite[], camino: string[]) => {
		for (const suite of suites) {
			const titulos = suite.title && !/\.(spec|test)\.[mc]?[jt]s$/.test(suite.title) ? [...camino, suite.title] : camino;
			for (const spec of suite.specs ?? []) {
				for (const t of spec.tests) {
					recetas.push({ titulo: [...titulos, spec.title].join(" › "), archivo: spec.file, linea: spec.line, estado: ESTADO[t.status] ?? "omitida" });
					if (t.status !== "unexpected") continue;
					const ultimo = t.results.at(-1);
					const mensaje = limpiar(ultimo?.error?.message ?? ultimo?.errors?.[0]?.message ?? "falló");
					const captura = ultimo?.attachments?.find((a) => a.contentType?.startsWith("image/") && a.path)?.path;
					fallas.push({
						titulo: [...titulos, spec.title].join(" › "),
						archivo: spec.file,
						linea: spec.line,
						error: mensaje.split(/\n\s*Call log:/)[0]!.split("\n").filter((l) => l.trim()).slice(0, 4).join("\n"),
						captura: captura ? relative(proyecto, captura) : undefined,
					});
				}
			}
			recorrer(suite.suites ?? [], titulos);
		}
	};
	recorrer(reporte.suites ?? [], []);
	const pasaron = s.expected ?? 0;
	const fallaron = s.unexpected ?? fallas.length;
	const omitidas = s.skipped ?? 0;
	const inestables = s.flaky ?? 0;
	return { total: pasaron + fallaron + omitidas + inestables, pasaron, fallaron, omitidas, inestables, segundos: Math.round((s.duration ?? 0) / 100) / 10, fallas, recetas };
}

export function resumenEnTexto(r: Resumen): string {
	const cabeza = `${r.pasaron} of ${r.total} recipes passed in ${r.segundos} s` + (r.fallaron ? `, ${r.fallaron} failed` : "") + (r.inestables ? `, ${r.inestables} flaky` : "") + (r.omitidas ? `, ${r.omitidas} skipped` : "") + ".";
	if (!r.fallas.length) return cabeza;
	return [cabeza, ...r.fallas.map((f, i) => `${i + 1}. ${f.titulo} (${CARPETA_RECETAS}/${f.archivo}:${f.linea})\n${f.error}${f.captura ? `\nScreenshot: ${f.captura}` : ""}`)].join("\n\n");
}

export function reglaPruebas(preparado: boolean): string {
	if (!preparado) {
		return [
			"<pruebas>",
			"The person may not know automated tests exist. While building or changing a web page, system or CRM, if they keep checking things by hand, a fixed bug returns, or it is about to be delivered, suggest once, in plain Spanish: \"Puedo dejar recetas que revisan solas la página, sin gastar IA. ¿Las preparo?\"",
			"Only if they agree, use the pruebas tool (accion preparar). Never install Playwright another way.",
			COMO_MIRAR_CORTO,
			"</pruebas>",
		].join("\n");
	}
	return [
		"<pruebas>",
		`This project has Playwright tests ("recetas"): they run without AI and cost no tokens. Recipes live in ./${CARPETA_RECETAS}/*.spec.mjs.`,
		"* Write each recipe once, one behavior per test, with a test title in Spanish that says what the business expects (\"guardar el formulario agrega el registro a la lista\"). Prefer getByRole and visible text over CSS selectors.",
		"* Before saying a change to the page or system is done, run them with the pruebas tool (accion correr) and report the result in one line. If one fails, fix the code, not the recipe; change a recipe only when the expected behavior really changed, and say so.",
		"* When the person asks for a new behavior, add or update its recipe in the same change.",
		"* Do not use the navegador MCP tools to check what a recipe already covers; use them only to explore or to look at something new.",
		`* ${COMO_MIRAR_CORTO}`,
		"</pruebas>",
	].join("\n");
}

export function conRegla(texto: string, regla: string): string {
	const sin = texto.replace(/\n*<pruebas>[\s\S]*?<\/pruebas>/g, "").trim();
	return sin ? `${sin}\n\n${regla}` : regla;
}

export type Resultado = { proyecto: string; hora: number; resumen?: Resumen; error?: string; filtro?: string };

type EstadoGlobal = { corriendo: Set<string>; avisos: (() => void)[] };
const ESPACIO = Symbol.for("organizacion-agentica.pruebas");
const global = globalThis as typeof globalThis & { [ESPACIO]?: EstadoGlobal };
const estado = (): EstadoGlobal => (global[ESPACIO] ??= { corriendo: new Set(), avisos: [] });
const clave = (proyecto: string) => proyecto.toLowerCase();
const avisar = () => { for (const f of estado().avisos) try { f(); } catch {  } };

export const corriendo = (proyecto: string) => estado().corriendo.has(clave(proyecto));
export function alCambiarPruebas(f: () => void): () => void {
	estado().avisos.push(f);
	return () => { estado().avisos = estado().avisos.filter((x) => x !== f); };
}

const archivoUltimo = (proyecto: string) => join(proyecto, CARPETA_REPORTE, "ultimo-resultado.json");
export function ultimoResultado(proyecto: string): Resultado | undefined {
	try {
		return JSON.parse(readFileSync(archivoUltimo(proyecto), "utf8")) as Resultado;
	} catch {
		return undefined;
	}
}

export function correrComando(comando: string, cwd: string, env: Record<string, string>, limiteMs: number, senal?: AbortSignal): Promise<{ codigo: number | null; salida: string }> {
	return new Promise((resolver) => {
		const p = spawn(comando, { cwd, shell: true, windowsHide: true, env: { ...process.env, ...env } });
		let salida = "";
		const juntar = (d: Buffer) => { salida += d; if (salida.length > 400_000) salida = salida.slice(-200_000); };
		p.stdout?.on("data", juntar);
		p.stderr?.on("data", juntar);
		const cortar = () => {
			if (process.platform === "win32" && p.pid) spawn("taskkill", ["/PID", String(p.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
			else p.kill();
		};
		const reloj = setTimeout(cortar, limiteMs);
		senal?.addEventListener("abort", cortar, { once: true });
		p.on("exit", (codigo) => { clearTimeout(reloj); resolver({ codigo, salida }); });
		p.on("error", (e) => { clearTimeout(reloj); resolver({ codigo: -1, salida: salida + `\n${e.message}` }); });
	});
}

export function faltaChrome(para: "correr" | "grabar", env: NodeJS.ProcessEnv = process.env, equipo: string | undefined = chromeDelEquipo(env)): string | undefined {
	if (process.platform !== "win32" || equipo) return undefined;
	if (env.NZC_CHROME) return para === "correr" ? undefined : "El grabador necesita Google Chrome instalado en el equipo; con Chrome for Testing solo se corren las recetas.";
	return "Falta Chrome: las recetas corren en Google Chrome o en el Chrome for Testing de nzc-shell. Instala Google Chrome, o vuelve a correr el instalador de nzc-shell (instalar.ps1) y elige el navegador del agente.";
}

export const ultimasLineas = (t: string, n = 20) => t.replace(/\x1b\[[0-9;]*m/g, "").split(/\r?\n/).filter((l) => l.trim()).slice(-n).join("\n");

export async function correrRecetas(proyecto: string, filtro?: string, senal?: AbortSignal): Promise<Resultado> {
	if (corriendo(proyecto)) return { proyecto, hora: Date.now(), error: "Las pruebas de este proyecto ya se están corriendo." };
	const sinChrome = faltaChrome("correr");
	if (sinChrome) return { proyecto, hora: Date.now(), error: sinChrome };
	estado().corriendo.add(clave(proyecto));
	avisar();
	const json = join(tmpdir(), `oa-pruebas-${process.pid}-${Date.now()}.json`);
	const f = filtro?.trim();
	let resultado: Resultado;
	try {
		const r = await correrComando(`npx playwright test${f ? ` ${JSON.stringify(f)}` : ""} --reporter=json,html`, proyecto, {
			PLAYWRIGHT_JSON_OUTPUT_NAME: json,
			PLAYWRIGHT_HTML_OUTPUT_DIR: CARPETA_REPORTE,
			PLAYWRIGHT_HTML_OPEN: "never",
		}, 10 * 60_000, senal);
		try {
			resultado = { proyecto, hora: Date.now(), filtro: f, resumen: resumir(JSON.parse(readFileSync(json, "utf8")), proyecto) };
		} catch {
			resultado = { proyecto, hora: Date.now(), filtro: f, error: `No se pudieron correr (código ${r.codigo}).\n${ultimasLineas(r.salida)}` };
		}
	} finally {
		borrar(json);
		estado().corriendo.delete(clave(proyecto));
	}
	try {
		mkdirSync(join(proyecto, CARPETA_REPORTE), { recursive: true });
		writeFileSync(archivoUltimo(proyecto), JSON.stringify(resultado), "utf8");
	} catch {  }
	avisar();
	return resultado;
}

export function lineaResultado(r: Resultado): { texto: string; bien: boolean } {
	if (r.error || !r.resumen) return { texto: "✗ no se pudieron correr", bien: false };
	const s = r.resumen;
	if (!s.total) return { texto: "sin recetas todavía", bien: true };
	const parte = r.filtro ? " (solo una parte)" : "";
	if (!s.fallaron) return { texto: `✓ ${s.pasaron} de ${s.total} pasaron${parte}`, bien: true };
	return { texto: `✗ ${s.fallaron} de ${s.total} ${s.fallaron === 1 ? "falló" : "fallaron"}${parte}`, bien: false };
}

const MARCA: Record<EstadoReceta, string> = { paso: "✓", fallo: "✗", omitida: "○", inestable: "◐" };

export function resultadoEnMarkdown(r: Resultado): string {
	const partes: string[] = [];
	if (r.filtro) partes.push(`_Solo las recetas con "${r.filtro}"._`);
	if (r.error || !r.resumen) {
		partes.push("## No se pudieron correr", "```\n" + (r.error ?? "sin detalle") + "\n```");
		return partes.join("\n\n");
	}
	const s = r.resumen;
	if (!s.total) return [...partes, `Todavía no hay recetas en \`${CARPETA_RECETAS}/\`. Pídele al agente que las escriba.`].join("\n\n");
	partes.push("## Recetas", ...s.recetas.map((x) => `* ${MARCA[x.estado]} ${x.titulo} · \`${CARPETA_RECETAS}/${x.archivo}:${x.linea}\``));
	if (s.fallas.length) {
		partes.push("## Lo que falló");
		for (const fa of s.fallas) {
			partes.push(`**${fa.titulo}**`, "```\n" + fa.error + "\n```");
			if (fa.captura) partes.push(`Captura: \`${fa.captura}\``);
		}
	}
	partes.push(`Reporte completo (con capturas y grabación paso a paso): \`${CARPETA_REPORTE}/index.html\``);
	return partes.join("\n\n");
}

export function datosConfiguracion(proyecto: string): { url?: string; servidor?: string } {
	const archivo = configuracionDe(proyecto);
	if (!archivo) return {};
	const texto = readFileSync(archivo, "utf8");
	return { url: /baseURL:\s*["'`]([^"'`]+)["'`]/.exec(texto)?.[1], servidor: /command:\s*["'`]([^"'`]+)["'`]/.exec(texto)?.[1] };
}

export async function respondeUrl(url: string, ms = 1500): Promise<boolean> {
	try {
		await fetch(url, { signal: AbortSignal.timeout(ms) });
		return true;
	} catch {
		return false;
	}
}

const dos = (n: number) => String(n).padStart(2, "0");
export const nombreGrabacion = (f = new Date()) => `grabada-${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}-${dos(f.getHours())}${dos(f.getMinutes())}.spec.mjs`;

export const tieneAcciones = (texto: string) => texto.split(/\r?\n/).some((l) => /^\s*await\s+(page|expect)\b/.test(l) && !/page\.goto\(/.test(l));

export const retitular = (texto: string, titulo: string) => texto.replace(/test\((['"`])test\1/, `test(${JSON.stringify(titulo)}`);

export const grabando = (proyecto: string) => !!(estado() as EstadoGlobal & { grabando?: Set<string> }).grabando?.has(clave(proyecto));
const marcarGrabando = (proyecto: string, si: boolean) => {
	const e = estado() as EstadoGlobal & { grabando?: Set<string> };
	e.grabando ??= new Set();
	if (si) e.grabando.add(clave(proyecto));
	else e.grabando.delete(clave(proyecto));
	avisar();
};

export type Grabacion = { archivo?: string; relativo?: string; texto?: string; vacia?: boolean; error?: string };

export async function grabarReceta(proyecto: string, url: string, senal?: AbortSignal): Promise<Grabacion> {
	if (grabando(proyecto)) return { error: "Ya hay una grabación abierta en este proyecto: termina esa primero (cierra su ventana de Chrome)." };
	const sinChrome = faltaChrome("grabar");
	if (sinChrome) return { error: sinChrome };
	mkdirSync(join(proyecto, CARPETA_RECETAS), { recursive: true });
	const relativo = `${CARPETA_RECETAS}/${nombreGrabacion()}`;
	const archivo = join(proyecto, relativo);
	marcarGrabando(proyecto, true);
	try {
		const r = await correrComando(`npx playwright codegen --channel chrome --target playwright-test -o ${JSON.stringify(relativo)} ${JSON.stringify(url)}`, proyecto, {}, 2 * 60 * 60_000, senal);
		if (!existsSync(archivo)) return { error: `No se abrió el grabador (código ${r.codigo}).\n${ultimasLineas(r.salida)}` };
		const texto = readFileSync(archivo, "utf8");
		if (!tieneAcciones(texto)) {
			borrar(archivo);
			return { vacia: true };
		}
		const f = new Date();
		const final = retitular(texto, `receta grabada el ${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()} a las ${dos(f.getHours())}:${dos(f.getMinutes())}`);
		writeFileSync(archivo, final, "utf8");
		return { archivo, relativo, texto: final };
	} finally {
		marcarGrabando(proyecto, false);
	}
}
