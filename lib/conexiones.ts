import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { dirname, extname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { carpetaDeArranque, entornoOficial, paqueteDe } from "../config/skills/bajar-paquete.mjs";
import { redactSecrets } from "../memoriam/pi/private-redaction.js";
import { guardarRutas } from "../memoriam/pi/wiki/wiki.ts";
import { marcaIso } from "../memoriam/pi/wiki/marca.ts";
import { homedir } from "node:os";
import { asegurarComun, carpetaComun } from "./comun.ts";
import { nombreDeFicha } from "../memoriam/pi/capa/memoria.ts";

export const CARPETA_CONEXIONES = "conexiones";
export const MOLDE = fileURLToPath(new URL("../config/conexiones/molde/", import.meta.url));
const TOPE_TIEMPO_MS = 30_000;
const TOPE_SALIDA = 600;

export type Via = "cli" | "api" | "mcp" | "exportacion";
export type Permiso = "lectura" | "escritura";
export type Prueba =
	| { tipo: "comando"; comando: string; args?: string[] }
	| { tipo: "http"; url: string; metodo?: string; clave?: string; esquema?: string; encabezado?: string };
export type DatosConexion = {
	nombre: string;
	descripcion: string;
	via: Via;
	permiso: Permiso;
	claves: string[];
	prueba?: Prueba;
	escrituraDebeFallar?: Prueba;
	mcp?: Record<string, unknown>;
	dePerfil?: string;
};
export type Conexion = DatosConexion & { id: string; carpeta: string; faltan: string[] };
export type Lugar = { tipo: "proyecto" | "general"; nombre: string; base: string; parteComun: string; carpeta: string };
export type ResultadoPrueba = { estado: "bien" | "falla" | "falta-clave" | "escribe"; mensaje: string; ms: number };

export function idDeConexion(nombre: string): string {
	return nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);
}

function proyectoDe(cwd: string): { carpeta: string; nombre: string } | undefined {
	let actual = resolve(cwd);
	for (let i = 0; i < 8; i++) {
		const nombre = nombreDeFicha(actual);
		if (nombre) return { carpeta: actual, nombre };
		const arriba = dirname(actual);
		if (arriba === actual) return undefined;
		actual = arriba;
	}
	return undefined;
}

export const CARPETA_GENERAL = join(homedir(), ".organizacion-agentica", "general");

export function lugarDe(cwd: string): Lugar {
	const proyecto = proyectoDe(cwd);
	if (proyecto) {
		const parteComun = carpetaComun(proyecto.carpeta);
		return { tipo: "proyecto", nombre: proyecto.nombre, base: proyecto.carpeta, parteComun, carpeta: join(parteComun, CARPETA_CONEXIONES) };
	}
	const parteComun = carpetaComun(CARPETA_GENERAL);
	return { tipo: "general", nombre: "General", base: CARPETA_GENERAL, parteComun, carpeta: join(parteComun, CARPETA_CONEXIONES) };
}

