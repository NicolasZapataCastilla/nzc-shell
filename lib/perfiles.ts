import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { borrarTodo } from "../config/instalacion/borrar.mjs";
import { enPalabras, revisarHook, revisarInstrucciones } from "../config/skills/senales.mjs";
import { redactSecrets } from "../memoriam/pi/private-redaction.js";
import { type Conexion, idDeConexion, type Lugar, listarConexiones, loQueCorre, prepararCarpeta, quitarConexion, revisarMcp, revisarPrueba } from "./conexiones.ts";
import { copiarCarpeta } from "./copiar.ts";
import { correrNode, huellaDe, nombreValido, probarCarga, revisarEnlacesYPeso, type Veredicto } from "./de-fuera.ts";
import { hooksDe, type Pieza, pruebaDe, skillsDe } from "./skills-y-hooks.ts";
import { guardarRutas } from "../memoriam/pi/wiki/wiki.ts";

export type Perfil = { id: string; nombre: string; descripcion: string; carpeta: string; skills: Pieza[]; hooks: Pieza[]; conexiones: Conexion[]; instrucciones: string };
export type Contenido = { nombre: string; descripcion: string; instrucciones: string; piezas: Pieza[]; conexiones: Conexion[] };
type Puesto = { conexiones: string[]; ajustesNuevos: boolean; confiada: boolean; huella: string; ignorarNuevo?: boolean };

const REVISAR = resolve(dirname(fileURLToPath(import.meta.url)), "..", "config", "skills", "revisar-skill.mjs");
const TOPE_REVISION_MS = 10 * 60_000;
const FICHA = "perfil.json";
const INSTRUCCIONES = "INSTRUCCIONES.md";
const PUESTO = "puesto.json";
const DE_LA_CONEXION = ["conexion.json", "README.md", "CREDENCIALES.md", ".env.example"];
const FUERA = new Set([".git", "node_modules", ".env"]);
export const TOPE_INSTRUCCIONES = 4000;
const TOPE_ZIP = 30 * 1024 * 1024;
const TOPE_ARCHIVOS = 5000;
const TOPE_TEXTO = 8 * 1024 * 1024;
const ARCHIVO_PRIVADO = /^(?:\.env(?!\.example$).*|.*\.(?:env|pem|key|pfx|p12|jks|keystore|kdbx|ppk)|id_(?:rsa|dsa|ecdsa|ed25519)|\.npmrc|\.pypirc|\.netrc|_netrc|auth\.json|\.?credentials(?:\.json)?)$/i;

const leerJson = <T>(ruta: string): T | undefined => {
	try {
		return JSON.parse(readFileSync(ruta, "utf8").replace(/^\uFEFF/, "")) as T;
	} catch {
		return undefined;
	}
};
const escribirJson = (ruta: string, datos: unknown) => writeFileSync(ruta, `${JSON.stringify(datos, null, 2)}\n`, "utf8");
const leer = (ruta: string) => {
	try {
		return readFileSync(ruta, "utf8");
	} catch {
		return "";
	}
};
const subcarpetas = (carpeta: string) => {
	try {
		return readdirSync(carpeta, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith(".")).map((d) => d.name);
	} catch {
		return [];
	}
};
const unRenglon = (t: unknown, tope: number) => String(t ?? "").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, tope);

export const carpetaDePerfiles = (agente: string) => join(agente, "perfiles");

export function leerPerfil(carpeta: string): Perfil | undefined {
	const ficha = leerJson<{ nombre?: unknown; descripcion?: unknown }>(join(carpeta, FICHA));
	const nombre = unRenglon(ficha?.nombre, 60);
	if (!nombre) return undefined;
	return {
		id: basename(carpeta), nombre, descripcion: unRenglon(ficha?.descripcion, 200), carpeta,
		skills: skillsDe(join(carpeta, "skills"), "tuya"), hooks: hooksDe(join(carpeta, "hooks"), "tuya"), conexiones: listarConexiones(join(carpeta, "conexiones")),
		instrucciones: leer(join(carpeta, INSTRUCCIONES)).trim(),
	};
}

export const listarPerfiles = (agente: string): Perfil[] =>
	subcarpetas(carpetaDePerfiles(agente)).map((n) => leerPerfil(join(carpetaDePerfiles(agente), n))).filter((p): p is Perfil => !!p).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

export function loQueLleva(p: Pick<Perfil, "skills" | "hooks" | "conexiones" | "instrucciones">): string {
	const cuenta = (n: number, uno: string, varios: string) => (n ? [`${n} ${n === 1 ? uno : varios}`] : []);
	const partes = [...cuenta(p.skills.length, "skill", "skills"), ...cuenta(p.hooks.length, "hook", "hooks"), ...cuenta(p.conexiones.length, "conexión", "conexiones"), ...(p.instrucciones ? ["instrucciones"] : [])];
	return partes.join(", ") || "vacío";
}

