import { execFile } from "node:child_process";
import { readFileSync, statSync, watch, type FSWatcher } from "node:fs";
import { join, resolve, sep } from "node:path";
import { mismaCarpetaGit } from "./puntos.ts";

export type Letra = "M" | "U" | "A" | "D" | "R";
export type Cambio = { letra: Letra; ruta: string; relativa: string; mas?: number; menos?: number };
export type Rama = { nombre: string; actual: boolean; fecha: number; adelante: number; atras: number; sinUnir: number; principal: boolean; carpeta?: string };
export type Commit = { hash: string; fecha: number; autor: string; mensaje: string };
export type PuntoPanel = { ref: string; fecha: number; pedido: string; deshecho?: boolean };
export type EstadoGit = {
	cambios: Cambio[];
	porRuta: Map<string, Letra>;
	carpetas: Map<string, Letra>;
	rama?: string;
	ramas: Rama[];
	commits: Commit[];
	puntos: PuntoPanel[];
};
export type ArchivoDeCommit = { letra: Letra; relativa: string; mas?: number; menos?: number };

const MAX_COMMITS = 200;
const TAB = "\t";
const SALTO = "\n";

const ESPERA_MS = 500;
const TOPE = 512 * 1024;
const PRIORIDAD: Record<Letra, number> = { D: 5, M: 4, R: 3, A: 2, U: 1 };
const NULO = String.fromCharCode(0);

function letraDe(x: string, y: string): Letra {
	if (x === "?" && y === "?") return "U";
	if (x === "R" || y === "R") return "R";
	if (x === "D" || y === "D") return "D";
	if (x === "A" && y !== "M") return "A";
	return "M";
}

function git(raiz: string, args: string[]): Promise<string | undefined> {
	return new Promise((resolver) => {
		execFile("git", ["--no-optional-locks", ...args], { cwd: raiz, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (error, salida) =>
			resolver(error ? undefined : salida),
		);
	});
}

async function contar(raiz: string, cambios: Cambio[]): Promise<void> {
	const salida = await git(raiz, ["diff", "HEAD", "--numstat", "-z"]);
	if (salida !== undefined) {
		const partes = salida.split(NULO);
		const porRelativa = new Map(cambios.map((c) => [c.relativa, c] as const));
		for (let i = 0; i < partes.length; i++) {
			const [mas, menos, ...resto] = partes[i]!.split("\t");
			if (menos === undefined) continue;
			let rel = resto.join("\t");
			if (rel === "") {
				i += 2;
				rel = partes[i] ?? "";
			}
			const c = porRelativa.get(rel);
			if (c && mas !== "-") {
				c.mas = Number(mas);
				c.menos = Number(menos);
			}
		}
	}
	for (const c of cambios) {
		if (c.letra !== "U") continue;
		try {
			if (statSync(c.ruta).size > TOPE) continue;
			const texto = readFileSync(c.ruta, "utf8");
			if (texto.includes(NULO)) continue;
			c.mas = texto === "" ? 0 : texto.split("\n").length - (texto.endsWith("\n") ? 1 : 0);
			c.menos = 0;
		} catch {
		}
	}
}

async function leer(raiz: string): Promise<EstadoGit | undefined> {
	const salida = await git(raiz, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]);
	if (salida === undefined) return undefined;
	const partes = salida.split(NULO);
	const cambios: Cambio[] = [];
	for (let i = 0; i < partes.length; i++) {
		const p = partes[i]!;
		if (p.length < 4) continue;
		const letra = letraDe(p[0]!, p[1]!);
		const relativa = p.slice(3);
		if (letra === "R") i++;
		cambios.push({ letra, relativa, ruta: join(raiz, relativa) });
	}
	cambios.sort((a, b) => a.relativa.localeCompare(b.relativa, "es"));
	await contar(raiz, cambios);
	const porRuta = new Map(cambios.map((c) => [c.ruta, c.letra] as const));
	const carpetas = new Map<string, Letra>();
	for (const c of cambios) {
		let r = c.ruta;
		for (let k = r.lastIndexOf(sep); k > raiz.length; k = r.lastIndexOf(sep)) {
			r = r.slice(0, k);
			carpetas.set(r, letraMayor(carpetas.get(r), c.letra));
		}
	}
	const [rama, ramas, commits, puntos] = await Promise.all([leerRama(raiz), leerRamas(raiz), leerCommits(raiz), leerPuntos(raiz)]);
	return { cambios, porRuta, carpetas, rama, ramas, commits, puntos };
}

async function leerRama(raiz: string): Promise<string | undefined> {
	return (await git(raiz, ["branch", "--show-current"]))?.trim();
}