export function leerEnv(carpeta: string): Record<string, string> {
	const salida: Record<string, string> = {};
	let texto = "";
	try {
		texto = readFileSync(join(carpeta, ".env"), "utf8");
	} catch {
		return salida;
	}
	for (const fila of texto.split(/\r?\n/)) {
		const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(fila);
		if (m && !fila.trim().startsWith("#")) salida[m[1]!] = m[2]!.replace(/^(["'])(.*)\1$/, "$2");
	}
	return salida;
}

export function listarConexiones(carpeta: string): Conexion[] {
	if (!existsSync(carpeta)) return [];
	const lista: Conexion[] = [];
	for (const id of readdirSync(carpeta)) {
		const dir = join(carpeta, id);
		if (id.startsWith(".") || id.startsWith("_") || !statSync(dir).isDirectory()) continue;
		try {
			const datos = JSON.parse(readFileSync(join(dir, "conexion.json"), "utf8").replace(/^\uFEFF/, "")) as DatosConexion;
			const env = leerEnv(dir);
			const faltan = (datos.claves ?? []).filter((c) => !env[c]);
			lista.push({ ...datos, claves: datos.claves ?? [], id, carpeta: dir, faltan });
		} catch {
		}
	}
	return lista.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

const recortar = (t: string) => {
	const limpio = redactSecrets(t.replace(/\s+/g, " ").trim());
	return limpio.length > TOPE_SALIDA ? `${limpio.slice(0, TOPE_SALIDA)}…` : limpio;
};

function rutaGuardada(): string | undefined {
	if (process.platform !== "win32") return undefined;
	const r = spawnSync("powershell", ["-NoProfile", "-Command", "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"], { encoding: "utf8", windowsHide: true, timeout: 10_000 });
	return r.status === 0 ? r.stdout.trim() : undefined;
}

async function correr(prueba: Prueba, env: Record<string, string>, cwd: string): Promise<{ ok: boolean; mensaje: string }> {
	if (prueba.tipo === "comando") {
		const opciones = { cwd, env: { ...process.env, ...env }, encoding: "utf8" as const, timeout: TOPE_TIEMPO_MS, windowsHide: true };
		let r = spawnSync(prueba.comando, prueba.args ?? [], opciones);
		const ruta = (r.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT" ? rutaGuardada() : undefined;
		if (ruta) r = spawnSync(prueba.comando, prueba.args ?? [], { ...opciones, env: { ...opciones.env, Path: ruta, PATH: ruta } });
		if (r.error) return { ok: false, mensaje: recortar(`no se pudo correr ${prueba.comando}: ${r.error.message}`) };
		return { ok: r.status === 0, mensaje: recortar(r.status === 0 ? r.stdout || "respondió" : r.stderr || r.stdout || `terminó con código ${r.status}`) };
	}
	const encabezados: Record<string, string> = {};
	if (prueba.clave) {
		const valor = env[prueba.clave] ?? "";
		encabezados[prueba.encabezado ?? "Authorization"] = prueba.esquema === "" ? valor : `${prueba.esquema ?? "Bearer"} ${valor}`;
	}
	try {
		const r = await fetch(prueba.url, { method: prueba.metodo ?? "GET", headers: encabezados, signal: AbortSignal.timeout(TOPE_TIEMPO_MS) });
		const cuerpo = await r.text().catch(() => "");
		const que = r.status === 401 || r.status === 403 ? "la clave fue rechazada" : r.ok ? "respondió" : "respondió con error";
		return { ok: r.ok, mensaje: recortar(`${r.status} ${que}${cuerpo && !r.ok ? `: ${cuerpo}` : ""}`) };
	} catch (e) {
		return { ok: false, mensaje: recortar(`sin respuesta de ${new URL(prueba.url).host}: ${(e as Error).message}`) };
	}
}

const TOPE_MCP_MS = 90_000;
const TOPE_CIERRE_MS = 5_000;

const PELIGROSOS_EN_CONSOLA = /["%!^&|<>()\r\n]/;
const PELIGROSOS_EN_RUTA = /["%!\r\n]/;

function variable(env: Record<string, string | undefined>, nombre: string): string | undefined {
	const claves = Object.keys(env).filter((k) => k.toUpperCase() === nombre);
	return claves.length ? env[claves[claves.length - 1]] : undefined;
}

function ubicarEnWindows(comando: string, cwd: string, ruta = variable(process.env, "PATH") ?? ""): string | undefined {
	const extensiones = (variable(process.env, "PATHEXT") ?? ".COM;.EXE;.BAT;.CMD").split(";").map((e) => e.trim().toLowerCase()).filter(Boolean);
	const variantes = (base: string) => (extensiones.includes(extname(base).toLowerCase()) ? [base] : extensiones.map((e) => base + e));
	const conRuta = /[\\/]/.test(comando) || isAbsolute(comando);
	const carpetas = conRuta ? [cwd] : ruta.split(";").map((c) => c.trim().replace(/^"|"$/g, "")).filter((c) => c && isAbsolute(c));
	for (const carpeta of carpetas) {
		for (const candidato of variantes(resolve(carpeta, comando))) {
			try {
				if (statSync(candidato).isFile()) return candidato;
			} catch {
			}
		}
	}
	return undefined;
}

export function arranqueEnWindows(comando: string, args: string[], _envServidor: Record<string, string | undefined>, cwd: string): { archivo: string; args: string[]; verbatim: boolean } | { error: string } {
	const ruta = ubicarEnWindows(comando, cwd) ?? (/[\\/]/.test(comando) ? undefined : ubicarEnWindows(comando, cwd, rutaGuardada() ?? ""));
	if (!ruta) return { error: `no se encontró ${comando} en este equipo` };
	if (!/\.(cmd|bat)$/i.test(ruta)) return { archivo: ruta, args, verbatim: false };
	const peligroso = PELIGROSOS_EN_RUTA.test(ruta) ? ruta : args.find((a) => PELIGROSOS_EN_CONSOLA.test(a));
	if (peligroso !== undefined) {
		return { error: `no se arrancó ${comando}: un argumento tiene caracteres que la consola de Windows ejecutaría (${JSON.stringify(peligroso).slice(0, 80)}). Un programa .cmd o .bat solo se prueba con argumentos sin " % ! ^ & | < > ( ) ni saltos de línea.` };
	}
	const conComillas = (a: string) => `"${a.replace(/(\\+)$/, "$1$1")}"`;
	const linea = [`"${ruta}"`, ...args.map((a) => (a === "" || /\s/.test(a) ? conComillas(a) : a))].join(" ");
	const consola = variable(process.env, "COMSPEC") ?? join(variable(process.env, "SYSTEMROOT") ?? "C:\\Windows", "System32", "cmd.exe");
	return { archivo: consola, args: ["/d", "/s", "/c", `"${linea}"`], verbatim: true };
}

export function saludarMcp(config: Record<string, unknown>, cwd: string, tope = TOPE_MCP_MS): Promise<{ ok: boolean; mensaje: string }> {
	if (typeof config.command !== "string" || !config.command) return Promise.resolve({ ok: false, mensaje: "no se arrancó: command tiene que ser un texto" });
	const comando = config.command;
	const args = Array.isArray(config.args) ? config.args.map(String) : [];
	const envServidor = config.env && typeof config.env === "object" ? (config.env as Record<string, string>) : {};
	const enWindows = process.platform === "win32";
	const env = { ...process.env, ...envServidor };
	const arranque = enWindows ? arranqueEnWindows(comando, args, envServidor, cwd) : { archivo: comando, args, verbatim: false };
	if ("error" in arranque) return Promise.resolve({ ok: false, mensaje: recortar(arranque.error) });
	return new Promise((listo) => {
		let terminado = false;
		const hijo = spawn(arranque.archivo, arranque.args, { cwd, env, windowsHide: true, windowsVerbatimArguments: arranque.verbatim });
		let suelto = false;
		hijo.on("close", () => {
			suelto = true;
		});
		const cerrar = (ok: boolean, mensaje: string) => {
			if (terminado) return;
			terminado = true;
			clearTimeout(reloj);
			if (enWindows && hijo.pid) spawnSync("taskkill", ["/pid", String(hijo.pid), "/T", "/F"], { windowsHide: true });
			else hijo.kill();
			const resultado = { ok, mensaje: recortar(mensaje) };
			if (suelto) return listo(resultado);
			const espera = setTimeout(() => listo(resultado), TOPE_CIERRE_MS);
			hijo.once("close", () => {
				clearTimeout(espera);
				listo(resultado);
			});
		};
		const reloj = setTimeout(() => cerrar(false, `no respondió en ${Math.round(tope / 1000)} s`), tope);
		let pendiente = "";
		let errores = "";
		let servidor = "";
		const mandar = (m: unknown) => hijo.stdin.write(`${JSON.stringify(m)}\n`);
		hijo.stderr.on("data", (d: Buffer) => {
			errores = (errores + d.toString()).slice(-TOPE_SALIDA);
		});
		hijo.on("error", (e) => cerrar(false, `no se pudo arrancar ${comando}: ${e.message}`));
		hijo.stdin.on("error", () => {});
		hijo.on("exit", (codigo) => cerrar(false, `se cerró antes de responder (código ${codigo})${errores ? `: ${errores}` : ""}`));
		hijo.stdout.on("data", (d: Buffer) => {
			pendiente += d.toString();
			const lineas = pendiente.split("\n");
			pendiente = lineas.pop() ?? "";
			for (const linea of lineas) {
				let m: { id?: number; result?: { serverInfo?: { name?: string; version?: string }; tools?: { name: string }[] }; error?: { message?: string } };
				try {
					m = JSON.parse(linea);
				} catch {
					continue;
				}
				if (m.error) return cerrar(false, `respondió con error: ${m.error.message ?? ""}`);
				if (m.id === 1) {
					const info = m.result?.serverInfo;
					servidor = info?.name ? `${info.name}${info.version ? ` ${info.version}` : ""}` : "";
					mandar({ jsonrpc: "2.0", method: "notifications/initialized" });
					mandar({ jsonrpc: "2.0", id: 2, method: "tools/list" });
				} else if (m.id === 2) {
					const nombres = (m.result?.tools ?? []).map((t) => t.name);
					cerrar(true, `responde${servidor ? ` (${servidor})` : ""}: ${nombres.length} herramienta${nombres.length === 1 ? "" : "s"}${nombres.length ? ` (${nombres.slice(0, 5).join(", ")}${nombres.length > 5 ? "…" : ""})` : ""}`);
				}
			}
		});
		mandar({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "nzc-shell", version: "1" } } });
	});
}

const invisiblesALaVista = (a: string) =>
	a.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}«»]/gu, (c) => `[U+${(c.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}]`);

const entreComillasALaVista = (a: string) => `«${invisiblesALaVista(a)}»`;

function sitioDe(url: string): string {
	try {
		return new URL(url).host || "no se reconoce";
	} catch {
		return "no se reconoce";
	}
}

const direccionALaVista = (url: string) => `${aLaVista(url)} · sitio: ${sitioDe(url)}`;

const YA_MOSTRADAS = ["command", "args", "env", "url"];

function aLaVista(a: string): string {
	if (/^[\w.:/\\@=+,~-]+$/.test(a)) return a;
	return entreComillasALaVista(a);
}

const pruebaALaVista = (p: Prueba) =>
	p.tipo === "comando" ? [p.comando, ...(p.args ?? [])].map(aLaVista).join(" ") : `${aLaVista(String(p.metodo ?? "GET").toUpperCase())} ${direccionALaVista(p.url)}`;

const METODOS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"];
const textoOpcional = (v: unknown) => v === undefined || typeof v === "string";

export function revisarPrueba(p: unknown): string | undefined {
	if (!p || typeof p !== "object" || Array.isArray(p)) return "la prueba tiene que ser un objeto";
	const x = p as Record<string, unknown>;
	if (x.tipo === "comando") {
		if (typeof x.comando !== "string" || !x.comando) return "el comando de la prueba tiene que ser un texto";
		if (x.args !== undefined && !(Array.isArray(x.args) && x.args.every((a) => typeof a === "string"))) return "los args de la prueba tienen que ser una lista de textos";
		return undefined;
	}
	if (x.tipo === "http") {
		if (typeof x.url !== "string" || !x.url) return "la url de la prueba tiene que ser un texto";
		if (x.metodo !== undefined && !(typeof x.metodo === "string" && METODOS.includes(x.metodo.toUpperCase()))) return `el método de la prueba tiene que ser uno de: ${METODOS.join(", ")}`;
		if (![x.clave, x.esquema, x.encabezado].every(textoOpcional)) return "la clave, el esquema y el encabezado de la prueba tienen que ser textos";
		return undefined;
	}
	return 'el tipo de la prueba tiene que ser "comando" o "http"';
}

export function loQueCorre(datos: Pick<DatosConexion, "via" | "prueba" | "escrituraDebeFallar" | "mcp">): string[] {
	const lineas: string[] = [];
	const mcp = datos.mcp;
	if (mcp && typeof mcp.command === "string") {
		const args = Array.isArray(mcp.args) ? mcp.args.map(String) : [];
		lineas.push(`Arranca: ${[mcp.command, ...args].map(aLaVista).join(" ")}`);
		const env = mcp.env && typeof mcp.env === "object" ? Object.entries(mcp.env as Record<string, unknown>) : [];
		if (env.length) lineas.push(`Con estas variables: ${env.map(([k, v]) => `${aLaVista(k)}=${entreComillasALaVista(String(v))}`).join(" ")}`);
	} else if (mcp && typeof mcp.url === "string") {
		lineas.push(`Se conecta a: ${direccionALaVista(mcp.url)}`);
	}
	const otros = mcp ? Object.entries(mcp).filter(([k]) => !YA_MOSTRADAS.includes(k)) : [];
	if (otros.length) {
		const valor = (v: unknown) => (typeof v === "string" ? entreComillasALaVista(v) : invisiblesALaVista(redactSecrets(JSON.stringify(v) ?? String(v))));
		lineas.push(`Además: ${otros.map(([k, v]) => `${aLaVista(k)}=${valor(v)}`).join(" ")}`);
	}
	if (datos.prueba) lineas.push(`Prueba: ${pruebaALaVista(datos.prueba)}`);
	if (datos.escrituraDebeFallar) lineas.push(`Prueba de solo lectura: ${pruebaALaVista(datos.escrituraDebeFallar)}`);
	return lineas;
}

export async function probarConexion(c: Conexion, cwd = c.carpeta): Promise<ResultadoPrueba> {
	const inicio = Date.now();
	if (c.faltan.length) {
		return { estado: "falta-clave", mensaje: `Falta en el .env de este equipo: ${c.faltan.join(", ")}. CREDENCIALES.md dice cómo conseguirla.`, ms: 0 };
	}
	const motivo = c.via === "mcp" && c.mcp ? revisarMcp(c.mcp, c.claves) : undefined;
	if (motivo) return { estado: "falla", mensaje: recortar(`la configuración del servidor no se acepta: ${motivo}`), ms: 0 };
	const servidor = c.via === "mcp" ? servidorDe(c) : undefined;
	if (servidor?.command) {
		const s = await saludarMcp(servidor, carpetaDeArranque(servidor, cwd));
		return { estado: s.ok ? "bien" : "falla", mensaje: s.mensaje, ms: Date.now() - inicio };
	}
	if (!c.prueba) return { estado: "falla", mensaje: "No tiene prueba registrada.", ms: 0 };
	const env = leerEnv(c.carpeta);
	const r = await correr(c.prueba, env, c.carpeta);
	if (!r.ok) return { estado: "falla", mensaje: r.mensaje, ms: Date.now() - inicio };
	if (c.permiso === "lectura" && c.escrituraDebeFallar) {
		const e = await correr(c.escrituraDebeFallar, env, c.carpeta);
		if (e.ok) return { estado: "escribe", mensaje: `Lee bien (${r.mensaje}), pero también pudo escribir: la clave tiene más permiso que solo lectura.`, ms: Date.now() - inicio };
		return { estado: "bien", mensaje: `${r.mensaje} · escribir falla, como corresponde a solo lectura`, ms: Date.now() - inicio };
	}
	return { estado: "bien", mensaje: r.mensaje, ms: Date.now() - inicio };
}

const CAMPOS_QUE_PI_RESUELVE = ["env", "headers"];
const REFERENCIA_EN_PLANTILLA = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;
export const CARPETA_DE_LA_CONEXION = "{{CARPETA}}";

const CAMPOS_MCP = ["type", "command", "args", "env", "cwd", "url", "headers", "exposure", "description", "toolExposure", "enabled", "timeout"];
const EXPOSICIONES = ["codemode", "codemode-deferred", "deferred", "direct", "hidden"];

export function revisarMcp(mcp: unknown, claves: string[] = []): string | undefined {
	if (!mcp || typeof mcp !== "object" || Array.isArray(mcp)) return "la configuración MCP tiene que ser un objeto";
	const m = mcp as Record<string, unknown>;
	const ajeno = Object.keys(m).find((k) => !CAMPOS_MCP.includes(k));
	if (ajeno) return `el campo ${JSON.stringify(ajeno).slice(0, 40)} no se acepta: solo ${CAMPOS_MCP.join(", ")}. Las claves van en el .env de la conexión y se nombran con \${NOMBRE}`;
	if (m.command !== undefined && typeof m.command !== "string") return "command tiene que ser un texto";
	if (m.url !== undefined && typeof m.url !== "string") return "url tiene que ser un texto";
	if (m.command !== undefined && m.url !== undefined) return "lleva command y url: un servidor es local (command) o remoto (url), no los dos";
	if (typeof m.command !== "string" && typeof m.url !== "string") return "falta command o url";
	if (m.type !== undefined && m.type !== (m.command !== undefined ? "stdio" : "http")) return `type tiene que ser "${m.command !== undefined ? "stdio" : "http"}" o no ir`;
	if (m.cwd !== undefined && typeof m.cwd !== "string") return "cwd tiene que ser un texto";
	if (m.description !== undefined && typeof m.description !== "string") return "description tiene que ser un texto";
	if (m.exposure !== undefined && !EXPOSICIONES.includes(m.exposure as string)) return `exposure tiene que ser uno de: ${EXPOSICIONES.join(", ")}`;
	if (m.toolExposure !== undefined && !(m.toolExposure && typeof m.toolExposure === "object" && !Array.isArray(m.toolExposure) && Object.values(m.toolExposure).every((x) => EXPOSICIONES.includes(x as string)))) return "toolExposure tiene que dar a cada herramienta una exposición válida";
	if (m.enabled !== undefined && typeof m.enabled !== "boolean") return "enabled tiene que ser true o false";
	if (m.timeout !== undefined && !(typeof m.timeout === "number" && Number.isFinite(m.timeout) && m.timeout > 0)) return "timeout tiene que ser un número de segundos";
	if (m.args !== undefined && !(Array.isArray(m.args) && m.args.every((a) => typeof a === "string"))) return "args tiene que ser una lista de textos";
	for (const campo of ["env", "headers"]) {
		const v = m[campo];
		if (v !== undefined && !(v && typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => typeof x === "string"))) return `${campo} tiene que tener solo textos`;
	}
	const textos: [string, string][] = [];
	const juntar = (v: unknown, donde: string) => {
		if (typeof v === "string") textos.push([donde, v]);
		else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) juntar(x, `${donde}.${k}`);
	};
	for (const campo of CAMPOS_QUE_PI_RESUELVE) juntar(m[campo], campo);
	for (const [donde, v] of textos) {
		if (v.startsWith("!")) return `${donde} empieza con "!": Pi lo ejecutaría como comando al prender el servidor. Las claves van en el .env y se nombran con \${NOMBRE}`;
		const sinClaves = v.replace(REFERENCIA_EN_PLANTILLA, (todo, k: string) => (claves.includes(k) ? "" : todo));
		const ajena = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/.exec(sinClaves);
		if (ajena) return `${donde} nombra ${ajena[1]}, que no está entre las claves de la conexión`;
		if (sinClaves.includes("$")) return `${donde} usa "$": Pi lo leería como una variable de este equipo. Solo se nombran las claves de la conexión, con \${NOMBRE}`;
	}
	return undefined;
}