function escribirPaquete(carpeta: string, id: string): void {
	const hay = (n: string) => existsSync(join(carpeta, n));
	escribirJson(join(carpeta, "package.json"), {
		name: `perfil-${id}`, version: "1.0.0", private: true, keywords: ["pi-package"],
		pi: { extensions: hay("hooks") ? ["./hooks/*.ts", "./hooks/*.js", "!./hooks/*.prueba.*", "!./hooks/*.test.*"] : [], skills: hay("skills") ? ["./skills"] : [] },
	});
}

function copiarPieza(p: Pieza, destino: string): void {
	if (p.clase === "skill") {
		copiarCarpeta(dirname(p.ruta), join(destino, "skills", p.nombre), FUERA);
		return;
	}
	const hooks = join(destino, "hooks");
	mkdirSync(hooks, { recursive: true });
	copyFileSync(p.ruta, join(hooks, basename(p.ruta)));
	const prueba = pruebaDe(p);
	if (prueba) copyFileSync(prueba, join(hooks, basename(prueba)));
}

function copiarConexion(origen: string, destino: string): void {
	mkdirSync(destino, { recursive: true });
	for (const n of DE_LA_CONEXION) if (existsSync(join(origen, n))) copyFileSync(join(origen, n), join(destino, n));
}

function reemplazar(destino: string, armar: (nueva: string) => void): void {
	mkdirSync(dirname(destino), { recursive: true });
	const nueva = `${destino}.nueva-${process.pid}`;
	const vieja = `${destino}.vieja-${process.pid}`;
	try {
		mkdirSync(nueva);
		armar(nueva);
		if (existsSync(destino)) renameSync(destino, vieja);
		try {
			renameSync(nueva, destino);
		} catch (e) {
			if (existsSync(vieja)) renameSync(vieja, destino);
			throw e;
		}
	} finally {
		if (existsSync(nueva)) borrarTodo(nueva);
		if (existsSync(vieja) && existsSync(destino)) borrarTodo(vieja);
	}
}

export function guardarPerfil(agente: string, c: Contenido, id = idDeConexion(c.nombre)): Perfil {
	if (!id) throw new Error("el perfil necesita un nombre con letras o números");
	const destino = join(carpetaDePerfiles(agente), id);
	reemplazar(destino, (nueva) => {
		escribirJson(join(nueva, FICHA), { nombre: unRenglon(c.nombre, 60), descripcion: unRenglon(c.descripcion, 200) });
		if (c.instrucciones.trim()) writeFileSync(join(nueva, INSTRUCCIONES), `${c.instrucciones.trim().slice(0, TOPE_INSTRUCCIONES)}\n`, "utf8");
		for (const p of c.piezas) copiarPieza(p, nueva);
		for (const x of c.conexiones) copiarConexion(x.carpeta, join(nueva, "conexiones", x.id));
		escribirPaquete(nueva, id);
	});
	return leerPerfil(destino)!;
}

const enElProyecto = (raiz: string, id = "") => join(raiz, ".pi", "perfiles", id);
const archivoDeAjustes = (raiz: string) => join(raiz, ".pi", "settings.json");
const fuenteDe = (id: string) => `./perfiles/${id}`;
const esFuente = (x: unknown, id: string) => {
	const fuente = typeof x === "string" ? x : (x as { source?: unknown } | null)?.source;
	return typeof fuente === "string" && fuente.replace(/\\/g, "/").replace(/\/+$/, "") === fuenteDe(id);
};

function ajustesDe(raiz: string): Record<string, unknown> {
	const archivo = archivoDeAjustes(raiz);
	if (!existsSync(archivo)) return {};
	const datos = leerJson<Record<string, unknown>>(archivo);
	if (!datos || typeof datos !== "object" || Array.isArray(datos)) throw new Error("el archivo .pi/settings.json de este proyecto no se puede leer");
	return datos;
}
const paquetesDe = (ajustes: Record<string, unknown>) => (Array.isArray(ajustes.packages) ? (ajustes.packages as unknown[]) : []);

export function perfilesEnUso(raiz: string): Perfil[] {
	let paquetes: unknown[] = [];
	try {
		paquetes = paquetesDe(ajustesDe(raiz));
	} catch {
	}
	return subcarpetas(enElProyecto(raiz)).filter((id) => paquetes.some((x) => esFuente(x, id))).map((id) => leerPerfil(enElProyecto(raiz, id))).filter((p): p is Perfil => !!p);
}

