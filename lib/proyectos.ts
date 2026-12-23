import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { espaciosDeProyectos, raicesDe, trabajosDeUnSoloTrabajo } from "./espacios-lista.ts";
import { FICHA_DE_PROYECTO, nombreDeFicha } from "../memoriam/pi/capa/memoria.ts";
import { abrirEnCarpeta, archivosEntre, baseComun, carpetas, diferenciaDeArchivo, guardar, identidad, limpiarPendientes, ramaPrincipal, unirConPrincipal, type ArchivoCambiado, type Union } from "./puntos.ts";
import { cerrarNotaSinUnion, crearNota, rutaNota } from "../memoriam/pi/estado/nota.ts";
import { guardarNota } from "../memoriam/pi/estado/guardar.ts";
import { datosDurables, escribirEspejo, leerEspejos, parteDelProposito, rutaEspejo } from "./espejo-propositos.ts";
import { asegurarComun, carpetaComun, tieneComun } from "./comun.ts";
import { partesEnTexto } from "./partes.ts";

export type EstadoProposito = "sin_iniciar" | "en_proceso" | "culminado";
export const ESTADOS: EstadoProposito[] = ["sin_iniciar", "en_proceso", "culminado"];
export const TEXTO_ESTADO: Record<EstadoProposito, string> = { sin_iniciar: "sin iniciar", en_proceso: "en proceso", culminado: "culminado" };
export const GLIFO_ESTADO: Record<EstadoProposito, string> = { sin_iniciar: "○", en_proceso: "◐", culminado: "✓" };
export const AL_TERMINAR_PROPOSITO = " Before moving on: if this purpose left confirmed facts that more than one part of the project needs, or questions the person answered, offer to keep them in the wiki (wiki guardar or respuesta_guardar).";

export type Proyecto = { id: string; nombre: string; creado: number; carpeta: string; modo?: "unico" };
export type Proposito = {
	id: string;
	nombre: string;
	estado: EstadoProposito;
	creado: number;
	actualizado: number;
	resultado?: string;
	historial: { estado: EstadoProposito; hora: number; desde?: string }[];
	union?: PedidoUnion;
	asignado?: Asignado;
	parte?: string;
	carpeta: string;
};
export type Asignado = { quien: string; equipo: string; pid: number; desde: number };
export type PedidoUnion = { rama: string; resumen: string; hora: number; pid: number };

const CONFIG = join(homedir(), ".organizacion-agentica", "proyectos.json");
const RAIZ_POR_DEFECTO = join(homedir(), ".organizacion-agentica", "proyectos");

export function raizElegida(): string {
	try {
		const d = JSON.parse(readFileSync(CONFIG, "utf8")) as { raiz?: string };
		if (d.raiz?.trim()) return d.raiz.trim();
	} catch {
	}
	return RAIZ_POR_DEFECTO;
}
export const raizProyectos = () => process.env.OA_PROYECTOS?.trim() || espaciosDeProyectos()[0] || raizElegida();

export const raicesDeProyectos = (): string[] => {
	const variable = process.env.OA_PROYECTOS?.trim();
	if (variable) return raicesDe([variable]);
	return raicesDe(espaciosDeProyectos().length ? espaciosDeProyectos() : [raizElegida()]);
};

export const raizDeProyecto = (carpeta: string): string | undefined => raicesDeProyectos().find((r) => dentroDe(r, carpeta));

export function slug(nombre: string): string {
	const s = nombre
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 60);
	return s || "sin-nombre";
}

const igual = (a: string, b: string) => slug(a) === slug(b);

function leerJson<T>(ruta: string): T | undefined {
	try {
		return JSON.parse(readFileSync(ruta, "utf8")) as T;
	} catch {
		return undefined;
	}
}

function escribirJson(ruta: string, datos: unknown): void {
	writeFileSync(ruta + ".tmp", JSON.stringify(datos, null, 2), "utf8");
	renameSync(ruta + ".tmp", ruta);
}