async function contarContra(raiz: string, base: string, rama: string, correr: typeof git): Promise<string> {
	const [atras, adelante] = ((await correr(raiz, ["rev-list", "--left-right", "--count", `${base}...${rama}`])) ?? "").trim().split(/\s+/);
	return `${adelante || 0} ${atras || 0}`;
}

async function ramasConGitViejo(raiz: string, principal: string | undefined, correr: typeof git): Promise<string | undefined> {
	const salida = await correr(raiz, ["for-each-ref", "refs/heads", "--sort=-committerdate", "--format=%(refname:short)%09%(committerdate:unix)%09%(HEAD)%09%(worktreepath)"]);
	if (!salida) return undefined;
	const filas = salida.split(SALTO).filter(Boolean).map(async (l) => {
		const [nombre = "", fecha = "0", cabeza = "", ruta = ""] = l.split(TAB);
		const [ab, frente] = await Promise.all([contarContra(raiz, "HEAD", nombre, correr), principal ? contarContra(raiz, principal, nombre, correr) : "0 0"]);
		return [nombre, fecha, cabeza, ab, frente, ruta].join(TAB);
	});
	return (await Promise.all(filas)).join("\n");
}

export async function leerRamas(raiz: string, correr: typeof git = git): Promise<Rama[]> {
	const nombres = (await correr(raiz, ["for-each-ref", "refs/heads", "--format=%(refname:short)"]))?.split(SALTO).filter(Boolean) ?? [];
	if (!nombres.length) return [];
	const principal = nombres.includes("main") ? "main" : nombres.includes("master") ? "master" : undefined;
	const formato = ["%(refname:short)", "%(committerdate:unix)", "%(HEAD)", "%(ahead-behind:HEAD)", principal ? `%(ahead-behind:${principal})` : "0 0", "%(worktreepath)"].join("%09");
	const salida = (await correr(raiz, ["for-each-ref", "refs/heads", "--sort=-committerdate", `--format=${formato}`])) ?? (await ramasConGitViejo(raiz, principal, correr));
	if (!salida) return [];
	const principalRuta = (await correr(raiz, ["worktree", "list", "--porcelain"]))?.match(/^worktree (.+)$/m)?.[1];
	return salida.split(SALTO).filter(Boolean).map((l) => {
		const [nombre = "", fecha = "0", cabeza = "", ab = "0 0", frente = "0 0", ruta = ""] = l.split(TAB);
		const [adelante = "0", atras = "0"] = ab.split(" ");
		const carpeta = ruta && principalRuta && resolve(ruta) !== resolve(principalRuta) ? resolve(ruta) : undefined;
		return { nombre, actual: cabeza === "*", fecha: Number(fecha), adelante: Number(adelante), atras: Number(atras), sinUnir: Number(frente.split(" ")[0] ?? 0), principal: nombre === principal, carpeta };
	});
}

export const esDelTaller = (mensaje: string) => /^(Nota de estado( culminada| al día antes de unir)?: |Propósito .+: (sin iniciar|en proceso|culminado)$)/.test(mensaje);

async function leerCommits(raiz: string): Promise<Commit[]> {
	const salida = await git(raiz, ["log", "-n", String(MAX_COMMITS * 3), "-z", "--format=%h%x09%ct%x09%an%x09%s"]);
	if (!salida) return [];
	return salida.split(NULO).filter((l) => l.trim()).map((l) => {
		const [hash = "", fecha = "0", autor = "", ...mensaje] = l.trim().split(TAB);
		return { hash, fecha: Number(fecha), autor, mensaje: mensaje.join(TAB) };
	}).filter((c) => !esDelTaller(c.mensaje)).slice(0, MAX_COMMITS);
}

async function leerPuntos(raiz: string): Promise<PuntoPanel[]> {
	const salida = await git(raiz, ["for-each-ref", "refs/puntos/auto", "refs/puntos/deshechos", "--sort=-creatordate", "--format=%(refname)%00%(creatordate:unix)%00%(contents)%00%00"]);
	if (!salida) return [];
	const arriba = (await git(raiz, ["rev-parse", "--show-toplevel"]))?.trim() || raiz;
	const propia = (c?: string) => !c || mismaCarpetaGit(c, arriba);
	return salida
		.split("\0\0")
		.map((b) => b.replace(/^\n/, ""))
		.filter(Boolean)
		.map((b) => {
			const [ref = "", fecha = "0", cuerpo = ""] = b.split("\0");
			const carpeta = cuerpo.match(/^carpeta: (.+)$/m)?.[1]?.trim();
			return { ref, fecha: Number(fecha), pedido: (cuerpo.split("\n")[0] ?? "").replace(/^Automático: /, ""), carpeta };
		})
		.filter((p) => p.ref && propia(p.carpeta) && !p.pedido.startsWith("Antes de volver") && p.pedido !== "rehacer")
		.map(({ ref, fecha, pedido }) => ({ ref, fecha, pedido, deshecho: ref.startsWith("refs/puntos/deshechos/") }));
}