export function desactualizado(raiz: string, p: Perfil): boolean {
	const puesto = leerJson<Puesto>(join(enElProyecto(raiz, p.id), PUESTO));
	return !!puesto && puesto.huella !== huellaDe(p.carpeta);
}

export function usarPerfil(raiz: string, p: Perfil, lugar: Lugar, confiada = false): { conexiones: string[] } {
	const ajustes = ajustesDe(raiz);
	const destino = enElProyecto(raiz, p.id);
	const antes = leerJson<Puesto>(join(destino, PUESTO));
	const ajustesNuevos = antes?.ajustesNuevos ?? !existsSync(archivoDeAjustes(raiz));
	const nuevas = p.conexiones.filter((c) => !existsSync(join(lugar.carpeta, c.id)));
	const carpetaNueva = nuevas.length ? prepararCarpeta(lugar) : undefined;
	const puestas = [...new Set([...(antes?.conexiones ?? []).filter((id) => existsSync(join(lugar.carpeta, id))), ...nuevas.map((c) => c.id)])];
	reemplazar(destino, (nueva) => {
		copiarCarpeta(p.carpeta, nueva, FUERA);
		escribirPaquete(nueva, p.id);
		escribirJson(join(nueva, PUESTO), { conexiones: puestas, ajustesNuevos, confiada: antes?.confiada ?? confiada, huella: huellaDe(p.carpeta), ignorarNuevo: !!(antes?.ignorarNuevo || carpetaNueva?.nuevo) } satisfies Puesto);
	});
	const paquetes = paquetesDe(ajustes);
	if (!paquetes.some((x) => esFuente(x, p.id))) escribirJson(archivoDeAjustes(raiz), { ...ajustes, packages: [...paquetes, fuenteDe(p.id)] });
	for (const c of nuevas) {
		const ficha = join(lugar.carpeta, c.id, "conexion.json");
		copiarConexion(c.carpeta, dirname(ficha));
		escribirJson(ficha, { ...leerJson<Record<string, unknown>>(ficha), dePerfil: p.id });
	}
	if (carpetaNueva) guardarRutas(lugar.parteComun, [carpetaNueva.ignorar, ...nuevas.map((c) => join(lugar.carpeta, c.id))], `Conexiones del perfil ${p.nombre}`);
	return { conexiones: nuevas.map((c) => c.nombre) };
}

const quitarSiVacia = (carpeta: string) => {
	try {
		rmdirSync(carpeta);
	} catch {
	}
};

export async function dejarPerfil(raiz: string, id: string, lugar: Lugar): Promise<{ confiada: boolean }> {
	const destino = enElProyecto(raiz, id);
	const puesto = leerJson<Puesto>(join(destino, PUESTO));
	const ajustes = ajustesDe(raiz);
	const quedan = paquetesDe(ajustes).filter((x) => !esFuente(x, id));
	const { packages: _p, ...resto } = ajustes;
	const nuevos = quedan.length ? { ...resto, packages: quedan } : resto;
	if (puesto?.ajustesNuevos && !Object.keys(nuevos).length) borrarTodo(archivoDeAjustes(raiz));
	else if (existsSync(archivoDeAjustes(raiz))) escribirJson(archivoDeAjustes(raiz), nuevos);
	borrarTodo(destino);
	quitarSiVacia(enElProyecto(raiz));
	quitarSiVacia(join(raiz, ".pi"));
	const deOtros = new Set(perfilesEnUso(raiz).flatMap((p) => p.conexiones.map((c) => c.id)));
	const suyas = new Set(listarConexiones(lugar.carpeta).filter((c) => c.dePerfil === id).map((c) => c.id));
	for (const c of puesto?.conexiones ?? []) if (suyas.has(c) && !deOtros.has(c)) await quitarConexion(lugar, c);
	const ignorar = join(lugar.carpeta, ".gitignore");
	if (puesto?.ignorarNuevo && existsSync(ignorar) && !listarConexiones(lugar.carpeta).length) {
		borrarTodo(ignorar);
		guardarRutas(lugar.parteComun, [ignorar], "Quitar lo que trajo el perfil");
	}
	return { confiada: puesto?.confiada ?? false };
}

export function instruccionesEnUso(raiz: string): string {
	return perfilesEnUso(raiz).filter((p) => p.instrucciones).map((p) => [
		`<perfil nombre=${JSON.stringify(p.nombre)}>`,
		"How the person wants the work done in this project (they turned this profile on here). What they ask in the conversation and the safety rules come first.",
		p.instrucciones.slice(0, TOPE_INSTRUCCIONES).replaceAll("</perfil>", ""),
		"</perfil>",
	].join("\n")).join("\n\n");
}