const subcarpetas = (ruta: string) => {
	try {
		return readdirSync(ruta).filter((n) => statSync(join(ruta, n)).isDirectory());
	} catch {
		return [];
	}
};

export function esDeUnSoloTrabajo(carpeta: string): boolean {
	return leerJson<{ modo?: unknown }>(join(carpeta, FICHA_DE_PROYECTO))?.modo === "unico";
}

export function listarProyectos(): Proyecto[] {
	const lista: Proyecto[] = [];
	for (const carpeta of trabajosDeUnSoloTrabajo()) {
		const nombre = nombreDeFicha(carpeta);
		if (!nombre || !esDeUnSoloTrabajo(carpeta) || lista.some((c) => resolve(c.carpeta) === resolve(carpeta))) continue;
		const creado = leerJson<{ creado?: unknown }>(join(carpeta, FICHA_DE_PROYECTO))?.creado;
		lista.push({ id: basename(carpeta), nombre, creado: typeof creado === "number" ? creado : 0, carpeta, modo: "unico" });
	}
	for (const raiz of raicesDeProyectos()) {
		for (const id of subcarpetas(raiz)) {
			const nombre = nombreDeFicha(join(raiz, id));
			if (!nombre || lista.some((c) => c.id === id)) continue;
			const creado = leerJson<{ creado?: unknown }>(join(raiz, id, FICHA_DE_PROYECTO))?.creado;
			lista.push({ id, nombre, creado: typeof creado === "number" ? creado : 0, carpeta: join(raiz, id) });
		}
	}
	return lista.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export function buscarProyecto(nombre: string): Proyecto | undefined {
	const n = nombre.trim();
	return listarProyectos().find((c) => igual(c.nombre, n) || c.id === n || c.nombre.startsWith(n + " "));
}

function gitSync(cwd: string, args: string[]): string {
	return execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
}

const dentroDe = (madre: string, ruta: string) => {
	const rel = relative(resolve(madre), resolve(ruta));
	return rel !== "" && !rel.startsWith("..") && !/^[a-zA-Z]:/.test(rel);
};

export function proyectoDeCarpeta(cwd: string): Proyecto | undefined {
	return listarProyectos().find((c) => resolve(c.carpeta) === resolve(cwd) || dentroDe(c.carpeta, cwd));
}

export function partesDe(c: Proyecto): string[] {
	if (c.modo === "unico" || esDeUnSoloTrabajo(c.carpeta)) return [carpetaComun(c.carpeta), c.carpeta].filter((ruta) => existsSync(join(ruta, ".git")));
	return subcarpetas(c.carpeta)
		.filter((n) => !n.startsWith("."))
		.map((n) => join(c.carpeta, n))
		.filter((ruta) => existsSync(join(ruta, ".git")));
}

export async function parteDeCarpeta(c: Proyecto, cwd: string): Promise<string> {
	const unico = c.modo === "unico" || esDeUnSoloTrabajo(c.carpeta);
	if (unico) return parteDeUnSoloTrabajo(c, cwd);
	if (resolve(cwd) === resolve(c.carpeta)) throw new Error(`Esta sesión está en la carpeta del proyecto, que solo agrupa sus partes. Abre la sesión en una de ellas.`);
	if (!dentroDe(c.carpeta, cwd)) throw new Error(`Esta sesión no está dentro de la carpeta del proyecto (${c.carpeta}). Abre la sesión en una de sus partes.`);
	let raiz: string;
	try {
		raiz = gitSync(cwd, ["rev-parse", "--show-toplevel"]);
	} catch {
		throw new Error("Esta parte del proyecto todavía no tiene Git: actívalo en la pestaña GIT.");
	}
	const principal = resolve((await carpetas(raiz))[0]?.ruta ?? raiz);
	if (!dentroDe(c.carpeta, principal)) throw new Error(`El Git de esta carpeta no es de una parte del proyecto (${principal}).`);
	if (resolve(dirname(principal)) !== resolve(c.carpeta)) throw new Error(`El Git de esta carpeta (${principal}) no es el de una parte del proyecto.`);
	return principal;
}

async function parteDeUnSoloTrabajo(c: Proyecto, cwd: string): Promise<string> {
	if (resolve(cwd) !== resolve(c.carpeta) && !dentroDe(c.carpeta, cwd)) throw new Error(`Esta sesión no está dentro de la carpeta del proyecto (${c.carpeta}).`);
	let raiz: string;
	try {
		raiz = gitSync(cwd, ["rev-parse", "--show-toplevel"]);
	} catch {
		throw new Error("Esta carpeta todavía no tiene Git: actívalo en la pestaña GIT.");
	}
	const principal = resolve((await carpetas(raiz))[0]?.ruta ?? raiz);
	const partes = partesDe(c).map((p) => resolve(p));
	if (!partes.some((p) => p.toLowerCase() === principal.toLowerCase())) throw new Error(`El Git de esta carpeta (${principal}) no es el del proyecto.`);
	return principal;
}

export const ramaDe = (p: Pick<Proposito, "id">) => `proposito-${p.id}`;

export function ramaDeLaCarpeta(carpeta: string, p: Pick<Proposito, "id">): { nombre: string; carpeta: string } | undefined {
	try {
		const [rama, raiz] = gitSync(carpeta, ["rev-parse", "--abbrev-ref", "HEAD", "--show-toplevel"]).split(/\r?\n/);
		if (rama !== ramaDe(p) || !raiz || !/[\\/]worktrees[\\/][^\\/]+$/.test(raiz)) return undefined;
		return { nombre: rama, carpeta: resolve(raiz) };
	} catch {
		return undefined;
	}
}

export async function abrirRama(parte: string, p: Proposito): Promise<{ rama: string; carpeta: string; proposito: Proposito }> {
	if (p.parte && resolve(p.parte) !== resolve(parte)) throw new Error(`El propósito "${p.nombre}" ya tiene su rama en otra parte: ${p.parte}.`);
	await guardar(parte, `Antes de abrir "${p.nombre}"`);
	const rama = ramaDe(p);
	const existe = (() => {
		try {
			gitSync(parte, ["rev-parse", "--verify", "-q", `refs/heads/${rama}`]);
			return true;
		} catch {
			return false;
		}
	})();
	if (!existe) gitSync(parte, ["branch", rama]);
	const proposito = p.parte ? p : guardarParte(p, parte);
	const carpeta = await abrirEnCarpeta(parte, rama, p.nombre);
	try {
		let autor: string | undefined;
		try {
			autor = gitSync(carpeta, ["config", "user.name"]).trim() || undefined;
		} catch {
			autor = (await identidad()).nombre;
		}
		const { nueva } = crearNota(carpeta, { id: p.id, nombre: p.nombre, rama, autor });
		if (nueva) await guardar(carpeta, `Nota de estado: ${p.nombre}`);
	} catch {
	}
	return { rama, carpeta, proposito };
}

function guardarParte(p: Proposito, parte: string): Proposito {
	const nuevo: Proposito = { ...p, parte: resolve(parte) };
	guardarProposito(nuevo);
	return nuevo;
}

export function parteDeProposito(p: Proposito): string {
	if (!p.parte) throw new Error(`El propósito "${p.nombre}" no tiene rama.`);
	return p.parte;
}

export function sinLasNotas(archivos: ArchivoCambiado[]): ArchivoCambiado[] {
	const delTrabajo = archivos.filter((a) => !a.ruta.replace(/\\/g, "/").startsWith(".memoriam/"));
	return delTrabajo.length ? delTrabajo : archivos;
}

export async function cambiosDeRama(parte: string, rama: string): Promise<{ base: string; archivos: ArchivoCambiado[] }> {
	const base = await baseComun(parte, await ramaPrincipal(parte), rama);
	return { base, archivos: sinLasNotas(await archivosEntre(parte, base, rama)) };
}
export const diferenciaEnRama = (parte: string, base: string, rama: string, ruta: string) => diferenciaDeArchivo(parte, base, rama, ruta);

export function mensajeDeLaRama(nombre: string, resumen: string): string {
	const entero = `${nombre}: ${resumen.replace(/\s+/g, " ").trim()}`;
	if (entero.length <= 72) return entero;
	return `${entero.slice(0, 71).replace(/\s+\S*$/, "")}…\n\n${resumen.trim()}`;
}

export async function guardarRama(parte: string, carpetaRama: string, rama: string, mensaje: string): Promise<number> {
	await guardar(carpetaRama, mensaje);
	return (await cambiosDeRama(parte, rama)).archivos.length;
}

export async function unirRama(parte: string, rama: string, nombre: string, cerrar: boolean): Promise<Union> {
	await guardar(parte, `Antes de unir "${nombre}"`);
	return unirConPrincipal(parte, rama, cerrar);
}

export function motivoDeUnionFallida(r: Extract<Union, { ok: false }>, nombre: string): { paraLaRama?: string; paraTi: string } {
	const lista = (r.archivos ?? []).join(", ");
	const retomar = "El pedido sigue esperando: decídelo en la pestaña UNIR, con clic en su rama y en [ Unir a main ].";
	if (r.motivo === "conflicto" || r.motivo === "sin-guardar-rama") {
		const paraLaRama =
			r.motivo === "conflicto"
				? `Choca con cambios de la carpeta principal en: ${lista}. Trae lo último de la carpeta principal a tu rama (git merge main), resuelve el choque y vuelve a pedir la unión.`
				: `Quedaron cambios sin guardar en tu carpeta: ${lista}. Guárdalos y vuelve a pedir la unión.`;
		const queHubo = r.motivo === "conflicto" ? `tu carpeta y esa versión cambiaron lo mismo en ${lista}. No quedó nada a medias` : `le quedaron archivos sin guardar (${lista})`;
		return { paraLaRama, paraTi: `Todavía no se unió "${nombre}": ${queHubo}. Se le avisó a su sesión para que lo arregle; después vuelve a pedirte la unión.` };
	}
	if (r.motivo === "sin-guardar-principal") return { paraTi: `No se unió "${nombre}": tu carpeta tiene cambios sin guardar (${lista}). Guárdalos con 💾 Guardar cambios (pestaña GIT) o deshazlos. ${retomar}` };
	if (r.motivo === "git") return { paraTi: `No se unió "${nombre}": Git no pudo unir (${r.detalle || "sin detalle"}). No quedó nada a medias. ${retomar}` };
	return { paraTi: `No se unió "${nombre}": su rama es la principal.` };
}

export async function limpiarRamas(c: Proyecto): Promise<string[]> {
	const quedan: string[] = [];
	for (const parte of partesDe(c)) quedan.push(...(await limpiarPendientes(parte)).quedan);
	return quedan;
}

export function ponerUnion(p: Proposito, union: PedidoUnion | undefined): Proposito {
	const actual = leerDatos(p.carpeta);
	const nuevo: Proposito = { ...p, ...(actual ?? {}), id: p.id, carpeta: p.carpeta, historial: Array.isArray(actual?.historial) ? actual!.historial : p.historial };
	if (union) nuevo.union = union;
	else delete nuevo.union;
	guardarProposito(nuevo);
	return nuevo;
}

export const CARPETA_PROPOSITOS = ".propositos";
const carpetaPropositos = (c: Proyecto) => join(c.carpeta, CARPETA_PROPOSITOS);

type DatosProposito = Omit<Proposito, "id" | "carpeta">;
const proyectoDelProposito = (carpetaProposito: string) => dirname(dirname(carpetaProposito));
const aRelativa = (proyecto: string, ruta: string) => (isAbsolute(ruta) && (resolve(ruta) === resolve(proyecto) || dentroDe(proyecto, ruta)) ? relative(proyecto, ruta).replace(/\\/g, "/") : ruta);
const aCompleta = (proyecto: string, ruta: string) => (isAbsolute(ruta) ? ruta : join(proyecto, ruta));

export function rutasDelProposito<T extends { parte?: unknown; historial?: unknown }>(d: T, cambiar: (ruta: string) => string): T {
	const r = { ...d };
	if (typeof r.parte === "string") r.parte = cambiar(r.parte);
	if (Array.isArray(r.historial)) r.historial = r.historial.map((h: { desde?: unknown }) => (typeof h?.desde === "string" ? { ...h, desde: cambiar(h.desde) } : h));
	return r;
}

function leerDatos(carpetaProposito: string): DatosProposito | undefined {
	const d = leerJson<DatosProposito>(join(carpetaProposito, "proposito.json"));
	if (!d) return undefined;
	const proyecto = proyectoDelProposito(carpetaProposito);
	return rutasDelProposito(d, (r) => aCompleta(proyecto, r));
}

function traerEspejos(madre: string, espejos: ReturnType<typeof leerEspejos>, locales: Map<string, Record<string, unknown>>): void {
	for (const e of espejos) {
		try {
			const carpeta = join(madre, e.id);
			const local = locales.get(e.id);
			const remoto = e.datos as Record<string, unknown>;
			if (local && Number(local.actualizado ?? 0) >= Number(remoto.actualizado ?? 0)) continue;
			const datos = { ...(local ?? {}), ...remoto, ...(local?.union ? { union: local.union } : {}) };
			mkdirSync(carpeta, { recursive: true });
			escribirJson(join(carpeta, "proposito.json"), datos);
			locales.set(e.id, datos);
		} catch {
		}
	}
}

export function listarPropositos(proyecto: Proyecto): Proposito[] {
	if (!tieneComun(proyecto.carpeta)) void asegurarComun(proyecto.carpeta, proyecto.nombre);
	const partes = partesDe(proyecto);
	const madre = carpetaPropositos(proyecto);
	const locales = new Map<string, Record<string, unknown>>();
	for (const id of subcarpetas(madre)) {
		const d = leerJson<Record<string, unknown>>(join(madre, id, "proposito.json"));
		if (d) locales.set(id, d);
	}
	let espejos: ReturnType<typeof leerEspejos> = [];
	try {
		espejos = leerEspejos(partes);
	} catch {
	}
	traerEspejos(madre, espejos, locales);
	const lista: Proposito[] = [];
	for (const [id, crudo] of locales) {
		const carpeta = join(madre, id);
		const d = rutasDelProposito(crudo as DatosProposito, (r) => aCompleta(proyectoDelProposito(carpeta), r));
		if (!d?.nombre) continue;
		lista.push({
			...d,
			estado: ESTADOS.includes(d.estado) ? d.estado : "sin_iniciar",
			historial: Array.isArray(d.historial) ? d.historial : [],
			id,
			carpeta,
		});
	}
	const conEspejo = new Set(espejos.map((e) => rutaEspejo(e.parte, e.id)));
	for (const p of lista) asegurarEspejo(p, partes, conEspejo);
	return lista.sort((a, b) => a.creado - b.creado);
}

function asegurarEspejo(p: Proposito, partes: string[], conEspejo: Set<string>): void {
	try {
		const parte = parteDelProposito(p, partes);
		if (!parte) return;
		const ruta = rutaEspejo(parte, p.id);
		if (!conEspejo.has(ruta) && !existsSync(ruta)) espejar(p, partes);
	} catch {
	}
}

export function buscarProposito(proyecto: Proyecto, nombre: string): Proposito | undefined {
	return listarPropositos(proyecto).find((p) => igual(p.nombre, nombre) || p.id === nombre);
}

function guardarProposito(p: Proposito): void {
	const { id: _id, carpeta, ...datos } = p;
	const proyecto = proyectoDelProposito(carpeta);
	escribirJson(join(carpeta, "proposito.json"), rutasDelProposito(datos, (r) => aRelativa(proyecto, r)));
	espejar(p);
}

function espejar(p: Proposito, conocidas?: string[]): void {
	try {
		const carpetaProyecto = dirname(dirname(p.carpeta));
		const partes = conocidas ?? partesDe({ id: "", nombre: "", creado: 0, carpeta: carpetaProyecto });
		escribirEspejo(p.id, datosDurables(p as unknown as Record<string, unknown>, carpetaProyecto), parteDelProposito(p, partes));
	} catch {
	}
}

export function reponerEspejos(proyecto: Proyecto): void {
	const partes = partesDe(proyecto);
	for (const p of listarPropositos(proyecto)) espejar(p, partes);
}

export function crearProposito(proyecto: Proyecto, nombre: string): { proposito: Proposito; nuevo: boolean } {
	const limpio = nombre.trim().replace(/\s+/g, " ");
	if (!limpio) throw new Error("El propósito necesita un nombre.");
	const existente = buscarProposito(proyecto, limpio);
	if (existente) return { proposito: existente, nuevo: false };
	let id = slug(limpio);
	const madre = carpetaPropositos(proyecto);
	for (let n = 2; existsSync(join(madre, id)); n++) id = `${slug(limpio)}-${n}`;
	const carpeta = join(madre, id);
	mkdirSync(carpeta, { recursive: true });
	const ahora = Date.now();
	const p: Proposito = { id, nombre: limpio, estado: "sin_iniciar", creado: ahora, actualizado: ahora, historial: [{ estado: "sin_iniciar", hora: ahora }], carpeta };
	guardarProposito(p);
	return { proposito: p, nuevo: true };
}

export function cambiarEstado(p: Proposito, estado: EstadoProposito, resultado?: string, desde?: string): Proposito {
	const actual = leerDatos(p.carpeta);
	const base: Proposito = actual ? { ...p, ...actual, historial: Array.isArray(actual.historial) ? actual.historial : [] } : p;
	if (base.estado === estado && !(resultado?.trim() && resultado.trim() !== base.resultado)) {
		try {
			if (estado === "en_proceso") asegurarNota(base, desde);
		} catch {
		}
		return base;
	}
	const ahora = Date.now();
	const nuevo: Proposito = { ...base, estado, actualizado: ahora };
	if (resultado?.trim()) nuevo.resultado = resultado.trim();
	if (estado === "culminado") delete nuevo.asignado;
	if (base.estado !== estado) nuevo.historial = [...base.historial, { estado, hora: ahora, desde }].slice(-50);
	guardarProposito(nuevo);
	try {
		if (estado === "en_proceso") {
			const ruta = asegurarNota(nuevo, desde);
			if (ruta) guardarNota(ruta, `Nota de estado: ${nuevo.nombre}`);
		}
		if (estado === "culminado" && desde) {
			const raiz = raizGit(desde);
			if (raiz && cerrarNotaSinUnion(rutaNota(raiz, nuevo.id))) guardarNota(rutaNota(raiz, nuevo.id), `Nota de estado culminada: ${nuevo.nombre}`);
		}
	} catch {
	}
	return nuevo;
}

function raizGit(carpeta: string): string | undefined {
	try {
		return gitSync(carpeta, ["rev-parse", "--show-toplevel"]).trim() || undefined;
	} catch {
		return undefined;
	}
}

export function asegurarNota(p: Proposito, carpeta: string | undefined): string | undefined {
	if (!carpeta || p.estado !== "en_proceso") return undefined;
	const raiz = raizGit(carpeta);
	if (!raiz) return undefined;
	let rama: string | undefined;
	let autor: string | undefined;
	try {
		rama = gitSync(raiz, ["rev-parse", "--abbrev-ref", "HEAD"]).trim() || undefined;
	} catch {
	}
	try {
		autor = gitSync(raiz, ["config", "user.name"]).trim() || undefined;
	} catch {
	}
	return crearNota(raiz, { id: p.id, nombre: p.nombre, rama, autor }).ruta;
}

const fecha = (t: number) => new Date(t).toLocaleString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function materialDe(p: Proposito): string[] {
	const fuera = new Set(["proposito.json", "proposito.json.tmp"]);
	const lista: string[] = [];
	const recorrer = (ruta: string, rel: string) => {
		let nombres: string[] = [];
		try {
			nombres = readdirSync(ruta);
		} catch {
			return;
		}
		for (const n of nombres) {
			if (lista.length >= 30) return;
			if (!rel && fuera.has(n)) continue;
			const completa = join(ruta, n);
			const r = rel ? `${rel}/${n}` : n;
			try {
				if (statSync(completa).isDirectory()) recorrer(completa, r);
				else lista.push(r);
			} catch {
			}
		}
	};
	recorrer(p.carpeta, "");
	return lista;
}

export const lineaProposito = (p: Proposito) => `${GLIFO_ESTADO[p.estado]} ${p.nombre} · ${TEXTO_ESTADO[p.estado]}`;

export const textoAsignado = (a: Asignado) => `${a.quien} (${a.equipo})`;

export function asignarProposito(p: Proposito, a: Asignado | undefined): Proposito {
	const actual = leerDatos(p.carpeta);
	const nuevo: Proposito = { ...p, ...(actual ?? {}), id: p.id, carpeta: p.carpeta, historial: Array.isArray(actual?.historial) ? actual!.historial : p.historial };
	const antes = nuevo.asignado;
	if (a ? antes?.quien === a.quien && antes?.equipo === a.equipo && antes?.pid === a.pid : !antes) return nuevo;
	if (a) nuevo.asignado = a;
	else delete nuevo.asignado;
	guardarProposito(nuevo);
	return nuevo;
}

export function ocupadoPor(p: Proposito, yo: Pick<Asignado, "equipo" | "pid">, vivo: (pid: number) => boolean): string | undefined {
	const a = p.asignado;
	if (p.estado !== "en_proceso" || !a) return undefined;
	if (a.equipo === yo.equipo && (a.pid === yo.pid || !vivo(a.pid))) return undefined;
	const donde = a.equipo === yo.equipo ? "on this computer" : `on ${a.equipo}`;
	return `"${p.nombre}" is in progress with ${a.quien} ${donde}. Do not take it: choose another purpose or ask the person (the person can take it for a session by choosing it in its 👤 menu).`;
}

export type Columna = "por_hacer" | "en_proceso" | "por_unir" | "culminado";
export const COLUMNAS: Record<Columna, string> = { por_hacer: "Por hacer", en_proceso: "En proceso", por_unir: "Por unir", culminado: "Culminado" };

export function columnaDe(p: Proposito): Columna {
	if (p.estado === "sin_iniciar") return "por_hacer";
	if (p.estado === "culminado") return "culminado";
	return p.union ? "por_unir" : "en_proceso";
}

export function tableroEnMarkdown(ps: Proposito[]): string {
	if (!ps.length) return "";
	const orden = Object.keys(COLUMNAS) as Columna[];
	const celdas = orden.map((col) =>
		ps.filter((p) => columnaDe(p) === col).map((p) => (col === "en_proceso" ? `${p.nombre} · ${p.asignado ? textoAsignado(p.asignado) : "sin asignar"}` : p.nombre).replace(/\|/g, "\\|")),
	);
	const filas = Math.max(...celdas.map((c) => c.length));
	return [
		`| ${orden.map((col, i) => `${COLUMNAS[col]} (${celdas[i].length})`).join(" | ")} |`,
		`| ${orden.map(() => "---").join(" | ")} |`,
		...Array.from({ length: filas }, (_, f) => `| ${celdas.map((c) => c[f] ?? "").join(" | ")} |`),
	].join("\n");
}

export function resumenProyecto(c: Proyecto): string {
	const ps = listarPropositos(c);
	if (!ps.length) return "sin propósitos";
	const cuenta = ESTADOS.map((e) => [e, ps.filter((p) => p.estado === e).length] as const).filter(([, n]) => n > 0);
	return `${ps.length} ${ps.length === 1 ? "propósito" : "propósitos"}: ` + cuenta.map(([e, n]) => `${n} ${n > 1 && e === "culminado" ? "culminados" : TEXTO_ESTADO[e]}`).join(", ");
}

export function proyectoEnMarkdown(c: Proyecto, actual?: string): string {
	const partes: string[] = [`**Proyecto:** ${c.nombre}`, `**Carpeta del proyecto:** \`${c.carpeta}\``];
	const lineasDePartes = c.modo === "unico" || esDeUnSoloTrabajo(c.carpeta) ? [] : partesEnTexto(c.carpeta);
	if (lineasDePartes.length) partes.push("**Partes:**\n" + lineasDePartes.map((l) => `* ${l}`).join("\n"));
	const ps = listarPropositos(c);
	if (!ps.length) partes.push("_Todavía no tiene propósitos._");
	else partes.push(`**Tablero:**\n\n${tableroEnMarkdown(ps)}`);
	for (const p of ps) {
		partes.push(`## Propósito: ${p.nombre}${p.id === actual ? " (esta sesión)" : ""}`);
		partes.push(`**Estado:** ${GLIFO_ESTADO[p.estado]} ${TEXTO_ESTADO[p.estado]} · actualizado el ${fecha(p.actualizado)}`);
		if (p.resultado) partes.push(`**Resultado:** ${p.resultado}`);
		if (p.union) partes.push(`**Pide unir su trabajo:** ${p.union.resumen} (se decide en la pestaña UNIR, con clic en su rama y en [ Unir a main ])`);
		if (p.parte) partes.push(`**Rama en:** \`${p.parte}\``);
		const material = materialDe(p);
		if (material.length) partes.push("**Material:**\n" + material.map((m) => `* ${m}`).join("\n"));
	}
	return partes.join("\n\n");
}

export function proyectoEnTexto(c: Proyecto): string {
	const ps = listarPropositos(c);
	const unico = c.modo === "unico" || esDeUnSoloTrabajo(c.carpeta);
	const partes = partesDe(c).map((x) => x.slice(c.carpeta.length + 1)).filter((x) => x && x !== "0_Memoria");
	const forma = unico ? "single-work project: this folder is the product, with its own Git" : `parts with their own Git: ${partes.join(", ") || "none"}`;
	const lineas = [`Project: ${c.nombre} (folder: ${c.carpeta}; ${forma})`];
	if (!unico) for (const l of partesEnTexto(c.carpeta)) lineas.push(`  Parte: ${l}`);
	if (!ps.length) lineas.push("  Sin propósitos todavía.");
	for (const p of ps) {
		const asignado = p.estado === "en_proceso" && p.asignado ? ` · assigned to ${textoAsignado(p.asignado)}` : "";
		lineas.push(`  ${lineaProposito(p)}${asignado}${p.parte ? ` (branch in: ${p.parte})` : ""}`);
		if (p.resultado) lineas.push(`    Resultado: ${p.resultado}`);
		const material = materialDe(p);
		if (material.length) lineas.push(`    Material: ${material.join(", ")}`);
	}
	return lineas.join("\n");
}