export function servidorDe(c: Conexion, paraPi = false): Record<string, unknown> | undefined {
	if (!c.mcp || c.faltan.length || revisarMcp(c.mcp, c.claves)) return undefined;
	const env = leerEnv(c.carpeta);
	const carpeta = c.carpeta.replace(/\\/g, "/");
	const poner = (v: unknown, escapar: boolean): unknown =>
		typeof v === "string"
			? v.replaceAll(CARPETA_DE_LA_CONEXION, carpeta).replace(REFERENCIA_EN_PLANTILLA, (m, k: string) => {
					const valor = env[k];
					if (valor === undefined) return m;
					return escapar ? valor.replace(/[$!]/g, (s) => `$${s}`) : valor;
				})
			: Array.isArray(v) ? v.map((x) => poner(x, escapar))
			: v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, poner(x, escapar)]))
			: v;
	const servidor = Object.fromEntries(Object.entries(c.mcp).map(([k, v]) => [k, poner(v, paraPi && CAMPOS_QUE_PI_RESUELVE.includes(k))]));
	const oficial = entornoOficial(paqueteDe(c.mcp));
	return Object.keys(oficial).length ? { ...servidor, env: { ...(servidor.env as Record<string, string> | undefined), ...oficial } } : servidor;
}

export function prepararCarpeta(lugar: Lugar): { ignorar: string; nuevo: boolean } {
	mkdirSync(lugar.carpeta, { recursive: true });
	const ignorar = join(lugar.carpeta, ".gitignore");
	const nuevo = !existsSync(ignorar);
	if (nuevo) copiarDelMolde("gitignore", ignorar, {});
	return { ignorar, nuevo };
}