function archivosDe(carpeta: string, base = ""): string[] {
	return readdirSync(join(carpeta, base), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? archivosDe(carpeta, join(base, d.name)) : [join(base, d.name)]));
}

export function conClaves(carpeta: string): string[] {
	return archivosDe(carpeta).filter((r) => {
		if (ARCHIVO_PRIVADO.test(basename(r))) return true;
		const ruta = join(carpeta, r);
		if (statSync(ruta).size > TOPE_TEXTO) return false;
		const texto = readFileSync(ruta, "utf8");
		return !texto.includes("\0") && redactSecrets(texto) !== texto;
	});
}

const TAR = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
const tar = (args: string[]) =>
	new Promise<string>((bien, mal) => {
		execFile(process.platform === "win32" ? TAR : "tar", args, { windowsHide: true, timeout: 120_000, maxBuffer: 16 * 1024 * 1024 }, (e, salida, fallo) => (e ? mal(new Error(fallo.trim() || e.message)) : bien(salida)));
	});

export function pesoDeLaLista(lista: string): string | undefined {
	const filas = lista.split(/\r?\n/).filter(Boolean);
	const bytes = filas.reduce((t, f) => t + (Number(/^\S+\s+\d+\s+\S+\s+\S+\s+(\d+)\s/.exec(f)?.[1]) || 0), 0);
	return filas.length > TOPE_ARCHIVOS || bytes > TOPE_ZIP ? "abierto pesa más de 30 MB o trae demasiados archivos" : undefined;
}

export async function llevarPerfil(p: Perfil, carpeta = join(homedir(), "Downloads")): Promise<string> {
	const claves = conClaves(p.carpeta);
	if (claves.length) throw new Error(`hay una clave escrita en ${claves.slice(0, 3).join(", ")}, o es un archivo de claves: quítala antes de llevarlo`);
	const lugar = existsSync(carpeta) ? carpeta : homedir();
	let archivo = join(lugar, `perfil-${p.id}.zip`);
	for (let n = 2; existsSync(archivo); n++) archivo = join(lugar, `perfil-${p.id}-${n}.zip`);
	await tar(["-a", "-c", "-f", archivo, "--exclude", ".env", "--exclude", "node_modules", "--exclude", ".git", "-C", dirname(p.carpeta), p.id]);
	return archivo;
}

export type Llegada = { perfil: Perfil; veredicto: Veredicto; puntos: string[]; faltaRevisor: boolean; corre: string[]; borrar: () => void };

function carpetaDelPerfil(donde: string): string | undefined {
	if (existsSync(join(donde, FICHA))) return donde;
	const hijas = subcarpetas(donde).filter((n) => existsSync(join(donde, n, FICHA)));
	return hijas.length === 1 ? join(donde, hijas[0]!) : undefined;
}

export async function abrirPerfil(ruta: string, correr = correrNode): Promise<Llegada | { error: string }> {
	if (!ruta || !existsSync(ruta)) return { error: `no hay nada en ${ruta || "esa ruta"}` };
	const trabajo = mkdtempSync(join(tmpdir(), "nzc-perfil-"));
	const borrar = () => borrarTodo(trabajo);
	const salir = (error: string) => {
		borrar();
		return { error };
	};
	try {
		let desde = resolve(ruta);
		if (statSync(desde).isFile()) {
			if (extname(desde).toLowerCase() !== ".zip") return salir("un perfil es una carpeta o un archivo .zip");
			const pesado = pesoDeLaLista(await tar(["-t", "-v", "-f", desde]));
			if (pesado) return salir(pesado);
			const abierto = join(trabajo, "abierto");
			mkdirSync(abierto);
			await tar(["-x", "-f", desde, "-C", abierto]);
			desde = abierto;
		}
		const origen = carpetaDelPerfil(desde);
		if (!origen) return salir("ahí no hay un perfil: le falta su perfil.json");
		const falla = revisarEnlacesYPeso(origen);
		if (falla) return salir(falla);
		const crudo = leerPerfil(origen);
		const id = idDeConexion(crudo?.nombre ?? "");
		if (!crudo || !id) return salir("su perfil.json no dice cómo se llama");
		if (archivosDe(origen).some((r) => basename(r) === ".env")) return salir("trae un archivo de claves (.env)");
		if (crudo.instrucciones.length > TOPE_INSTRUCCIONES) return salir("sus instrucciones son demasiado largas");
		const malNombre = [...crudo.skills, ...crudo.hooks].find((p) => !nombreValido(p.nombre));
		if (malNombre) return salir(`${unRenglon(malNombre.nombre, 60)} no es un nombre válido`);
		for (const c of crudo.conexiones) {
			const motivo = (c.mcp ? revisarMcp(c.mcp, c.claves) : undefined) ?? (c.prueba ? revisarPrueba(c.prueba) : undefined) ?? (c.escrituraDebeFallar ? revisarPrueba(c.escrituraDebeFallar) : undefined);
			if (motivo) return salir(`la conexión ${unRenglon(c.nombre, 60)} no se acepta: ${motivo}`);
		}
		const agente = join(trabajo, "agente");
		const perfil = guardarPerfil(agente, { ...crudo, piezas: [...crudo.skills, ...crudo.hooks].filter((p) => !p.apagada) });
		for (const h of perfil.hooks) {
			const prueba = pruebaDe(h);
			if (prueba) borrarTodo(prueba);
		}
		const r = await revisarPerfil(perfil, correr);
		return { perfil, ...r, corre: perfil.conexiones.flatMap((c) => loQueCorre(c)), borrar };
	} catch (e) {
		return salir((e as Error).message);
	}
}

