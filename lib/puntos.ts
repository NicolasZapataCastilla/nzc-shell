import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmdirSync, readdirSync, readFileSync, renameSync, writeFileSync, type Dirent } from "node:fs";
import { borrar } from "./borrar.ts";
import { homedir } from "node:os";
import { basename, dirname, join, parse, resolve } from "node:path";
import { promisify } from "node:util";
import { cerrarNota, notasEnProceso } from "../memoriam/pi/estado/nota.ts";
import { guardarNotas } from "../memoriam/pi/estado/guardar.ts";
import { esCarpetaProtegida } from "./espacios-lista.ts";
import { archivoDeConfianza, carpetasDeConfianza, lugaresDeLaSesion, sumarConfigDeGit } from "../config/lanzador/aislado.mjs";

const ejecutar = promisify(execFile);
const PREFIJO_AUTO = "refs/puntos/auto/";
const PREFIJO_DESHECHOS = "refs/puntos/deshechos/";
export const MAX_AUTOMATICOS = 100;
const MAX_DESHECHOS = 20;
const SIN_CLAVES = [":(exclude,glob)**/.env", ":(exclude,glob)**/.env.*"];
const AUTOR = { GIT_AUTHOR_NAME: "Entorno", GIT_AUTHOR_EMAIL: "entorno@local", GIT_COMMITTER_NAME: "Entorno", GIT_COMMITTER_EMAIL: "entorno@local" };

async function git(cwd: string, args: string[], env: Record<string, string> = {}): Promise<string> {
	const { stdout } = await ejecutar("git", args, { cwd, env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
	return stdout.trim();
}

async function gitOpcional(cwd: string, args: string[]): Promise<string | undefined> {
	try {
		return await git(cwd, args);
	} catch {
		return undefined;
	}
}

export async function raizRepo(cwd: string): Promise<string | undefined> {
	return gitOpcional(cwd, ["rev-parse", "--show-toplevel"]);
}

export async function repoAjeno(cwd: string): Promise<string | undefined> {
	try {
		await git(cwd, ["rev-parse", "--show-toplevel"], { LC_ALL: "C", LANGUAGE: "C" });
		return undefined;
	} catch (e) {
		return /dubious ownership in repository at '([^']+)'/.exec(String((e as { stderr?: unknown }).stderr ?? ""))?.[1];
	}
}

export async function confiarEnRepo(ruta: string, aislada = Boolean(lugaresDeLaSesion())): Promise<void> {
	if (aislada) {
		const lista = carpetasDeConfianza();
		if (!lista.includes(ruta)) {
			const archivo = archivoDeConfianza();
			mkdirSync(dirname(archivo), { recursive: true });
			writeFileSync(archivo, `${JSON.stringify([...lista, ruta], null, 2)}\n`);
		}
		const yaEnLaSesion = Object.entries(process.env).some(([k, v]) => /^GIT_CONFIG_VALUE_\d+$/.test(k) && v === ruta && process.env[k.replace("VALUE", "KEY")] === "safe.directory");
		if (!yaEnLaSesion) Object.assign(process.env, sumarConfigDeGit(process.env, [["safe.directory", ruta]]));
		return;
	}
	const ya = (await gitOpcional(homedir(), ["config", "--global", "--get-all", "safe.directory"]))?.split(/\r?\n/) ?? [];
	if (ya.includes(ruta)) return;
	await git(homedir(), ["config", "--global", "--add", "safe.directory", ruta]);
}

export function comoSeQuitaLaConfianza(ruta: string, aislada = Boolean(lugaresDeLaSesion())): string {
	return aislada ? `Se quita borrando su línea en ${archivoDeConfianza()}.` : `Se quita con: git config --global --unset safe.directory "${ruta}"`;
}

const GITIGNORE_BASE = [
	"# Claves y datos privados", ".env", ".env.*", "",
	"# Dependencias y archivos generados", "node_modules/", ".venv/", "venv/", "__pycache__/", "dist/", "build/", ".next/", ".nuxt/", "coverage/", ".cache/", "",
].join("\n");

export type Preparacion =
	| { estado: "ya"; raiz: string }
	| { estado: "iniciado"; raiz: string }
	| { estado: "no-apto"; motivo: string };

function submodulosDe(cwd: string): Set<string> {
	let texto = "";
	try {
		texto = readFileSync(join(cwd, ".gitmodules"), "utf8");
	} catch {
		return new Set();
	}
	return new Set([...texto.matchAll(/^\s*path\s*=\s*(.+?)\s*$/gm)].map((m) => m[1]!.replaceAll("\\", "/").replace(/\/+$/, "")));
}