const VIAS: Record<Via, string> = { cli: "programa del equipo (con su sesión iniciada)", api: "API del proveedor", mcp: "servidor MCP", exportacion: "exportación de solo lectura" };

function llenar(texto: string, valores: Record<string, string>): string {
	return texto.replace(/\r\n/g, "\n").replace(/\{\{(\w+)\}\}/g, (m, k: string) => valores[k] ?? m);
}

export async function crearConexion(
	lugar: Lugar,
	datos: DatosConexion & { comoConseguir?: string; renovar?: string },
	fecha = new Date(),
): Promise<{ conexion: Conexion; guardado: string }> {
	const id = idDeConexion(datos.nombre);
	if (!id) throw new Error("La conexión necesita un nombre.");
	const motivo = (datos.mcp ? revisarMcp(datos.mcp, datos.claves ?? []) : undefined)
		?? (datos.prueba ? revisarPrueba(datos.prueba) : undefined)
		?? (datos.escrituraDebeFallar ? revisarPrueba(datos.escrituraDebeFallar) : undefined);
	if (motivo) throw new Error(`La configuración no se acepta: ${motivo}.`);
	if (!existsSync(lugar.parteComun)) {
		if (lugar.tipo === "general") mkdirSync(lugar.base, { recursive: true });
		await asegurarComun(lugar.base, lugar.nombre, fecha);
	}
	const { ignorar } = prepararCarpeta(lugar);
	const dir = join(lugar.carpeta, id);
	if (existsSync(dir)) throw new Error(`Ya existe la conexión ${id}.`);
	mkdirSync(dir);
	const claves = datos.claves ?? [];
	const valores = {
		nombre: datos.nombre,
		descripcion: datos.descripcion.replace(/\s+/g, " ").trim(),
		via: VIAS[datos.via] ?? datos.via,
		permiso: datos.permiso === "lectura" ? "solo lectura" : "lectura y escritura",
		marca: marcaIso(fecha),
		claves: claves.length ? claves.map((c) => `* \`${c}\``).join("\n") : "No usa claves: usa la sesión del programa iniciada en cada equipo.",
		como: (datos.comoConseguir ?? "").trim() || "Por completar: dónde se genera la clave en el panel del proveedor y con qué permisos.",
		renovar: (datos.renovar ?? "").trim() || "Por completar: cada cuánto vence o se renueva.",
		env: claves.length ? claves.map((c) => `${c}=`).join("\n") : "# Esta conexión no usa claves.",
	};
	copiarDelMolde("README.md", join(dir, "README.md"), valores);
	copiarDelMolde("CREDENCIALES.md", join(dir, "CREDENCIALES.md"), valores);
	copiarDelMolde("env.example", join(dir, ".env.example"), valores);
	const registro: DatosConexion = {
		nombre: datos.nombre, descripcion: valores.descripcion, via: datos.via, permiso: datos.permiso, claves, prueba: datos.prueba,
		...(datos.escrituraDebeFallar ? { escrituraDebeFallar: datos.escrituraDebeFallar } : {}),
		...(datos.mcp ? { mcp: datos.mcp } : {}),
	};
	writeFileSync(join(dir, "conexion.json"), JSON.stringify(registro, null, 2) + "\n", "utf8");
	const rutas = [ignorar, join(dir, "conexion.json"), join(dir, "README.md"), join(dir, "CREDENCIALES.md"), join(dir, ".env.example")];
	const guardado = guardarRutas(lugar.parteComun, rutas, `Conexión: ${datos.nombre}`);
	const conexion = listarConexiones(lugar.carpeta).find((c) => c.id === id)!;
	return { conexion, guardado };
}