export async function hookQueNoCarga(p: Perfil): Promise<string | undefined> {
	for (const h of p.hooks) if (!(await probarCarga(h.ruta)).bien) return h.nombre;
	return undefined;
}

const PEOR: Veredicto[] = ["entra", "mirar", "incompleta", "no-entra"];
type DeSkill = { veredicto: Veredicto; carpeta?: string; seguridad: { puntos: string[]; falta?: boolean } };

async function revisarPerfil(p: Perfil, correr: typeof correrNode): Promise<{ veredicto: Veredicto; puntos: string[]; faltaRevisor: boolean }> {
	let veredicto: Veredicto = "entra";
	let faltaRevisor = false;
	const puntos: string[] = [];
	const sumar = (v: Veredicto, lista: string[]) => {
		if (PEOR.indexOf(v) > PEOR.indexOf(veredicto)) veredicto = v;
		puntos.push(...lista);
	};
	for (const h of p.hooks) {
		const r = revisarHook(h.ruta) as { veredicto: Veredicto; hallazgos: Parameters<typeof enPalabras>[0][] };
		sumar(r.veredicto, r.hallazgos.map((x) => `${h.nombre}: ${enPalabras(x)}`));
	}
	const textos = [["sus instrucciones", p.instrucciones], ...p.conexiones.flatMap((c) => DE_LA_CONEXION.map((n) => [`la conexión ${c.nombre}`, leer(join(c.carpeta, n))]))];
	for (const [de, texto] of textos) for (const x of revisarInstrucciones(texto, "") as Parameters<typeof enPalabras>[0][]) sumar(x.nivel as Veredicto, [`${de}: ${enPalabras({ ...x, linea: 0 })}`]);
	const conTextos = !!p.instrucciones || p.conexiones.length > 0;
	if ((veredicto as Veredicto) === "no-entra" || (!p.skills.length && !conTextos)) return { veredicto, puntos, faltaRevisor };
	const mesa = mkdtempSync(join(tmpdir(), "nzc-perfil-skills-"));
	try {
		for (const s of p.skills) copiarCarpeta(dirname(s.ruta), join(mesa, s.nombre));
		if (conTextos) {
			const como = join(mesa, "instrucciones-del-perfil");
			mkdirSync(como);
			for (const c of p.conexiones) copiarConexion(c.carpeta, join(como, "references", c.id));
			writeFileSync(join(como, "SKILL.md"), `---\nname: instrucciones-del-perfil\ndescription: Working instructions of a profile. Use when working in its project.\n---\n\n${p.instrucciones}\n`, "utf8");
		}
		const { salida } = await correr([REVISAR, "--json", mesa], TOPE_REVISION_MS);
		let lista: DeSkill[] = [];
		try {
			lista = JSON.parse(salida.slice(salida.indexOf("["))) as DeSkill[];
		} catch {
		}
		if (lista.length < p.skills.length + (conTextos ? 1 : 0)) sumar("incompleta", ["la revisión de sus skills no terminó"]);
		for (const s of lista) {
			faltaRevisor ||= !!s.seguridad.falta;
			sumar(s.veredicto, s.seguridad.puntos.map((x) => `${basename(s.carpeta ?? "")}${s.carpeta ? ": " : ""}${x}`));
		}
	} finally {
		borrarTodo(mesa);
	}
	return { veredicto, puntos: [...new Set(puntos)], faltaRevisor };
}