function reposAdentro(cwd: string): string[] {
	const hallados: string[] = [];
	const submodulos = submodulosDe(cwd);
	const mirar = (dir: string, rel: string, nivel: number) => {
		let hijos: Dirent[];
		try {
			hijos = readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		for (const h of hijos) {
			if (!h.isDirectory() || h.name === "node_modules" || h.name.startsWith(".")) continue;
			const ruta = join(dir, h.name);
			const relativa = rel ? `${rel}/${h.name}` : h.name;
			if (submodulos.has(relativa)) continue;
			if (existsSync(join(ruta, ".git"))) hallados.push(h.name);
			else if (nivel < 2) mirar(ruta, relativa, nivel + 1);
		}
	};
	mirar(cwd, "", 1);
	return hallados;
}

export const CARPETA_DE_PROYECTOS = "es tu carpeta de proyectos, y cada proyecto lleva su propio Git";

export function motivoNoApto(cwd: string): string | undefined {
	const ruta = resolve(cwd);
	if (ruta === resolve(homedir())) return "es tu carpeta personal";
	if (ruta === parse(ruta).root) return "es la raíz de un disco";
	if (esCarpetaProtegida(ruta)) return CARPETA_DE_PROYECTOS;
	const otros = reposAdentro(ruta);
	if (otros.length) return `ya contiene otros proyectos con Git (${otros.slice(0, 3).join(", ")}${otros.length > 3 ? "…" : ""})`;
	return undefined;
}

export function proyectosAdentro(carpeta: string): string[] {
	try {
		return readdirSync(carpeta, { withFileTypes: true })
			.filter((h) => h.isDirectory() && !h.name.startsWith(".") && h.name !== "node_modules" && existsSync(join(carpeta, h.name, ".git")))
			.map((h) => join(resolve(carpeta), h.name))
			.sort((a, b) => a.localeCompare(b, "es"));
	} catch {
		return [];
	}
}

export async function prepararProyecto(cwd: string): Promise<Preparacion> {
	const p = await iniciarGit(cwd);
	if (p.estado === "iniciado") await guardarInicio(p.raiz);
	return p;
}

export async function iniciarGit(cwd: string): Promise<Preparacion & { gitignoreNuevo?: boolean }> {
	const raiz = await raizRepo(cwd);
	if (raiz) return { estado: "ya", raiz };
	const ruta = resolve(cwd);
	const motivo = motivoNoApto(ruta);
	if (motivo) return { estado: "no-apto", motivo };
	await git(ruta, ["init", "-q", "-b", "main"]);
	const ignorar = join(ruta, ".gitignore");
	const gitignoreNuevo = !existsSync(ignorar);
	if (gitignoreNuevo) writeFileSync(ignorar, GITIGNORE_BASE, "utf8");
	return { estado: "iniciado", raiz: (await raizRepo(ruta)) ?? ruta, gitignoreNuevo };
}

export async function guardarInicio(raiz: string): Promise<void> {
	await git(raiz, ["add", "-A", "--", ".", ...SIN_CLAVES]);
	const autor = (await identidad()).nombre ? {} : AUTOR;
	await git(raiz, ["commit", "-q", "--allow-empty", "-m", "Inicio del proyecto"], autor);
}

export async function iniciarGitAnidado(cwd: string): Promise<{ estado: "ya" | "iniciado"; raiz: string }> {
	const ruta = resolve(cwd);
	if (existsSync(join(ruta, ".git"))) return { estado: "ya", raiz: ruta };
	await git(ruta, ["init", "-q", "-b", "main"]);
	const ignorar = join(ruta, ".gitignore");
	if (!existsSync(ignorar)) writeFileSync(ignorar, GITIGNORE_BASE, "utf8");
	return { estado: "iniciado", raiz: ruta };
}

export function sumarAlGitignore(carpeta: string, lineas: string[], comentario: string): boolean {
	const archivo = join(carpeta, ".gitignore");
	const actual = existsSync(archivo) ? readFileSync(archivo, "utf8") : "";
	const tiene = new Set(actual.split(/\r?\n/).map((l) => l.trim()));
	const faltan = lineas.filter((l) => !tiene.has(l));
	if (!faltan.length) return false;
	const separador = actual && !actual.endsWith("\n") ? "\n" : "";
	writeFileSync(archivo, `${actual}${separador}${actual ? "\n" : ""}# ${comentario}\n${faltan.join("\n")}\n`, "utf8");
	return true;
}

export function deshacerInicio(raiz: string, gitignoreNuevo: boolean): void {
	borrar(join(raiz, ".git"), { carpeta: true });
	if (gitignoreNuevo) borrar(join(raiz, ".gitignore"));
}

export async function identidad(): Promise<{ nombre?: string; correo?: string }> {
	const leer = (k: string) => gitOpcional(homedir(), ["config", "--global", "--get", k]);
	return { nombre: (await leer("user.name")) || undefined, correo: (await leer("user.email")) || undefined };
}

export async function ponerIdentidad(nombre: string, correo: string): Promise<void> {
	await git(homedir(), ["config", "--global", "user.name", nombre]);
	await git(homedir(), ["config", "--global", "user.email", correo]);
}

export async function gitInstalado(): Promise<boolean> {
	return (await gitOpcional(homedir(), ["--version"])) !== undefined;
}

export async function faltaFirma(): Promise<boolean> {
	if (process.env.GIT_AUTHOR_NAME?.trim() || !(await gitInstalado())) return false;
	return !(await identidad()).nombre;
}

export type Punto = { ref: string; commit: string; fecha: Date; pedido: string; conversacion?: string; entrada?: string; carpeta?: string };

export function pedidosParaNombrar(puntos: Punto[], desde: number, cuantos = 3): string[] {
	const ANTES = "Antes de volver: ";
	const deshechos = new Set(puntos.filter((p) => p.pedido.startsWith(ANTES)).map((p) => p.pedido.slice(ANTES.length).trim()));
	return puntos
		.filter((p) => !p.pedido.startsWith("Antes de volver") && p.fecha.getTime() > desde && !deshechos.has(p.pedido.trim()))
		.slice(0, cuantos)
		.map((p) => p.pedido);
}

export type Etiqueta = { pedido: string; conversacion?: string; entrada?: string | null; carpeta?: string };

export const mismaCarpetaGit = (a: string, b: string) => {
	const n = (x: string) => resolve(x).replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
	return n(a) === n(b);
};

function mensaje(e: Etiqueta): string {
	const lineas = [`Automático: ${e.pedido.replace(/\s+/g, " ").slice(0, 120)}`, ""];
	if (e.conversacion) lineas.push(`conversacion: ${e.conversacion}`);
	if (e.entrada) lineas.push(`entrada: ${e.entrada}`);
	if (e.carpeta) lineas.push(`carpeta: ${e.carpeta}`);
	return lineas.join("\n");
}

async function gitConEntrada(cwd: string, args: string[], entrada: string): Promise<string> {
	const pedido = ejecutar("git", args, { cwd, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
	pedido.child.stdin?.end(entrada);
	return (await pedido).stdout.trim();
}

async function carpetaYCabeza(raiz: string): Promise<{ gitDir: string; cabeza?: string }> {
	let salida: string;
	try {
		salida = await git(raiz, ["rev-parse", "--absolute-git-dir", "--verify", "-q", "HEAD"]);
	} catch (error) {
		salida = String((error as { stdout?: string }).stdout ?? "").trim();
		if (!salida) throw error;
	}
	const [gitDir, cabeza] = salida.split(/\r?\n/);
	return { gitDir: gitDir!, cabeza: cabeza || undefined };
}

export async function foto(raiz: string, e: Etiqueta): Promise<string> {
	const { gitDir, cabeza } = await carpetaYCabeza(raiz);
	const indice = join(gitDir, "puntos-index");
	const env = { GIT_INDEX_FILE: indice };
	try {
		const real = join(gitDir, "index");
		if (existsSync(real)) copyFileSync(real, indice);
		else await git(raiz, cabeza ? ["read-tree", "HEAD"] : ["read-tree", "--empty"], env);
		await git(raiz, ["add", "-A", "--", ".", ...SIN_CLAVES], env);
		const arbol = await git(raiz, ["write-tree"], env);
		const padre = cabeza ? ["-p", cabeza] : [];
		return await git(raiz, ["commit-tree", arbol, ...padre, "-m", mensaje(e)], { ...env, ...AUTOR });
	} finally {
		borrar(indice);
	}
}

export async function puntoAutomatico(raiz: string, e: Etiqueta): Promise<Punto> {
	const existentes = gitOpcional(raiz, ["for-each-ref", "--sort=-refname", "--format=%(refname)", PREFIJO_AUTO]);
	const commit = await foto(raiz, { ...e, carpeta: resolve(raiz) });
	const ahora = new Date();
	const sello = ahora.toISOString().replace(/[-:.TZ]/g, "");
	const ref = `${PREFIJO_AUTO}${sello}`;
	const sobran = ((await existentes) ?? "").split("\n").filter((r) => r && r !== ref).slice(MAX_AUTOMATICOS - 1);
	if (!sobran.length) await git(raiz, ["update-ref", ref, commit]);
	else {
		try {
			await gitConEntrada(raiz, ["update-ref", "--stdin"], `${[`update ${ref} ${commit}`, ...sobran.map((r) => `delete ${r}`)].join("\n")}\n`);
		} catch {
			await git(raiz, ["update-ref", ref, commit]);
		}
	}
	return { ref, commit, fecha: ahora, pedido: e.pedido, conversacion: e.conversacion, entrada: e.entrada ?? undefined };
}

export async function automaticos(raiz: string, todas = false, prefijo = PREFIJO_AUTO): Promise<Punto[]> {
	const salida = await gitOpcional(raiz, ["for-each-ref", "--sort=-refname", "--format=%(refname)%00%(objectname)%00%(creatordate:iso-strict)%00%(contents)%00%00", prefijo]);
	if (!salida) return [];
	return salida.split("\0\0").map((b) => b.replace(/^\n/, "")).filter(Boolean).map((bloque) => {
		const [ref, commit, fecha, cuerpo = ""] = bloque.split("\0");
		const campo = (k: string) => cuerpo.match(new RegExp(`^${k}: (.+)$`, "m"))?.[1]?.trim();
		return { ref: ref!, commit: commit!, fecha: new Date(fecha!), pedido: (cuerpo.split("\n")[0] ?? "").replace(/^Automático: /, ""), conversacion: campo("conversacion"), entrada: campo("entrada"), carpeta: campo("carpeta") };
	}).filter((p) => todas || !p.carpeta || mismaCarpetaGit(p.carpeta, raiz));
}

export function deshechos(raiz: string): Promise<Punto[]> {
	return automaticos(raiz, false, PREFIJO_DESHECHOS);
}

export async function apartarDeshechos(raiz: string, puntos: Punto[]): Promise<void> {
	for (const p of puntos) {
		if (!p.ref.startsWith(PREFIJO_AUTO) || p.pedido.startsWith("Antes de volver")) continue;
		await git(raiz, ["update-ref", `${PREFIJO_DESHECHOS}${p.ref.slice(PREFIJO_AUTO.length)}`, p.commit]);
		await git(raiz, ["update-ref", "-d", p.ref]);
	}
	for (const p of (await automaticos(raiz, true, PREFIJO_DESHECHOS)).slice(MAX_DESHECHOS)) await git(raiz, ["update-ref", "-d", p.ref]);
}

export const hayPreparado = async (raiz: string): Promise<boolean> => (await git(raiz, ["diff", "--cached", "--name-only"])).trim() !== "";

export async function pendientes(raiz: string): Promise<{ estado: string; ruta: string }[]> {
	const cabeza = await gitOpcional(raiz, ["rev-parse", "--verify", "-q", "HEAD"]);
	const ahora = await foto(raiz, { pedido: "vista previa" });
	if (!cabeza) {
		const lista = await git(raiz, ["ls-tree", "-r", "--name-only", ahora]);
		return lista.split("\n").filter(Boolean).map((ruta) => ({ estado: "A", ruta }));
	}
	return diferencias(raiz, cabeza, ahora);
}

export async function lineasPendientes(raiz: string): Promise<Map<string, { mas: number; menos: number }>> {
	const mapa = new Map<string, { mas: number; menos: number }>();
	const cabeza = await gitOpcional(raiz, ["rev-parse", "--verify", "-q", "HEAD"]);
	if (!cabeza) return mapa;
	const ahora = await foto(raiz, { pedido: "vista previa" });
	const salida = await git(raiz, ["diff", "--numstat", "--no-renames", cabeza, ahora]);
	for (const l of salida.split("\n").filter(Boolean)) {
		const [mas, menos, ...ruta] = l.split("\t");
		mapa.set(ruta.join("\t"), { mas: Number(mas) || 0, menos: Number(menos) || 0 });
	}
	return mapa;
}

const ARBOL_VACIO = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

export type ArchivoCambiado = { estado: string; ruta: string; mas: number; menos: number };

export async function anterior(raiz: string, commit: string): Promise<string> {
	return (await gitOpcional(raiz, ["rev-parse", "--verify", "-q", `${commit}^`])) ?? ARBOL_VACIO;
}

export async function baseComun(raiz: string, a: string, b: string): Promise<string> {
	return git(raiz, ["merge-base", a, b]);
}

export async function archivosEntre(raiz: string, desde: string, hasta: string): Promise<ArchivoCambiado[]> {
	const nombres = await diferencias(raiz, desde, hasta);
	const salida = await git(raiz, ["diff", "--numstat", "--no-renames", desde, hasta]);
	const lineas = new Map(salida.split("\n").filter(Boolean).map((l) => {
		const [mas, menos, ...ruta] = l.split("\t");
		return [ruta.join("\t"), { mas: Number(mas) || 0, menos: Number(menos) || 0 }] as const;
	}));
	return nombres.map((n) => ({ ...n, ...(lineas.get(n.ruta) ?? { mas: 0, menos: 0 }) }));
}

export async function diferenciaDeArchivo(raiz: string, desde: string, hasta: string, ruta: string): Promise<string | undefined> {
	return gitOpcional(raiz, ["diff", "--no-color", "--no-renames", desde, hasta, "--", ruta]);
}

export async function ahora(raiz: string): Promise<string> {
	return foto(raiz, { pedido: "vista previa" });
}

export type Rama = { nombre: string; actual: boolean; ultimo: string; fecha: Date };

export async function ramas(raiz: string): Promise<Rama[]> {
	const salida = await gitOpcional(raiz, ["for-each-ref", "--sort=-committerdate", "--format=%(HEAD)%00%(refname:short)%00%(contents:subject)%00%(committerdate:iso-strict)", "refs/heads"]);
	const lista = (salida ?? "").split("\n").filter(Boolean).map((l) => {
		const [cabeza, nombre, ultimo, fecha] = l.split("\0");
		return { nombre: nombre!, actual: cabeza === "*", ultimo: ultimo ?? "", fecha: new Date(fecha!) };
	});
	if (!lista.length) {
		const nombre = await gitOpcional(raiz, ["symbolic-ref", "--short", "HEAD"]);
		if (nombre) lista.push({ nombre, actual: true, ultimo: "(sin guardados todavía)", fecha: new Date() });
	}
	return lista.sort((a, b) => Number(b.actual) - Number(a.actual));
}

export function nombreDeRama(texto: string): string {
	return texto
		.normalize("NFD").replace(/[̀-ͯ]/g, "")
		.toLowerCase().trim()
		.replace(/[^a-z0-9/_-]+/g, "-")
		.replace(/^[-/]+|[-/]+$/g, "")
		.replace(/-{2,}/g, "-");
}

export async function cambiarRama(raiz: string, nombre: string): Promise<void> {
	await git(raiz, ["switch", nombre]);
}

export async function crearRama(raiz: string, nombre: string): Promise<void> {
	await git(raiz, ["switch", "-c", nombre]);
}

export type CarpetaAparte = { ruta: string; rama?: string; principal: boolean };

export async function carpetas(raiz: string): Promise<CarpetaAparte[]> {
	const salida = await git(raiz, ["worktree", "list", "--porcelain"]);
	return salida.split(/\n\n+/).filter(Boolean).map((bloque, i) => {
		const ruta = bloque.match(/^worktree (.+)$/m)?.[1] ?? "";
		const rama = bloque.match(/^branch refs\/heads\/(.+)$/m)?.[1];
		return { ruta: resolve(ruta), rama, principal: i === 0 };
	});
}

export async function ramaPrincipal(raiz: string): Promise<string> {
	const remota = await gitOpcional(raiz, ["symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD"]);
	if (remota) return remota.replace(/^origin\//, "");
	const lista = (await ramas(raiz)).map((r) => r.nombre);
	if (lista.includes("main")) return "main";
	if (lista.includes("master")) return "master";
	return (await carpetas(raiz))[0]?.rama ?? "main";
}

export function nombreDeCarpeta(texto: string): string {
	const limpio = texto.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 60).trim();
	return limpio || "rama";
}

export async function abrirEnCarpeta(raiz: string, rama: string, nombre?: string): Promise<string> {
	const ya = (await carpetas(raiz)).find((c) => c.rama === rama);
	if (ya) return ya.ruta;
	const principal = (await carpetas(raiz))[0]!.ruta;
	await excluirWorktrees(principal);
	const madre = join(principal, CARPETA_WORKTREES);
	const base = nombreDeCarpeta(nombre ?? rama.replace(/\//g, "-"));
	let destino = join(madre, base);
	for (let n = 2; existsSync(destino); n++) destino = join(madre, `${base} ${n}`);
	await git(principal, ["worktree", "add", destino, rama]);
	return destino;
}

export const CARPETA_WORKTREES = "worktrees";

async function excluirWorktrees(principal: string): Promise<void> {
	const comun = resolve(principal, await git(principal, ["rev-parse", "--git-common-dir"]));
	const archivo = join(comun, "info", "exclude");
	const linea = `/${CARPETA_WORKTREES}/`;
	const previo = existsSync(archivo) ? readFileSync(archivo, "utf8") : "";
	if (previo.split(/\r?\n/).some((l) => l.trim() === linea)) return;
	mkdirSync(dirname(archivo), { recursive: true });
	const separador = previo && !previo.endsWith("\n") ? "\n" : "";
	writeFileSync(archivo, `${previo}${separador}# Carpetas aparte de las ramas (entorno agéntico)\n${linea}\n`, "utf8");
}

async function quitarSiVacia(madre: string): Promise<void> {
	if (basename(madre) === CARPETA_WORKTREES) return;
	for (let i = 0; i < 15; i++) {
		try {
			if (!existsSync(madre) || readdirSync(madre).length) return;
			rmdirSync(madre);
			if (!existsSync(madre)) return;
		} catch {
		}
		await new Promise((r) => setTimeout(r, 200));
	}
}

export async function descartarRama(raiz: string, rama: string): Promise<void> {
	const todas = await carpetas(raiz);
	const principal = todas[0]!.ruta;
	if (todas[0]!.rama === rama) throw new Error(`"${rama}" es la rama de la carpeta principal.`);
	const c = todas.find((x) => x.rama === rama && !x.principal);
	if (c) {
		if (enUso(c.ruta)) throw new Error(`La carpeta de "${rama}" está en uso (¿su pestaña de nzc-shell sigue abierta?). Ciérrala y vuelve a intentar.`);
		await git(principal, ["worktree", "remove", "--force", c.ruta]).catch(() => undefined);
		borrar(c.ruta, { carpeta: true });
		await quitarSiVacia(dirname(c.ruta));
		await git(principal, ["worktree", "prune"]);
	}
	await git(principal, ["branch", "-D", rama]);
}

export async function borrarRamasUnidas(raiz: string): Promise<string[]> {
	const todas = await carpetas(raiz);
	const principal = await ramaPrincipal(raiz);
	const conCarpeta = new Set(todas.map((c) => c.rama).filter(Boolean));
	const borradas: string[] = [];
	for (const r of await ramas(raiz)) {
		if (r.nombre === principal || r.actual || conCarpeta.has(r.nombre)) continue;
		const unida = await gitOpcional(todas[0]!.ruta, ["merge-base", "--is-ancestor", r.nombre, principal]).then((x) => x !== undefined);
		if (!unida) continue;
		if ((await gitOpcional(todas[0]!.ruta, ["branch", "-d", r.nombre])) !== undefined) borradas.push(r.nombre);
	}
	return borradas;
}

export async function cerrarCarpeta(raiz: string, rama: string): Promise<boolean> {
	const c = (await carpetas(raiz)).find((x) => x.rama === rama && !x.principal);
	if (!c) return false;
	const principal = (await carpetas(raiz))[0]!.ruta;
	if (await sinGuardar(c.ruta)) throw new Error(`La carpeta de "${rama}" tiene cambios sin guardar.`);
	if (enUso(c.ruta)) throw new Error(`La carpeta de "${rama}" está en uso (¿su pestaña de nzc-shell sigue abierta?). Ciérrala y vuelve a intentar.`);
	try {
		await git(principal, ["worktree", "remove", c.ruta]);
		borrar(c.ruta, { carpeta: true });
	} catch {
		throw new Error(`La carpeta de "${rama}" está en uso (¿su pestaña de nzc-shell sigue abierta?). Ciérrala y vuelve a intentar.`);
	}
	await quitarSiVacia(dirname(c.ruta));
	await git(principal, ["worktree", "prune"]);
	return true;
}

async function sinGuardar(ruta: string): Promise<boolean> {
	return (await pendientes(ruta)).length > 0;
}

type Pendiente = { rama: string; ruta: string };

async function archivoPendientes(raiz: string): Promise<string> {
	return join(resolve(raiz, await git(raiz, ["rev-parse", "--git-common-dir"])), "puntos-limpieza.json");
}

async function leerPendientes(raiz: string): Promise<Pendiente[]> {
	try {
		return JSON.parse(readFileSync(await archivoPendientes(raiz), "utf8")) as Pendiente[];
	} catch {
		return [];
	}
}

async function escribirPendientes(raiz: string, lista: Pendiente[]): Promise<void> {
	const archivo = await archivoPendientes(raiz);
	if (lista.length) writeFileSync(archivo, JSON.stringify(lista, null, 2), "utf8");
	else borrar(archivo);
}

function enUso(ruta: string): boolean {
	const prueba = `${ruta}.verificando`;
	try {
		renameSync(ruta, prueba);
		renameSync(prueba, ruta);
		return false;
	} catch {
		return existsSync(ruta);
	}
}

export async function limpiarPendientes(raiz: string): Promise<{ hechas: string[]; quedan: string[] }> {
	const lista = await leerPendientes(raiz);
	if (!lista.length) return { hechas: [], quedan: [] };
	const principal = (await carpetas(raiz))[0]!.ruta;
	const quedan: Pendiente[] = [];
	const hechas: string[] = [];
	for (const p of lista) {
		if (existsSync(p.ruta) && enUso(p.ruta)) {
			quedan.push(p);
			continue;
		}
		const registrada = (await carpetas(raiz)).some((c) => !c.principal && c.ruta === resolve(p.ruta));
		try {
			if (registrada) await git(principal, ["worktree", "remove", p.ruta]);
			if (existsSync(p.ruta)) borrar(p.ruta, { carpeta: true });
		} catch {
		}
		if (existsSync(p.ruta)) {
			quedan.push(p);
			continue;
		}
		await gitOpcional(principal, ["worktree", "prune"]);
		await gitOpcional(principal, ["branch", "-d", p.rama]);
		await quitarSiVacia(dirname(p.ruta));
		hechas.push(p.rama);
	}
	await escribirPendientes(raiz, quedan);
	return { hechas, quedan: quedan.map((p) => p.rama) };
}

export type Union = { ok: true; principal: string; pendiente?: boolean } | { ok: false; motivo: "sin-guardar-rama" | "sin-guardar-principal" | "conflicto" | "git" | "es-principal"; archivos?: string[]; detalle?: string };

export async function unirConPrincipal(raiz: string, rama: string, cerrar = true): Promise<Union> {
	const principalRama = await ramaPrincipal(raiz);
	if (rama === principalRama) return { ok: false, motivo: "es-principal" };
	const lista = await carpetas(raiz);
	const principal = lista[0]!;
	const aparte = lista.find((c) => c.rama === rama && !c.principal);
	if (aparte) guardarNotas(aparte.ruta, `Nota de estado al día antes de unir: ${rama}`);
	guardarNotas(principal.ruta, "Notas de estado al día antes de unir");
	const enRama = aparte ? (await pendientes(aparte.ruta)).map((p) => p.ruta) : [];
	if (enRama.length) return { ok: false, motivo: "sin-guardar-rama", archivos: enRama };
	const enPrincipal = (await pendientes(principal.ruta)).map((p) => p.ruta);
	if (enPrincipal.length) return { ok: false, motivo: "sin-guardar-principal", archivos: enPrincipal };
	if (principal.rama !== principalRama) await git(principal.ruta, ["switch", principalRama]);
	try {
		const autor = (await identidad()).nombre ? {} : AUTOR;
		await git(principal.ruta, ["merge", "--no-ff", "-m", `Unir la rama ${rama}`, rama], autor);
	} catch (e) {
		const archivos = (await gitOpcional(principal.ruta, ["diff", "--name-only", "--diff-filter=U"]))?.split("\n").filter(Boolean) ?? [];
		await gitOpcional(principal.ruta, ["merge", "--abort"]);
		if (archivos.length) return { ok: false, motivo: "conflicto", archivos };
		const salida = `${(e as { stderr?: string }).stderr ?? ""}\n${(e as Error).message ?? ""}`;
		const lineas = salida.split("\n").map((l) => l.trim()).filter(Boolean);
		return { ok: false, motivo: "git", detalle: lineas.find((l) => /^(fatal|error):/i.test(l)) ?? lineas[0] ?? "" };
	}
	if (!cerrar) return { ok: true, principal: principalRama };
	try {
		const notas = notasEnProceso(principal.ruta).filter((n) => n.cabecera.rama === rama);
		let cerradas = 0;
		for (const n of notas) if (cerrarNota(n.ruta, principalRama)) cerradas++;
		if (cerradas) await guardar(principal.ruta, `Nota de estado culminada: ${rama}`);
	} catch {
	}
	if (aparte) {
		const lista = (await leerPendientes(raiz)).filter((p) => p.rama !== rama);
		await escribirPendientes(raiz, [...lista, { rama, ruta: aparte.ruta }]);
		const r = await limpiarPendientes(raiz);
		return { ok: true, principal: principalRama, pendiente: r.quedan.includes(rama) };
	}
	await git(principal.ruta, ["branch", "-d", rama]);
	return { ok: true, principal: principalRama };
}

export async function principalSiEsAparte(cwd: string): Promise<string | undefined> {
	const raiz = await raizRepo(cwd);
	if (!raiz) return undefined;
	const lista = await carpetas(raiz);
	const aqui = lista.find((c) => c.ruta === resolve(raiz));
	return aqui && !aqui.principal ? lista[0]!.ruta : undefined;
}

export class GuardadoFrenado extends Error {
	readonly motivo: string;
	constructor(motivo: string) {
		super(motivo);
		this.motivo = motivo;
	}
}

export function textoDelControl(salida: string): string {
	return salida
		.replace(/\u001b\[[0-9;]*m/g, "")
		.split(/\r?\n/)
		.filter((l) => !/^Command failed: /.test(l) && !/^warning: in the working copy of /.test(l))
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

export async function guardar(raiz: string, nombre: string, alAvisar?: (aviso: string) => void): Promise<string | undefined> {
	if (!(await pendientes(raiz)).length) return undefined;
	await git(raiz, ["add", "-A", "--", ".", ...SIN_CLAVES]);
	const autor = (await identidad()).nombre ? {} : AUTOR;
	try {
		const { stderr } = await ejecutar("git", ["commit", "-q", "-m", nombre], { cwd: raiz, env: { ...process.env, ...autor }, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
		const avisos = textoDelControl(stderr).split("\n").filter((l) => l.startsWith("⚠"));
		if (avisos.length) alAvisar?.(avisos.join("\n"));
	} catch (e) {
		const salida = typeof (e as { stderr?: unknown }).stderr === "string" ? (e as { stderr: string }).stderr : "";
		const motivo = textoDelControl(salida);
		if (motivo) throw new GuardadoFrenado(motivo);
		throw e;
	}
	return git(raiz, ["rev-parse", "HEAD"]);
}

export async function guardados(raiz: string, cuantos = 30): Promise<Punto[]> {
	const salida = await gitOpcional(raiz, ["log", `-${cuantos}`, "--format=%H%x00%cI%x00%s"]);
	if (!salida) return [];
	return salida.split("\n").filter(Boolean).map((l) => {
		const [commit, fecha, asunto] = l.split("\0");
		return { ref: "", commit: commit!, fecha: new Date(fecha!), pedido: asunto ?? "" };
	});
}

export async function diferencias(raiz: string, desde: string, hasta: string): Promise<{ estado: string; ruta: string }[]> {
	const salida = await git(raiz, ["diff", "--name-status", "--no-renames", desde, hasta]);
	return salida.split("\n").filter(Boolean).map((l) => {
		const [estado, ...ruta] = l.split("\t");
		return { estado: estado!, ruta: ruta.join("\t") };
	});
}

export async function restaurar(raiz: string, destino: string, e: Etiqueta): Promise<{ respaldo: Punto; cambios: { estado: string; ruta: string }[] }> {
	const respaldo = await puntoAutomatico(raiz, { ...e, pedido: `Antes de volver: ${e.pedido}` });
	const cambios = await diferencias(raiz, destino, respaldo.commit);
	for (const c of cambios) if (c.estado === "A") borrar(join(raiz, c.ruta));
	for (const c of cambios) {
		if (c.estado === "A") continue;
		const destinoArchivo = join(raiz, c.ruta);
		mkdirSync(dirname(destinoArchivo), { recursive: true });
		writeFileSync(destinoArchivo, conEstiloDeLinea(await contenido(raiz, destino, c.ruta), destinoArchivo));
	}
	return { respaldo, cambios };
}

function conEstiloDeLinea(datos: Buffer, ruta: string): Buffer {
	if (!existsSync(ruta) || datos.includes(0)) return datos;
	let actual: Buffer;
	try {
		actual = readFileSync(ruta);
	} catch {
		return datos;
	}
	if (actual.includes(0) || !actual.includes("\r\n")) return datos;
	return Buffer.from(datos.toString("utf8").replace(/\r?\n/g, "\r\n"), "utf8");
}

async function contenido(raiz: string, commit: string, ruta: string): Promise<Buffer> {
	const { stdout } = await ejecutar("git", ["cat-file", "blob", `${commit}:${ruta}`], { cwd: raiz, encoding: "buffer", maxBuffer: 512 * 1024 * 1024, windowsHide: true });
	return stdout as Buffer;
}

export async function textoDeCambios(raiz: string, tope = 4000): Promise<string> {
	const cabeza = await gitOpcional(raiz, ["rev-parse", "--verify", "-q", "HEAD"]);
	const ahoraFoto = await foto(raiz, { pedido: "vista previa" });
	const base = cabeza ?? "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
	const lista = await git(raiz, ["-c", "core.quotepath=false", "diff", "--stat=100", base, ahoraFoto]);
	const detalle = await git(raiz, ["-c", "core.quotepath=false", "diff", "--no-color", "-U1", base, ahoraFoto]);
	return `${lista.trim()}\n\n${detalle.slice(0, tope)}${detalle.length > tope ? "\n…" : ""}`;
}