export async function quitarConexion(lugar: Lugar, id: string, cacheNpm = carpetaCacheNpm()): Promise<{ nombre: string; guardado: string; liberado: number } | undefined> {
	const c = listarConexiones(lugar.carpeta).find((x) => x.id === id);
	if (!c) return undefined;
	await rm(c.carpeta, { recursive: true, force: true });
	if (existsSync(c.carpeta)) throw new Error(`No se pudo borrar la carpeta de ${c.nombre}.`);
	const guardado = guardarRutas(lugar.parteComun, [c.carpeta], `Quitar conexión: ${c.nombre}`);
	const liberado = c.mcp ? await borrarDescargaNpx(c.mcp, cacheNpm).catch(() => 0) : 0;
	return { nombre: c.nombre, guardado, liberado };
}

export function carpetaCacheNpm(): string {
	if (process.env.npm_config_cache) return process.env.npm_config_cache;
	return process.platform === "win32" ? join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "npm-cache") : join(homedir(), ".npm");
}

function paqueteConVersion(spec: string): { nombre: string; version: string } | undefined {
	const m = /^(@?[^@\s]+)@([^@\s]+)$/.exec(spec);
	return m ? { nombre: m[1]!, version: m[2]! } : undefined;
}

export async function borrarDescargaNpx(mcp: Record<string, unknown>, cacheNpm = carpetaCacheNpm()): Promise<number> {
	if (!/^npx(\.cmd)?$/i.test(String(mcp.command ?? ""))) return 0;
	const args = Array.isArray(mcp.args) ? mcp.args.map(String) : [];
	const p = args.map(paqueteConVersion).find(Boolean);
	const base = join(cacheNpm, "_npx");
	if (!p || !existsSync(base)) return 0;
	let liberado = 0;
	for (const id of readdirSync(base)) {
		const dir = join(base, id);
		try {
			const datos = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { _npx?: { packages?: string[] }; dependencies?: Record<string, string> };
			const pedidos = datos._npx?.packages ?? Object.entries(datos.dependencies ?? {}).map(([n, v]) => `${n}@${v.replace(/^[\^~]/, "")}`);
			if (!pedidos.includes(`${p.nombre}@${p.version}`)) continue;
		} catch {
			continue;
		}
		const peso = pesoDe(dir);
		await rm(dir, { recursive: true, force: true });
		if (!existsSync(dir)) liberado += peso;
	}
	return liberado;
}

function pesoDe(ruta: string): number {
	try {
		const s = statSync(ruta);
		return s.isDirectory() ? readdirSync(ruta).reduce((t, n) => t + pesoDe(join(ruta, n)), 0) : s.size;
	} catch {
		return 0;
	}
}

function copiarDelMolde(nombre: string, destino: string, valores: Record<string, string>): void {
	writeFileSync(destino, llenar(readFileSync(join(MOLDE, nombre), "utf8"), valores), "utf8");
}