export async function archivosDeCommit(raiz: string, hash: string): Promise<ArchivoDeCommit[] | undefined> {
	const [estados, numeros] = await Promise.all([
		git(raiz, ["show", "--no-color", "--format=", "--name-status", "--no-renames", hash]),
		git(raiz, ["show", "--no-color", "--format=", "--numstat", "--no-renames", hash]),
	]);
	if (estados === undefined) return undefined;
	const conteo = new Map<string, [number | undefined, number | undefined]>();
	for (const l of (numeros ?? "").split(SALTO)) {
		const [mas, menos, ...resto] = l.split(TAB);
		if (menos === undefined) continue;
		conteo.set(resto.join(TAB), [mas === "-" ? undefined : Number(mas), menos === "-" ? undefined : Number(menos)]);
	}
	return estados.split(SALTO).filter(Boolean).map((l) => {
		const [estado = "M", ...resto] = l.split(TAB);
		const relativa = resto.join(TAB);
		const letra: Letra = estado.startsWith("A") ? "A" : estado.startsWith("D") ? "D" : "M";
		const [mas, menos] = conteo.get(relativa) ?? [undefined, undefined];
		return { letra, relativa, mas, menos };
	});
}

export function diferenciaDeCommit(raiz: string, hash: string, relativa: string): Promise<string | undefined> {
	return git(raiz, ["show", "--no-color", "--format=", hash, "--", relativa]);
}

export function hace(fecha: number, ahora = Date.now() / 1000): string {
	const s = Math.max(0, ahora - fecha);
	if (s < 60) return "ahora";
	if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
	if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
	const d = Math.floor(s / 86400);
	if (d === 1) return "ayer";
	if (d < 7) return `hace ${d} días`;
	if (d < 30) return `hace ${Math.floor(d / 7)} sem`;
	const meses = Math.floor(d / 30);
	if (d < 365) return `hace ${meses} ${meses === 1 ? "mes" : "meses"}`;
	const anios = Math.floor(d / 365);
	return `hace ${anios} ${anios === 1 ? "año" : "años"}`;
}

export function letraMayor(a: Letra | undefined, b: Letra): Letra {
	return !a || PRIORIDAD[b] > PRIORIDAD[a] ? b : a;
}

export function diferencias(raiz: string, cambio: Cambio): Promise<string | undefined> {
	const nuevo = cambio.letra === "U";
	const vacio = process.platform === "win32" ? "NUL" : "/dev/null";
	const args = nuevo ? ["diff", "--no-index", "--no-color", "--", vacio, cambio.relativa] : ["diff", "HEAD", "--no-color", "--", cambio.relativa];
	return new Promise((resolver) => {
		execFile("git", ["--no-optional-locks", ...args], { cwd: raiz, windowsHide: true, maxBuffer: TOPE }, (error, salida) => {
			if (error && !(nuevo && (error as { code?: number }).code === 1)) return resolver(undefined);
			resolver(salida);
		});
	});
}

export function vigilarGit(raiz: string, alCambiar: (estado: EstadoGit | undefined) => void): (() => void) & { releer: () => void } {
	let temporizador: ReturnType<typeof setTimeout> | undefined;
	let leyendo = false;
	let pendiente = false;
	let detenido = false;

	const actualizar = async () => {
		if (detenido) return;
		if (leyendo) {
			pendiente = true;
			return;
		}
		leyendo = true;
		const estado = await leer(raiz);
		leyendo = false;
		if (!detenido) alCambiar(estado);
		if (pendiente) {
			pendiente = false;
			void actualizar();
		}
	};
	const programar = () => {
		if (temporizador) clearTimeout(temporizador);
		temporizador = setTimeout(() => void actualizar(), ESPERA_MS);
	};

	let vigia: FSWatcher | undefined;
	try {
		vigia = watch(raiz, { recursive: true }, (_tipo, nombre) => {
			const n = String(nombre ?? "");
			if (n.startsWith(".git" + sep) && !/^\.git[\\/](index|HEAD|logs[\\/]HEAD|refs[\\/](heads|puntos)([\\/].*)?)$/.test(n)) return;
			if (n.split(/[\\/]/).includes("node_modules")) return;
			programar();
		});
		vigia.on("error", () => {});
	} catch {
	}

	void actualizar();
	const detener = () => {
		detenido = true;
		if (temporizador) clearTimeout(temporizador);
		vigia?.close();
	};
	return Object.assign(detener, { releer: () => void actualizar() });
}
