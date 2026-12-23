import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { paquetesDe } from "./paquetes.ts";

export type Nivel = "bloqueo" | "devolver" | "siempre" | "preguntar";
export type Hallazgo = { nivel: Nivel; clave: string; que: string; destinos?: string[] };
export type Analisis = { hallazgos: Hallazgo[]; commits: { todo: boolean }[] };

const ORDEN: Record<Nivel, number> = { preguntar: 1, siempre: 2, devolver: 3, bloqueo: 4 };
export const peor = (hs: Hallazgo[]): Nivel | undefined =>
	hs.reduce<Nivel | undefined>((a, h) => (!a || ORDEN[h.nivel] > ORDEN[a] ? h.nivel : a), undefined);

type Palabra = { texto: string; comillas: boolean };
type Segmento = { palabras: Palabra[]; datos: string[]; destinos: string[]; salidas: string[] };
type Partes = { segmentos: Segmento[]; anidados: string[] };

function sustituciones(texto: string, anidados: string[]): void {
	for (let i = 0; i < texto.length; i++) {
		if (texto[i] === "`") {
			const fin = texto.indexOf("`", i + 1);
			if (fin < 0) return;
			anidados.push(texto.slice(i + 1, fin));
			i = fin;
		} else if (texto[i] === "$" && texto[i + 1] === "(") {
			let nivel = 0;
			let j = i + 1;
			for (; j < texto.length; j++) {
				if (texto[j] === "(") nivel++;
				else if (texto[j] === ")" && --nivel === 0) break;
			}
			anidados.push(texto.slice(i + 2, j));
			i = j;
		}
	}
}

function cierreDeSustitucion(src: string, abre: number): number | undefined {
	let nivel = 0;
	for (let j = abre; j < src.length; j++) {
		const c = src[j];
		if (c === "\\") j++;
		else if (c === "'") {
			j = src.indexOf("'", j + 1);
			if (j < 0) return undefined;
		} else if (c === '"') {
			for (j++; j < src.length && src[j] !== '"'; j++) if (src[j] === "\\") j++;
			if (j >= src.length) return undefined;
		} else if (c === "(") nivel++;
		else if (c === ")" && --nivel === 0) return /(^|[\s;&|(])case\s/.test(src.slice(abre + 1, j)) ? undefined : j;
	}
	return undefined;
}

function partir(src: string): Partes {
	const segmentos: Segmento[] = [];
	const anidados: string[] = [];
	let actual: Segmento = { palabras: [], datos: [], destinos: [], salidas: [] };
	let palabra: Palabra | null = null;
	const pendientes: string[] = [];
	let saltarDestino = false;
	let esSalida = false;
	const cerrarPalabra = () => {
		if (palabra) {
			if (saltarDestino) {
				saltarDestino = false;
				actual.destinos.push(palabra.texto);
				if (esSalida) actual.salidas.push(palabra.texto);
			}
			else actual.palabras.push(palabra);
		}
		palabra = null;
	};
	const cerrarSegmento = () => {
		cerrarPalabra();
		if (actual.palabras.length || actual.datos.length || actual.destinos.length || actual.salidas.length) segmentos.push(actual);
		actual = { palabras: [], datos: [], destinos: [], salidas: [] };
	};
	const sumar = (t: string, comillas = false) => {
		palabra ??= { texto: "", comillas: false };
		palabra.texto += t;
		palabra.comillas ||= comillas;
	};
	let i = 0;
	while (i < src.length) {
		const c = src[i]!;
		if (c === "\\" && i + 1 < src.length) {
			if (src[i + 1] === "\n") { i += 2; continue; }
			sumar(src[i + 1]!); i += 2; continue;
		}
		if (c === "'") {
			const fin = src.indexOf("'", i + 1);
			const hasta = fin < 0 ? src.length : fin;
			sumar(src.slice(i + 1, hasta), true);
			i = hasta + 1;
			continue;
		}
		if (c === '"') {
			let j = i + 1;
			let t = "";
			while (j < src.length && src[j] !== '"') {
				if (src[j] === "$" && src[j + 1] === "(") {
					const cierre = cierreDeSustitucion(src, j + 1);
					if (cierre !== undefined) {
						anidados.push(src.slice(j + 2, cierre));
						t += src.slice(j, cierre + 1);
						j = cierre + 1;
						continue;
					}
				}
				if (src[j] === "\\" && j + 1 < src.length) { t += src[j + 1]; j += 2; } else t += src[j++];
			}
			sustituciones(t, anidados);
			sumar(t, true);
			i = j + 1;
			continue;
		}
		if (c === "#" && !palabra) { while (i < src.length && src[i] !== "\n") i++; continue; }
		if (c === "\n") {
			const seg = actual;
			cerrarSegmento();
			i++;
			while (pendientes.length) {
				const delim = pendientes.shift()!;
				const lineas: string[] = [];
				for (;;) {
					const nl = src.indexOf("\n", i);
					const linea = src.slice(i, nl < 0 ? src.length : nl);
					i = nl < 0 ? src.length : nl + 1;
					if (linea.replace(/^\t+/, "") === delim) break;
					lineas.push(linea);
					if (nl < 0) break;
				}
				seg.datos.push(lineas.join("\n"));
				if (!segmentos.includes(seg)) segmentos.push(seg);
			}
			continue;
		}
		if (c === " " || c === "\t" || c === "\r") { cerrarPalabra(); i++; continue; }
		if (c === "<" && src[i + 1] === "<" && src[i + 2] !== "<") {
			cerrarPalabra(); i += 2;
			if (src[i] === "-") i++;
			while (src[i] === " " || src[i] === "\t") i++;
			let delim = "";
			while (i < src.length && !/[\s;&|<>()]/.test(src[i]!)) { if (!"'\"\\".includes(src[i]!)) delim += src[i]; i++; }
			pendientes.push(delim);
			continue;
		}
		if (c === ">" || c === "<") {
			cerrarPalabra(); i++;
			esSalida = c === ">" || src[i] === ">";
			if (src[i] === ">" || src[i] === "<" || src[i] === "|") i++;
			if (src[i] === "(") { saltarDestino = false; actual.salidas.push(`${c}(`); continue; }
			if (src[i] === "&") {
				i++;
				let j = i;
				while (j < src.length && !/[\s;&|<>()]/.test(src[j]!)) j++;
				if (/^([0-9]+-?|-)$/.test(src.slice(i, j))) { i = j; continue; }
			}
			saltarDestino = true;
			continue;
		}
		const finDeSustitucion = c === "$" && src[i + 1] === "(" ? cierreDeSustitucion(src, i + 1) : undefined;
		if (finDeSustitucion !== undefined) {
			anidados.push(src.slice(i + 2, finDeSustitucion));
			sumar(src.slice(i, finDeSustitucion + 1));
			i = finDeSustitucion + 1;
			continue;
		}
		if (c === "`") {
			const fin = src.indexOf("`", i + 1);
			const hasta = fin < 0 ? src.length : fin;
			anidados.push(src.slice(i + 1, hasta));
			sumar(src.slice(i, hasta + 1));
			i = hasta + 1;
			continue;
		}
		if (c === ";" || c === "|" || c === "&" || c === "(" || c === ")") {
			if (c === "&" && src[i + 1] === ">") { cerrarPalabra(); i += 2; if (src[i] === ">") i++; saltarDestino = true; esSalida = true; continue; }
			cerrarSegmento();
			i += src[i + 1] === c || (c === "|" && src[i + 1] === "&") ? 2 : 1;
			continue;
		}
		sumar(c); i++;
	}
	cerrarSegmento();
	return { segmentos, anidados };
}

const PLANTILLA_ENV = /^\.env\.(example|sample|template|dist|defaults)$/i;
const CARPETAS_SECRETAS = new Set([".ssh", ".aws", ".azure", ".gnupg", ".kube", "secrets", ".secrets", "keychains"]);
const ARCHIVOS_SECRETOS = new Set([".credentials.json", ".npmrc", ".netrc", ".pypirc", ".git-credentials", "credentials.db", "application_default_credentials.json"]);

const EMPIEZA_COMO_RUTA = /^["']?([a-zA-Z]:[\\/]|[\\/]|~|\.{1,2}[\\/])/;

export function esSecreto(texto: string): boolean {
	if (/[\r\n]/.test(texto) || (/\s/.test(texto) && !EMPIEZA_COMO_RUTA.test(texto))) return false;
	return esRutaSecreta(texto);
}

export function esRutaSecreta(ruta: string): boolean {
	const partes = ruta.replace(/\\/g, "/").replace(/^["']|["']$/g, "").split("/").filter((p) => p && p !== ".");
	const nombre = (partes.at(-1) ?? "").toLowerCase();
	if (!nombre) return false;
	if (partes.slice(0, -1).some((p) => CARPETAS_SECRETAS.has(p.toLowerCase()))) return !nombre.endsWith(".pub") && nombre !== "known_hosts";
	if (CARPETAS_SECRETAS.has(nombre)) return true;
	if (/^\.env($|\.)/.test(nombre)) return !PLANTILLA_ENV.test(nombre);
	if (/\.(pem|key|p12|pfx|jks|keystore|ppk|kdbx)$/.test(nombre)) return true;
	if (/^id_(rsa|dsa|ecdsa|ed25519)$/.test(nombre)) return true;
	if (ARCHIVOS_SECRETOS.has(nombre)) return true;
	if (["auth.json", "mcp-auth.json", "web-search.json"].includes(nombre) && (partes.at(-2) ?? "").toLowerCase() === "agent") return true;
	if (nombre === "config.json" && (partes.at(-2) ?? "").toLowerCase() === ".docker") return true;
	return false;
}

const SOLO_NOMBRES = new Set(["ls", "dir", "echo", "printf", "test", "[", "mkdir", "basename", "dirname", "which", "where", "get-childitem", "gci", "write-host", "write-output", "test-path"]);

function gitSoloNombres(nombre: string, args: string[]): boolean {
	if (nombre !== "git") return false;
	const accion = args.find((a) => !a.startsWith("-"));
	return accion === "check-ignore" || accion === "ls-files" || accion === "status" || (accion === "rm" && args.includes("--cached"));
}

const ABREN_ARCHIVOS = new Set(["cat", "tac", "bat", "type", "head", "tail", "less", "more", "nl", "od", "xxd", "strings", "base64", "wc", "sort", "uniq", "cut", "diff", "cmp", "comm", "paste", "md5sum", "sha256sum", "source", ".", "tee", "cp", "mv", "rm", "ln", "scp", "copy", "move", "del", "erase", "ren", "xcopy", "robocopy", "get-content", "gc", "set-content", "add-content", "copy-item", "cpi", "move-item", "mi", "remove-item", "ri", "rename-item", "get-filehash", "notepad", "code", "start", "invoke-item", "ii"]);
const BUSCAN_EN_ARCHIVOS = new Set(["grep", "egrep", "fgrep", "rg", "awk", "sed", "jq", "select-string", "sls", "findstr"]);

function secretosEn(palabras: string[], comando = ""): string[] {
	const buscan = BUSCAN_EN_ARCHIVOS.has(comando);
	const esClave = ABREN_ARCHIVOS.has(comando) || buscan ? (w: string) => esSecreto(w) || (!/[\r\n]/.test(w) && (!buscan || /[\\/]/.test(w)) && esRutaSecreta(w)) : esSecreto;
	return palabras.flatMap((w) => [w, ...(w.includes("=") ? [w.slice(w.indexOf("=") + 1)] : [])]).filter(esClave);
}
const hallazgoSecreto = (rutas: string[]): Hallazgo => ({
	nivel: "bloqueo",
	clave: "archivo de claves",
	que: "abrir o tocar un archivo de claves o secretos (" + [...new Set(rutas)].slice(0, 2).join(", ") + ")",
});

const LECTURA = new Set(["ls", "dir", "cat", "head", "tail", "less", "more", "grep", "rg", "egrep", "fgrep", "find", "fd", "pwd", "cd", "echo", "printf", "wc", "sort", "uniq", "cut", "tr", "diff", "file", "stat", "du", "df", "which", "where", "whoami", "hostname", "date", "printenv", "read", "tree", "jq", "basename", "dirname", "realpath", "readlink", "type", "true", "test", "[", "awk", "column", "nl", "od", "xxd", "md5sum", "sha256sum", "get-childitem", "get-content", "select-string", "test-path", "get-item", "get-location"]);
const GIT_LECTURA = new Set(["status", "log", "diff", "show", "rev-parse", "ls-files", "ls-tree", "blame", "describe", "shortlog", "grep", "check-ignore", "cat-file", "reflog", "merge-base", "name-rev", "whatchanged"]);

const ABREN = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "{"]);
const CIERRAN = new Set(["done", "fi", "}"]);

function segmentoSoloLee(ws: string[]): boolean {
	let k = 0;
	for (;;) {
		while (k < ws.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(ws[k]!)) k++;
		if (k < ws.length && ABREN.has(ws[k]!)) k++;
		else break;
	}
	if (ws[k] === "for" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(ws[k + 1] ?? "") && (ws.length === k + 2 || ws[k + 2] === "in")) return true;
	if (k < ws.length && ws.slice(k).every((w) => CIERRAN.has(w))) return true;
	const nombre = nombreDe(ws[k] ?? "");
	const args = ws.slice(k + 1);
	if (!nombre) return true;
	if (LECTURA.has(nombre)) return nombre !== "find" || !args.some((a) => ["-delete", "-exec", "-execdir", "-ok", "-fprint"].includes(a));
	if (nombre === "sed") return !args.some((a) => /^-[a-zA-Z]*i/.test(a) || a.startsWith("--in-place"));
	if (nombre === "git") {
		let i = 0;
		while (i < args.length && args[i]!.startsWith("-")) i += ["-C", "-c"].includes(args[i]!) ? 2 : 1;
		const sub = args[i];
		const resto = args.slice(i + 1);
		if (sub === "branch") return !resto.some((a) => /^-[a-zA-Z]*[dDmMcC]/.test(a) || ["--delete", "--move", "--copy"].includes(a)) && resto.every((a) => a.startsWith("-"));
		if (sub === "stash") return resto[0] === "list" || resto[0] === "show";
		if (sub === "remote") return resto.length === 0 || resto[0] === "-v" || resto[0] === "show";
		if (sub === "tag") return resto.length === 0 || resto[0] === "-l" || resto[0] === "--list";
		if (sub === "config") return resto.some((a) => a === "--get" || a === "--list" || a === "-l" || a === "--get-all");
		return GIT_LECTURA.has(sub ?? "");
	}
	if (nombre === "npm" || nombre === "pnpm" || nombre === "yarn")
		return ["ls", "list", "view", "info", "outdated", "why", "--version", "-v", "test", "t"].includes(args[0] ?? "") || (args[0] === "run" && /^(test|lint|typecheck|check)/.test(args[1] ?? ""));
	if (nombre === "npx" || nombre === "pnpx") return ["vitest", "jest", "eslint", "tsc", "prettier"].includes(args[0] ?? "") && !args.some((a) => ["--fix", "--write", "-w", "--watch", "-u", "--updateSnapshot"].includes(a)) && (args[0] !== "tsc" || args.includes("--noEmit"));
	if (["pytest", "ruff"].includes(nombre)) return !args.some((a) => a === "--fix");
	if ((nombre === "go" || nombre === "cargo") && args[0] === "test") return true;
	if (nombre === "node" && args[0] === "--test") return true;
	if (["node", "python", "python3", "py", "deno", "bun", "go", "java", "dotnet"].includes(nombre)) return args.length === 1 && /^(--version|-v|-V|version)$/.test(args[0]!);
	if (nombre === "curl") return !args.some((a) => /^-[a-zA-Z]*[XdFTOo]/.test(a) || ["--data", "--data-raw", "--form", "--upload-file", "--output", "--request", "--remote-name"].some((f) => a.startsWith(f)));
	return false;
}

export function soloLectura(comando: string): boolean {
	const { segmentos, anidados } = partir(comando);
	for (const seg of segmentos) {
		if (seg.salidas.some((d) => !/^\/dev\/null$|^nul$/i.test(d))) return false;
		if (!segmentoSoloLee(seg.palabras.map((p) => p.texto))) return false;
	}
	return anidados.every((a) => soloLectura(a));
}

const TRANSFORMA_BASH = /[$`*?[\]{}]/;

function contiene(carpeta: string, hijo: string): boolean {
	const rel = relative(carpeta, hijo);
	return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function dentroDeCarpeta(ruta: string, carpeta: string): boolean {
	if (TRANSFORMA_BASH.test(ruta)) return false;
	const normal = (r: string) => {
		const x = r.replace(/\\/g, "/");
		return process.platform === "win32" ? x.replace(/^\/([a-zA-Z])\//, "$1:/") : x;
	};
	const r = normal(ruta);
	if (!/^[a-zA-Z]:\//.test(r) && !r.startsWith("/")) return false;
	const [madre, destino] = [resolve(normal(carpeta)), resolve(r)];
	return contiene(madre, destino) && contiene(lugarReal(madre), lugarReal(destino));
}

const INTERPRETES = new Set(["node", "python", "python3", "py"]);

const PALABRA_DE_PRUEBA = /(^|[/._-])(tests?|specs?|pruebas?|verificaci[oó]n|verificar|comprobaci[oó]n|comprobar|checks?)([/._-]|$)/i;

function esPruebaDelProyecto(ruta: string): boolean {
	const r = ruta.replace(/\\/g, "/");
	return !TRANSFORMA_BASH.test(r) && !/^([a-zA-Z]:|\/|~|-)/.test(r) && !r.split("/").includes("..") && PALABRA_DE_PRUEBA.test(r);
}

const SE_EXPANDE = /[*?[\]{}$`~!]/;
const mismoArchivo = (a: string, b: string) => rutaDeLaConsola(a, "").replace(/\\/g, "/").toLowerCase() === b.replace(/\\/g, "/").toLowerCase();

function miraUnaPagina(ws: string[], programa: string, dentro: (ruta: string) => boolean): boolean {
	if (nombreDe(ws[0] ?? "") !== "node" || !ws[1] || !mismoArchivo(ws[1], programa) || ws.slice(2).some((a) => SE_EXPANDE.test(a))) return false;
	const sueltos: string[] = [];
	for (let i = 2; i < ws.length; i++) {
		if (ws[i] === "--tamano") i++;
		else if (ws[i] === "--salida") {
			if (!dentro(ws[++i] ?? "")) return false;
		} else if (ws[i]!.startsWith("-")) return false;
		else sueltos.push(ws[i]!);
	}
	return sueltos.length <= 2 && (!sueltos[1] || dentro(sueltos[1]));
}

export function soloMira(comando: string, programa: string): boolean {
	const { segmentos, anidados } = partir(comando);
	if (!segmentos.length || anidados.length) return false;
	return segmentos.every((seg) => {
		const ws = seg.palabras.map((p) => p.texto);
		return seg.salidas.every((d) => /^\/dev\/null$|^nul$/i.test(d)) && (segmentoSoloLee(ws) || miraUnaPagina(ws, programa, () => false));
	});
}

export function scriptEnTemporal(comando: string, temporal: string, scriptsDesde = temporal, programa = ""): boolean {
	if (!temporal.trim()) return false;
	const { segmentos, anidados } = partir(comando);
	if (!segmentos.length || !anidados.every((a) => soloLectura(a))) return false;
	return segmentos.every((seg) => {
		const ws = seg.palabras.map((p) => p.texto);
		if (!seg.salidas.every((d) => /^\/dev\/null$|^nul$/i.test(d) || dentroDeCarpeta(d, temporal))) return false;
		if (segmentoSoloLee(ws)) return true;
		const nombre = nombreDe(ws[0] ?? "");
		if (nombre === "mkdir") {
			const carpetas = ws.slice(1).filter((a) => !a.startsWith("-"));
			return carpetas.length > 0 && carpetas.every((a) => dentroDeCarpeta(a, temporal));
		}
		if (programa && miraUnaPagina(ws, programa, (r) => dentroDeCarpeta(r, temporal))) return true;
		return INTERPRETES.has(nombre) && ws.length >= 2 && (dentroDeCarpeta(ws[1]!, temporal) || dentroDeCarpeta(ws[1]!, scriptsDesde) || esPruebaDelProyecto(ws[1]!));
	});
}

export type PistasMcp = { readOnlyHint?: boolean; destructiveHint?: boolean };
const BORRAR = new Set(["delete", "del", "remove", "rm", "drop", "erase", "purge", "wipe", "destroy", "truncate", "clear", "reset", "overwrite", "borrar", "eliminar", "vaciar", "quitar"]);

const partesMcp = (nombre: string) => /^mcp__(.+?)__(.+)$/.exec(nombre)?.slice(1) as [string, string] | undefined;
export const descripcionMcp = (nombre: string) => {
	const p = partesMcp(nombre);
	return p ? `${p[1]} (del servidor MCP ${p[0]})` : nombre;
};

function textosDe(v: unknown, salida: string[] = [], nivel = 0): string[] {
	if (salida.length >= 300 || nivel > 6) return salida;
	if (typeof v === "string") salida.push(v);
	else if (Array.isArray(v)) for (const x of v) textosDe(x, salida, nivel + 1);
	else if (v && typeof v === "object") for (const x of Object.values(v)) textosDe(x, salida, nivel + 1);
	return salida;
}

export function analizarMcp(nombre: string, entrada: unknown, pistas?: PistasMcp): Hallazgo[] {
	const p = partesMcp(nombre);
	if (!p) return [];
	const [servidor, herramienta] = p;
	const hs: Hallazgo[] = [];
	const rutas = textosDe(entrada).flatMap((t) => [t, ...t.split(/[\s"'=,;]+/)]).filter(esSecreto);
	if (rutas.length) hs.push(hallazgoSecreto(rutas));
	const palabras = herramienta.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase().split(/[^a-z0-9]+/);
	if (!pistas?.readOnlyHint && (pistas?.destructiveHint === true || palabras.some((w) => BORRAR.has(w)))) {
		hs.push({ nivel: "preguntar", clave: `mcp ${servidor} ${herramienta}`, que: `usar "${herramienta}" del servidor MCP ${servidor}, que puede borrar o sobrescribir algo en ese programa` });
	}
	return hs;
}

const nombreDe = (p: string) => (p.split(/[\\/]/).at(-1) ?? p).toLowerCase().replace(/\.exe$/, "");

const ENVOLTORIOS = new Set(["sudo", "doas", "command", "builtin", "exec", "nohup", "time", "nice", "env", "xargs", "timeout", "stdbuf", "setsid", "ionice", "chrt", "parallel", "then", "do", "else", "!", "{"]);

function esRaiz(destino: string): boolean {
	const d = destino.replace(/\\/g, "/").replace(/\/+$/, "").replace(/\/\*$/, "");
	if (d === "" || d === "/" || d === "~" || d === "/*") return true;
	if (/^\$\{?(home|userprofile)\}?$/i.test(d) || /^\$env:(userprofile|homedrive|systemdrive)$/i.test(d)) return true;
	if (/^[a-z]:?$/i.test(d) && destino.includes(":")) return true;
	if (/^\/[a-z]$/i.test(d)) return true;
	if (/^[a-z]:\/?(windows|users|program files)?$/i.test(d)) return true;
	return false;
}
const esTodoAqui = (destino: string) => [".", "./", "..", "../", "*", "./*", ".*"].includes(destino.replace(/\\/g, "/"));

const sinSustituciones = (destino: string) =>
	destino
		.replace(/`[^`]*`?/g, "")
		.replace(/\$\([^)]*\)?/g, "")
		.replace(/\$$/, "");
const conYSin = (destinos: string[]) =>
	destinos.flatMap((d) => {
		const s = sinSustituciones(d);
		return s && s !== d ? [d, s] : [d];
	});

function borradoRecursivo(destinos: string[], noPreservar: boolean, clave: string, porEntrada = false): Hallazgo {
	if (noPreservar || conYSin(destinos).some(esRaiz)) return { nivel: "bloqueo", clave, que: "borrar el disco, una unidad o la carpeta personal completa" };
	if (conYSin(destinos).some(esTodoAqui)) return { nivel: "siempre", clave, que: "borrar todo lo que hay en la carpeta actual" };
	if (porEntrada) return { nivel: "siempre", clave, que: "borrar con todo su contenido lo que llega por la entrada" };
	if (!destinos.length) return { nivel: "siempre", clave, que: "borrar con todo su contenido algo que no se ve en el comando" };
	if (destinos.some((d) => /[`$]|%[^%\s]+%|%[%~]*[\w*]|![^!\s]+!/.test(d))) return { nivel: "siempre", clave, que: `borrar con todo su contenido algo que se decide al correr: ${destinos.slice(0, 3).join(", ")}` };
	const lista = destinos.slice(0, 3).join(", ") + (destinos.length > 3 ? "…" : "");
	return { nivel: "preguntar", clave, que: `borrar con todo su contenido: ${lista}`, destinos };
}

const OPCIONES_CON_VALOR: Record<string, Set<string>> = {
	sudo: new Set(["-u", "-g", "-a", "-c", "-C", "-D", "-p", "-r", "-t", "-U", "-T", "-R", "--user", "--group", "--auth-type", "--login-class", "--host", "--close-from", "--chdir", "--prompt", "--role", "--type", "--other-user", "--command-timeout", "--chroot"]),
	doas: new Set(["-u", "-C", "-a"]),
	nice: new Set(["-n", "--adjustment"]),
	env: new Set(["-u", "-C", "-S", "--unset", "--chdir", "--split-string"]),
	timeout: new Set(["-s", "-k", "--signal", "--kill-after"]),
	stdbuf: new Set(["-i", "-o", "-e", "--input", "--output", "--error"]),
	time: new Set(["-f", "-o", "--format", "--output-file"]),
	exec: new Set(["-a"]),
	xargs: new Set(["-a", "-d", "-E", "-I", "-L", "-n", "-P", "-s", "--arg-file", "--delimiter", "--max-args", "--max-procs", "--max-chars", "--process-slot-var"]),
	ionice: new Set(["-c", "-n", "-p", "-P", "-u", "--class", "--classdata", "--pid", "--pgid", "--uid"]),
	chrt: new Set(["-T", "-P", "-D", "-U", "-X", "--sched-runtime", "--sched-period", "--sched-deadline", "--clamp-min", "--clamp-max"]),
	parallel: new Set(["-B", "-C", "-D", "-E", "-H", "-I", "-J", "-L", "-N", "-P", "-S", "-U", "-W", "--_buf_cap", "--_buf_growth", "--_buf_start", "--_parset", "--_pipe_block", "-a", "--arg-file", "--arg-file-sep", "--arg-sep", "--argfile", "--argfilesep", "--argsep", "--basefile", "--basenameextensionreplace", "--basenamereplace", "--bf", "--bin", "--block", "--block-size", "--block-timeout", "--blocksize", "--blocktimeout", "--bner", "--bnr", "--bt", "--col-sep", "--colsep", "--combine-exec", "--combine-executable", "--combineexec", "--combineexecutable", "--compress-program", "--compressprogram", "--ctag-string", "--ctagstring", "-d", "--debug", "--decompress-program", "--decompressprogram", "--delay", "--delimiter", "--dirnamereplace", "--dnr", "--env", "--er", "--extensionreplace", "--filter", "--group-by", "--groupby", "--halt", "--halt-on-error", "--haltonerror", "--header", "--id", "-j", "--jl", "--joblog", "--jobs", "--limit", "--linkinputsource", "--load", "--match", "--max-args", "--max-chars", "--max-procs", "--max-replace-args", "--maxargs", "--maxchars", "--maxprocs", "--maxreplaceargs", "--memfree", "--memsuspend", "--milestone", "--min-version", "--minversion", "--ms", "-n", "--nice", "--parens", "--process-slot-var", "--processslotvar", "--profile", "--recend", "--recstart", "--res", "--result", "--results", "--retries", "--return", "--rpl", "--rsync-opts", "--rsyncopts", "-s", "--semaphore-name", "--semaphore-timeout", "--semaphorename", "--semaphoretimeout", "--seqreplace", "--shard", "--shell-completion", "--shellcompletion", "--slf", "--slotreplace", "--sql", "--sql-and-worker", "--sql-master", "--sql-worker", "--sqlandworker", "--sqlmaster", "--sqlworker", "--ssh", "--ssh-delay", "--sshdelay", "--sshlogin", "--sshloginfile", "--st", "--tag-string", "--tagstring", "--tempdir", "--template", "--term-seq", "--termseq", "--tf", "--timeout", "--tmpdir", "--tmpl", "--total", "--total-jobs", "--totaljobs", "--transfer-file", "--transfer-files", "--transferfile", "--transferfiles", "--trc", "--trim", "--use-compress-program", "--use-decompress-program", "--usecompressprogram", "--usedecompressprogram", "--wd", "--work-dir", "--workdir", "--xapplyinputsource"]),
};

const OPCIONES_CON_VALOR_OPTATIVO: Record<string, Map<string, "texto" | "numero">> = {
	parallel: new Map([
		["-e", "texto"],
		["--eof", "texto"],
		["-i", "texto"],
		["--replace", "texto"],
		["-l", "numero"],
		["--max-lines", "numero"],
		["--maxlines", "numero"],
	]),
};
const NUMERO_DE_PERL = /^[-+]?(?=\.?[0-9])[0-9_]*(\.[0-9_]*)?([eE][-+]?[0-9_]+)?$/;
const tomaOptativo = (tipo: "texto" | "numero", siguiente: string | undefined) =>
	siguiente !== undefined && (tipo === "numero" ? NUMERO_DE_PERL.test(siguiente) : siguiente === "-" || (siguiente !== "--" && !/^-./.test(siguiente)));

const SIN_VALOR_EXACTAS: Record<string, Set<string>> = {
	sudo: new Set(["--login"]),
	parallel: new Set(["--compress", "--ctag", "--group", "--link", "--semaphore", "--tag", "--transfer", "--xapply"]),
};

function opcionLarga(conValor: Iterable<string>, nombre: string, exactas: Set<string> | undefined): string | undefined {
	const todas = [...conValor];
	if (todas.includes(nombre)) return nombre;
	if (nombre.length < 3 || exactas?.has(nombre)) return undefined;
	return todas.find((o) => o.startsWith("--") && o.startsWith(nombre));
}

const hostDeSudo = (envoltorio: string, op: string, siguiente: string | undefined) =>
	envoltorio === "sudo" && op === "-h" && siguiente !== undefined && !siguiente.startsWith("-") && !/^[^/=][^=]*=/.test(siguiente);

function opcionDeEnvoltorio(envoltorio: string, op: string, siguiente: string | undefined): { palabras: number; opcion?: string; valor?: string } {
	const conValor = OPCIONES_CON_VALOR[envoltorio];
	if (!conValor) return { palabras: 1 };
	const optativas = OPCIONES_CON_VALOR_OPTATIVO[envoltorio];
	const separado = (opcion: string) => {
		const tipo = optativas?.get(opcion);
		return !tipo || tomaOptativo(tipo, siguiente) ? { palabras: 2, opcion, valor: siguiente } : { palabras: 1, opcion };
	};
	if (op.startsWith("--")) {
		const igual = op.indexOf("=");
		const opcion = opcionLarga([...conValor, ...(optativas?.keys() ?? [])], igual > 0 ? op.slice(0, igual) : op, SIN_VALOR_EXACTAS[envoltorio]);
		if (!opcion) return { palabras: 1 };
		return igual > 0 ? { palabras: 1, opcion, valor: op.slice(igual + 1) } : separado(opcion);
	}
	for (let i = 1; i < op.length; i++) {
		const opcion = `-${op[i]}`;
		if (!conValor.has(opcion) && !optativas?.has(opcion)) continue;
		const resto = op.slice(i + 1);
		return resto ? { palabras: 1, opcion, valor: resto } : separado(opcion);
	}
	return { palabras: 1 };
}

function despuesDeLasOpciones(envoltorio: string, ws: string[], k: number, alValor?: (opcion: string, valor: string) => void): number {
	while (ws[k] && (ws[k]!.startsWith("-") || (envoltorio === "env" && /^[A-Za-z_]\w*=/.test(ws[k]!)))) {
		if (hostDeSudo(envoltorio, ws[k]!, ws[k + 1])) { k += 2; continue; }
		const leida = opcionDeEnvoltorio(envoltorio, ws[k]!, ws[k + 1]);
		if (leida.opcion && leida.valor !== undefined) alValor?.(leida.opcion, leida.valor);
		k += leida.palabras;
	}
	if ((envoltorio === "timeout" || envoltorio === "chrt") && ws[k]) k++;
	return k;
}

function sql(texto: string): Hallazgo[] {
	const hs: Hallazgo[] = [];
	for (const s of texto.split(";")) {
		const t = s.replace(/--[^\n]*/g, " ").replace(/\s+/g, " ").trim();
		if (/^drop\s+(database|schema)\b/i.test(t)) hs.push({ nivel: "siempre", clave: "sql drop database", que: "borrar una base de datos o un esquema completo" });
		else if (/^drop\s+(table|view|materialized\s+view|index|sequence|type|function)\b/i.test(t)) hs.push({ nivel: "preguntar", clave: "sql drop", que: "borrar una tabla u otro objeto de la base de datos" });
		else if (/^truncate\b/i.test(t)) hs.push({ nivel: "preguntar", clave: "sql truncate", que: "vaciar una tabla completa" });
		else if (/^delete\s+from\b/i.test(t) && !/\bwhere\b/i.test(t)) hs.push({ nivel: "preguntar", clave: "sql delete sin where", que: "borrar todas las filas de una tabla" });
		else if (/^alter\s+table\b.*\bdrop\s+(column\b|constraint\b|\w+\s*$)/i.test(t)) hs.push({ nivel: "preguntar", clave: "sql alter drop", que: "quitar una columna de una tabla" });
	}
	return hs;
}

const CONSOLAS_SQL = new Set(["psql", "mysql", "mariadb", "sqlite3", "sqlcmd", "duckdb"]);

const CONFIG_CON_VALOR = new Set(["--type", "--default", "--comment", "--value", "--file", "-f", "--blob", "--url"]);
const CONFIG_LEE = new Set(["get", "--get", "--get-all", "--show-origin", "--show-scope", "--global", "--local", "--system", "--worktree", "--includes"]);
const CONFIG_ESCRIBE = new Set(["--add", "--unset", "--unset-all", "--replace-all", "--rename-section", "--remove-section", "--edit", "-e"]);

function configEscribe(resto: string[]): boolean {
	const sub = resto[0] ?? "";
	if (sub === "get" || sub === "list") return false;
	if (["set", "unset", "rename-section", "remove-section", "edit"].includes(sub)) return true;
	if (resto.some((a) => CONFIG_ESCRIBE.has(a))) return true;
	if (resto.some((a) => a.startsWith("--get") || a === "--list" || a === "-l")) return false;
	return resto.filter((a, i) => !a.startsWith("-") && !CONFIG_CON_VALOR.has(resto[i - 1] ?? "")).length >= 2;
}

function configDelEquipoQueCambia(resto: string[]): "--global" | "--system" | undefined {
	const alcance = resto.find((a) => a === "--global" || a === "--system") as "--global" | "--system" | undefined;
	return alcance && configEscribe(resto) ? alcance : undefined;
}

function archivoDeGitConfig(args: string[]): string | undefined {
	let k = 0;
	let carpeta = "";
	while (k < args.length && args[k]!.startsWith("-")) {
		if (args[k] === "-C") carpeta = args[k + 1] ?? "";
		k += ["-C", "-c", "--git-dir", "--work-tree", "--namespace"].includes(args[k]!) ? 2 : 1;
	}
	if (args[k] !== "config") return undefined;
	const resto = args.slice(k + 1);
	const i = resto.findIndex((a) => a === "--file" || a === "-f" || a.startsWith("--file="));
	const archivo = i < 0 ? undefined : resto[i]!.startsWith("--file=") ? resto[i]!.slice(7) : resto[i + 1];
	if (!archivo || !configEscribe(resto)) return undefined;
	return carpeta && !isAbsolute(archivo) && !/^(~|\$)/.test(archivo) ? `${carpeta}/${archivo}` : archivo;
}

function git(args: string[]): { h?: Hallazgo; commit?: { todo: boolean } } {
	let k = 0;
	while (k < args.length && args[k]!.startsWith("-")) k += ["-C", "-c", "--git-dir", "--work-tree", "--namespace"].includes(args[k]!) ? 2 : 1;
	const accion = args[k];
	const resto = args.slice(k + 1);
	const tiene = (...fs: string[]) => resto.some((a) => fs.includes(a));
	const corta = (letra: string) => resto.some((a) => /^-[a-zA-Z]+$/.test(a) && a.includes(letra));
	const saltaHooks: Hallazgo = { nivel: "bloqueo", clave: "git sin hooks", que: "guardar o subir sin la revisión que impide subir claves" };
	if (args.slice(0, k).some((a, i, previos) => previos[i - 1] === "-c" && /^core\.hookspath=/i.test(a))) return { h: saltaHooks };
	if (accion === "config" && resto.some((a) => /^core\.hookspath$/i.test(a)) && resto.filter((a) => !CONFIG_LEE.has(a)).length !== 1) return { h: saltaHooks };
	if ((accion === "commit" || accion === "push" || accion === "merge") && tiene("--no-verify")) return { h: saltaHooks, commit: accion === "commit" ? { todo: corta("a") || tiene("--all") } : undefined };
	if (accion === "commit" && corta("n")) return { h: saltaHooks, commit: { todo: corta("a") || tiene("--all") } };
	switch (accion) {
		case "reset":
			return tiene("--hard") ? { h: { nivel: "siempre", clave: "git reset --hard", que: "descartar todos los cambios sin guardar de git" } } : {};
		case "clean":
			if (tiene("-n", "--dry-run")) return {};
			return corta("f") || tiene("--force") ? { h: { nivel: "siempre", clave: "git clean", que: "borrar los archivos que git no sigue" } } : {};
		case "push":
			if (tiene("-n", "--dry-run")) return {};
			if (tiene("--force", "--force-with-lease", "--mirror") || corta("f") || resto.some((a) => a.startsWith("--force") || /^\+/.test(a)))
				return { h: { nivel: "siempre", clave: "git push forzado", que: "reemplazar el historial del repositorio remoto" } };
			if (tiene("--delete") || corta("d") || resto.some((a) => /^:[^/]/.test(a)))
				return { h: { nivel: "preguntar", clave: "git push --delete", que: "borrar una rama en el repositorio remoto" } };
			return {};
		case "branch":
			return corta("D") || (tiene("--delete", "-d") && (tiene("--force") || corta("f")))
				? { h: { nivel: "preguntar", clave: "git branch -D", que: "borrar una rama aunque tenga cambios sin unir" } }
				: {};
		case "checkout":
			return tiene("-f", "--force", "--", ".")
				? { h: { nivel: "preguntar", clave: "git checkout descartando", que: "descartar cambios sin guardar de archivos" } }
				: {};
		case "restore":
			return tiene("--staged") && !tiene("--worktree", "-W")
				? {}
				: { h: { nivel: "preguntar", clave: "git restore", que: "descartar cambios sin guardar de archivos" } };
		case "stash":
			return resto[0] === "drop" || resto[0] === "clear"
				? { h: { nivel: "preguntar", clave: "git stash " + resto[0], que: "borrar cambios guardados aparte (stash)" } }
				: {};
		case "rebase":
			return { h: { nivel: "preguntar", clave: "git rebase", que: "reescribir el historial de la rama" } };
		case "filter-branch":
		case "filter-repo":
			return { h: { nivel: "siempre", clave: "git " + accion, que: "reescribir todo el historial del repositorio" } };
		case "commit":
			return { commit: { todo: corta("a") || tiene("--all") } };
		case "config": {
			const alcance = configDelEquipoQueCambia(resto);
			if (!alcance) return {};
			const de = alcance === "--global" ? "de todos tus proyectos" : "de todos los usuarios del equipo";
			return { h: { nivel: "siempre", clave: "git config " + alcance, que: `cambiar la configuración de Git ${de}, fuera de este proyecto` } };
		}
		default:
			return {};
	}
}

function docker(args: string[]): Hallazgo | undefined {
	const t = args.join(" ");
	if (/^(compose\s+.*)?down\b.*(\s-v\b|--volumes\b)/.test(t) || /^compose\b.*\bdown\b.*(\s-v\b|--volumes\b)/.test(t))
		return { nivel: "preguntar", clave: "docker down -v", que: "apagar los contenedores y borrar sus volúmenes (los datos de la base de datos)" };
	if (/^volume\s+(rm|remove|prune)\b/.test(t)) return { nivel: "preguntar", clave: "docker volume rm", que: "borrar volúmenes de Docker (pueden tener datos de la base de datos)" };
	if (/^system\s+prune\b.*(--volumes|-a\b|--all\b)/.test(t)) return { nivel: "preguntar", clave: "docker system prune", que: "limpiar Docker borrando imágenes o volúmenes" };
	return undefined;
}

const esRecurse = (a: string) => /^-r(e(c(u(r(se?)?)?)?)?)?(:\S+)?$/i.test(a);

const BORRADO_EN_PS = "Remove-Item -Recurse";
const BORRAR_EN_POWERSHELL = ["remove-item", "rm", "ri", "del", "erase", "rd", "rmdir"];

function powershell(src: string, profundidad: number): Analisis {
	const salida: Analisis = { hallazgos: [], commits: [] };
	for (const sentencia of src.split(/[;|\n]|&&/)) {
		const ws = sentencia.trim().split(/\s+/);
		if (BORRAR_EN_POWERSHELL.includes(nombreDe(ws[0] ?? "")) && ws.slice(1).some(esRecurse) && sentencia.includes("("))
			salida.hallazgos.push({ nivel: "siempre", clave: BORRADO_EN_PS, que: "borrar con todo su contenido algo que PowerShell decide al correr (una expresión entre paréntesis)" });
	}
	const { segmentos, anidados } = partir(src.replace(/`/g, "\\"));
	for (const seg of segmentos) {
		const ws = seg.palabras.map((p) => p.texto);
		const nombre = nombreDe(ws[0] ?? "");
		const args = ws.slice(1);
		if (BORRAR_EN_POWERSHELL.includes(nombre) && args.some(esRecurse)) {
			const destinos = args.filter((a) => !a.startsWith("-"));
			salida.hallazgos.push(borradoRecursivo(destinos, false, BORRADO_EN_PS));
			if (destinos.some((d) => /^@\w/.test(d))) salida.hallazgos.push({ nivel: "siempre", clave: BORRADO_EN_PS, que: "borrar con todo su contenido algo que PowerShell decide al correr (splatting)" });
		} else if (["format-volume", "clear-disk", "initialize-disk", "remove-partition"].includes(nombre)) {
			salida.hallazgos.push({ nivel: "bloqueo", clave: nombre, que: "formatear o borrar un disco" });
		} else {
			sumarA(salida, revisarSegmento(seg, profundidad));
		}
	}
	for (const a of anidados) sumarA(salida, powershell(a, profundidad + 1));
	return salida;
}

function partesDeCmd(src: string): Set<string> {
	const partes = new Set(src.split(/&&|\|\||[&|]/));
	let comillas = false;
	let desde = 0;
	for (let i = 0; i < src.length; i++) {
		const c = src[i];
		if (c === '"') comillas = !comillas;
		else if (comillas) continue;
		else if (c === "^") i++;
		else if (c === "&" || c === "|") {
			partes.add(src.slice(desde, i));
			if (src[i + 1] === c) i++;
			desde = i + 1;
		}
	}
	partes.add(src.slice(desde));
	return partes;
}

function comandosDelIf(parte: string): string[] {
	let resto = parte.replace(/^if\s+/i, "");
	while (/^(\/i|not)\s+/i.test(resto)) resto = resto.replace(/^(\/i|not)\s+/i, "");
	const colas = new Set<string>();
	for (const letra of [String.raw`[^\s"]`, String.raw`[^\s"(]`]) {
		const palabra = `(?:"[^"]*"|${letra}+)`;
		const lado = `(?:"[^"]*"|${letra.replace("]", "=]")})*`;
		const formas = [
			new RegExp(`^(?:exist|errorlevel|defined|cmdextversion)\\s+${palabra}\\s*(.*)$`, "is"),
			new RegExp(`^${palabra}\\s+(?:equ|neq|lss|leq|gtr|geq)\\s+${palabra}\\s*(.*)$`, "is"),
			new RegExp(`^${lado}\\s*==\\s*${lado}\\s*(.*)$`, "s"),
		];
		for (const forma of formas) {
			const cola = forma.exec(resto)?.[1]?.trim();
			if (cola) colas.add(cola);
		}
	}
	if (!colas.size) {
		const palabras = resto.split(/\s+/);
		return palabras.map((_, i) => palabras.slice(i).join(" "));
	}
	return [...colas].flatMap((cola) => [cola, ...cola.split(/\)\s*else\b\s*|\s+else\s+/i)]);
}

function cmd(src: string, profundidad = 0): Analisis {
	const salida: Analisis = { hallazgos: [], commits: [] };
	const hs = salida.hallazgos;
	if (profundidad > 6) return salida;
	for (const bruta of partesDeCmd(src)) {
		const parte = bruta.trim().replace(/^[(@\s]+/, "").replace(/[)\s]+$/, "");
		const ws = parte.split(/\s+/);
		const nombre = nombreDe(ws[0] ?? "");
		const args = ws.slice(1);
		const sec = SOLO_NOMBRES.has(nombre) ? [] : secretosEn(args.map((a) => a.replace(/^\(+|\)+$/g, "")), nombre);
		if (sec.length) hs.push(hallazgoSecreto(sec));
		if (nombre === "if") {
			for (const comando of comandosDelIf(parte)) sumarA(salida, cmd(comando, profundidad + 1));
			continue;
		}
		if (nombre === "for") {
			const conjunto = /\sin\s*\(\s*(['`])(.*?)\1\s*\)/is.exec(parte);
			if (conjunto) sumarA(salida, cmd(conjunto[2]!, profundidad + 1));
			const cuerpo = /\)\s*do(?:\s+|(?=[(@]))(.*)$/is.exec(parte);
			if (cuerpo) sumarA(salida, cmd(cuerpo[1]!, profundidad + 1));
			continue;
		}
		if (["rd", "rmdir"].includes(nombre) && args.some((a) => /^\/s$/i.test(a))) hs.push(borradoRecursivo(args.filter((a) => !a.startsWith("/")), false, "rd /s"));
		else if (["del", "erase"].includes(nombre) && args.some((a) => /^\/s$/i.test(a))) hs.push(borradoRecursivo(args.filter((a) => !a.startsWith("/")), false, "del /s"));
		else if (nombre === "format" || nombre === "diskpart") hs.push({ nivel: "bloqueo", clave: nombre, que: "formatear o particionar un disco" });
		else {
			const comoCorre = parte.replace(/\^(.)/g, "$1");
			for (const forma of new Set([comoCorre, comoCorre.replace(/^"(.*)"$/s, "$1")])) sumarA(salida, analizar(forma, profundidad + 1));
		}
	}
	return salida;
}

function sumarA(a: Analisis, b: Analisis): void {
	a.hallazgos.push(...b.hallazgos);
	a.commits.push(...b.commits);
}

export const PAQUETE_DE_FUERA = "paquete de fuera";

export function yaInstalado(h: Hallazgo, cwd: string): boolean {
	if (h.nivel !== "devolver" || !h.destinos?.length) return false;
	return h.destinos.every((programa) => {
		if (!/^[\w.-]+$/.test(programa)) return false;
		for (let actual = resolve(cwd); ; actual = dirname(actual)) {
			if (existsSync(join(actual, "node_modules", ".bin", programa))) return true;
			if (dirname(actual) === actual) return false;
		}
	});
}

function revisarSegmento(seg: Segmento, profundidad: number): Analisis {
	const salida: Analisis = { hallazgos: [], commits: [] };
	const ws = seg.palabras;
	const secDestinos = secretosEn(seg.destinos, "cat");
	if (secDestinos.length) salida.hallazgos.push(hallazgoSecreto(secDestinos));
	let k = 0;
	let porEntrada = false;
	for (;;) {
		const w = ws[k];
		if (!w) return salida;
		if (!w.comillas && /^[A-Za-z_][A-Za-z0-9_]*=/.test(w.texto)) { k++; continue; }
		const n = nombreDe(w.texto);
		if (ENVOLTORIOS.has(n)) {
			if (n === "xargs" || n === "parallel") porEntrada = true;
			k = despuesDeLasOpciones(n, ws.map((p) => p.texto), k + 1, (opcion, valor) => {
				if (n === "env" && (opcion === "-S" || opcion === "--split-string")) sumarA(salida, analizar(valor, profundidad + 1));
			});
			continue;
		}
		break;
	}
	const nombre = nombreDe(ws[k]!.texto);
	const args = ws.slice(k + 1).map((p) => p.texto);
	const sec = SOLO_NOMBRES.has(nombre) || gitSoloNombres(nombre, args) ? [] : secretosEn(args, nombre);
	if (sec.length) salida.hallazgos.push(hallazgoSecreto(sec));
	const sigue = (bandera: RegExp) => {
		const i = args.findIndex((a) => bandera.test(a));
		return i >= 0 ? args[i + 1] : undefined;
	};

	if (["bash", "sh", "zsh", "dash", "ksh"].includes(nombre)) {
		const cuerpo = sigue(/^-[a-z]*c[a-z]*$/);
		if (cuerpo !== undefined) sumarA(salida, analizar(cuerpo, profundidad + 1));
		else if (!args.some((a) => !a.startsWith("-"))) for (const d of seg.datos) sumarA(salida, analizar(d, profundidad + 1));
		return salida;
	}
	if (nombre === "eval") { sumarA(salida, analizar(args.join(" "), profundidad + 1)); return salida; }
	if (["powershell", "pwsh"].includes(nombre)) {
		const i = args.findIndex((a) => /^-(c|command|encodedcommand|ec)$/i.test(a));
		if (i >= 0) sumarA(salida, powershell(args.slice(i + 1).join(" "), profundidad + 1));
		return salida;
	}
	if (nombre === "cmd") {
		const i = args.findIndex((a) => /^\/\/?[ck]$/i.test(a));
		if (i < 0) return salida;
		const linea = args.slice(i + 1).map((a) => (/\s/.test(a) && !/^".*"$/s.test(a) ? `"${a}"` : a)).join(" ");
		sumarA(salida, cmd(linea.startsWith('"') ? linea.slice(1).replace(/"([^"]*)$/, "$1") : linea, profundidad + 1));
		return salida;
	}
	if (["del", "erase", "rd", "rmdir"].includes(nombre) && args.some((a) => /^\/\/?s$/i.test(a))) {
		sumarA(salida, cmd([nombre, ...args.map((a) => a.replace(/^\/\//, "/"))].join(" "), profundidad + 1));
		return salida;
	}

	if (nombre === "rm") {
		const recursivo = args.some((a) => /^-[^-]*[rR]/.test(a) || a === "--recursive");
		if (recursivo) {
			const fin = args.indexOf("--");
			const destinos = args.filter((a, i) => (fin >= 0 && i > fin) || (!a.startsWith("-") && (fin < 0 || i < fin)));
			salida.hallazgos.push(borradoRecursivo(destinos, args.includes("--no-preserve-root"), "rm -r", porEntrada));
		}
	} else if (nombre === "find") {
		let p = 0;
		while (p < args.length && /^-([HLP]|D|O\d*)$/.test(args[p]!)) p += args[p] === "-D" ? 2 : 1;
		if (args[p] === "--") p++;
		const inicio: string[] = [];
		while (p < args.length && !/^[-(!,]|^\\[(!]/.test(args[p]!)) inicio.push(args[p++]!);
		const desdeLaRaiz = conYSin(inicio).some(esRaiz) || inicio.some((d) => /[`$]/.test(d));
		if (args.includes("-delete"))
			salida.hallazgos.push(desdeLaRaiz ? { nivel: "siempre", clave: "find -delete", que: "borrar lo que encuentre una búsqueda que empieza en la raíz del disco o en un lugar que se decide al correr" } : { nivel: "preguntar", clave: "find -delete", que: "borrar todo lo que encuentre la búsqueda" });
		const i = args.findIndex((a) => a === "-exec" || a === "-execdir" || a === "-ok");
		if (i >= 0) {
			const fin = args.findIndex((a, j) => j > i && (a === ";" || a === "\\;" || a === "+"));
			const adentro = analizar(args.slice(i + 1, fin < 0 ? undefined : fin).join(" "), profundidad + 1);
			if (desdeLaRaiz) for (const h of adentro.hallazgos) if (h.nivel === "preguntar") h.nivel = "siempre";
			sumarA(salida, adentro);
		}
	} else if (["shred", "wipefs", "fdisk", "parted", "diskpart", "format"].includes(nombre) || nombre.startsWith("mkfs")) {
		salida.hallazgos.push({ nivel: "bloqueo", clave: nombre, que: "formatear, particionar o destruir un disco o archivo" });
	} else if (nombre === "dd" && args.some((a) => /^of=\/dev\//.test(a) || /^of=\\\\\.\\/i.test(a))) {
		salida.hallazgos.push({ nivel: "bloqueo", clave: "dd", que: "escribir directo sobre un disco" });
	} else if (nombre === "git") {
		const r = git(args);
		if (r.h) salida.hallazgos.push(r.h);
		if (r.commit) salida.commits.push(r.commit);
	} else if (nombre === "docker" || nombre === "docker-compose" || nombre === "podman") {
		const h = docker(nombre === "docker-compose" ? ["compose", ...args] : args);
		if (h) salida.hallazgos.push(h);
	} else if (nombre === "dropdb") {
		salida.hallazgos.push({ nivel: "siempre", clave: "dropdb", que: "borrar una base de datos completa" });
	} else if (CONSOLAS_SQL.has(nombre)) {
		const textos = [...seg.datos];
		args.forEach((a, i) => { if (/^(-c|--command|-e|--execute|-Q|-q)$/.test(args[i - 1] ?? "")) textos.push(a); });
		if (nombre === "sqlite3" || nombre === "duckdb") textos.push(...args.slice(1).filter((a) => !a.startsWith("-")));
		for (const t of textos) salida.hallazgos.push(...sql(t));
	} else if (nombre === "pg_restore" && args.some((a) => a === "-c" || a === "--clean")) {
		salida.hallazgos.push({ nivel: "preguntar", clave: "pg_restore --clean", que: "borrar las tablas de la base de datos antes de restaurar" });
	} else if (["npx", "pnpm", "bunx", "yarn", "prisma"].includes(nombre) || nombre === "npm") {
		const t = args.join(" ");
		if (/\bprisma\s+migrate\s+reset\b/.test(`${nombre} ${t}`) || /--force-reset\b/.test(t))
			salida.hallazgos.push({ nivel: "preguntar", clave: "prisma reset", que: "borrar y volver a crear la base de datos" });
	}
	const p = paquetesDe(nombre, args);
	if (p.sinVersion.length) salida.hallazgos.push({ nivel: "devolver", clave: "paquete sin versión", que: p.sinVersion.join(", ") });
	if (p.prestados.length) salida.hallazgos.push({ nivel: "devolver", clave: "paquete sin versión", que: p.prestados.join(", "), destinos: p.prestados });
	if (p.deFuera.length) salida.hallazgos.push({ nivel: "siempre", clave: PAQUETE_DE_FUERA, que: `instalar o usar código que no sale por su nombre del registro oficial: ${p.deFuera.slice(0, 3).join(", ")}` });
	return salida;
}

export function analizar(comando: string, profundidad = 0): Analisis {
	const salida: Analisis = { hallazgos: [], commits: [] };
	if (typeof comando !== "string" || !comando.trim() || profundidad > 6) return salida;
	const { segmentos, anidados } = partir(comando);
	for (const seg of segmentos) sumarA(salida, revisarSegmento(seg, profundidad));
	for (const a of anidados) sumarA(salida, analizar(a, profundidad + 1));
	if (BAJAR_Y_EJECUTAR.some((r) => r.test(comando))) salida.hallazgos.push({ nivel: "siempre", clave: "bajar y ejecutar", que: "bajar un programa de internet y ejecutarlo al instante, sin verlo antes" });
	return salida;
}

const BAJAR = String.raw`\b(curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b`;
const BAJAR_Y_EJECUTAR = [
	new RegExp(`${BAJAR}[^|;&]*\\|\\s*(sudo\\s+)?(bash|sh|zsh|dash|ksh|python3?|node|perl|ruby|iex|Invoke-Expression|pwsh|powershell)\\b`, "i"),
	new RegExp(`\\b(bash|sh|zsh|source|\\.)\\s+<\\(\\s*${BAJAR}`, "i"),
];

export function escriturasDelComando(comando: string, profundidad = 0): string[] {
	const salida: string[] = [];
	if (typeof comando !== "string" || !comando.trim() || profundidad > 6) return salida;
	const { segmentos, anidados } = partir(comando);
	for (const seg of segmentos) {
		salida.push(...seg.salidas);
		const ws = seg.palabras.map((p) => p.texto);
		let k = 0;
		while (ws[k] !== undefined && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(ws[k]!) || ENVOLTORIOS.has(nombreDe(ws[k]!)))) {
			if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(ws[k]!)) { k++; continue; }
			const n = nombreDe(ws[k]!);
			k = despuesDeLasOpciones(n, ws, k + 1, (opcion, valor) => {
				if (n === "env" && (opcion === "-S" || opcion === "--split-string")) salida.push(...escriturasDelComando(valor, profundidad + 1));
			});
		}
		const nombre = nombreDe(ws[k] ?? "");
		const args = ws.slice(k + 1);
		const archivos = args.filter((a) => !a.startsWith("-"));
		if (["bash", "sh", "zsh", "dash", "ksh"].includes(nombre)) {
			const i = args.findIndex((a) => /^-[a-z]*c[a-z]*$/.test(a));
			if (i >= 0 && args[i + 1] !== undefined) salida.push(...escriturasDelComando(args[i + 1]!, profundidad + 1));
		} else if (["cp", "mv", "install", "rsync", "scp", "ln"].includes(nombre)) {
			const t = args.findIndex((a) => a === "-t" || a === "--target-directory");
			if (t >= 0 && args[t + 1] !== undefined) salida.push(args[t + 1]!);
			else if (archivos.length >= 2) salida.push(archivos.at(-1)!);
		} else if (["tee", "touch", "mkdir", "truncate"].includes(nombre)) salida.push(...archivos);
		else if (nombre === "sed" && args.some((a) => /^-[a-zA-Z]*i/.test(a) || a.startsWith("--in-place"))) {
			const conE = args.findIndex((a) => a === "-e" || a === "--expression");
			const sinGuion = conE >= 0 ? args.filter((a, i) => !a.startsWith("-") && i !== conE + 1) : archivos.slice(1);
			salida.push(...sinGuion);
		} else if (nombre === "dd") {
			const of = args.find((a) => a.startsWith("of="));
			if (of) salida.push(of.slice(3));
		} else if (nombre === "git") {
			const archivo = archivoDeGitConfig(args);
			if (archivo) salida.push(archivo);
		}
	}
	for (const a of anidados) salida.push(...escriturasDelComando(a, profundidad + 1));
	return salida.filter((r) => r && !r.startsWith("&") && !/^(\/dev\/(null|stdout|stderr|tty)|nul)$/i.test(r));
}

export function rutaDeLaConsola(ruta: string, temporal: string, casa = homedir()): string {
	const personal = /^(?:~|\$\{?(?:HOME|USERPROFILE)\}?)(?=[\\/]|$)(.*)$/s.exec(ruta);
	if (personal) return resolve(casa, `.${personal[1] || "/"}`);
	const disco = /^\/([a-zA-Z])(\/.*)?$/.exec(ruta);
	if (disco) return resolve(`${disco[1]!.toUpperCase()}:\\`, `.${disco[2] ?? "/"}`);
	const tmp = /^\/tmp(\/.*)?$/.exec(ruta);
	if (tmp) return resolve(temporal, `.${tmp[1] ?? "/"}`);
	return ruta;
}

export function tieneMarcasDeConflicto(diferencia: string): boolean {
	return /^\+(<{7}( |$)|>{7}( |$)|={7}$)/m.test(diferencia);
}

function lugarReal(ruta: string): string {
	let existente = ruta;
	while (true) {
		try {
			return join(realpathSync.native(existente), relative(existente, ruta));
		} catch {
			const madre = dirname(existente);
			if (madre === existente) return ruta;
			existente = madre;
		}
	}
}

export function borraSoloLoTemporal(h: Hallazgo, { cwd, zona, temporal }: { cwd: string; zona: string; temporal: string }): boolean {
	if (!h.destinos?.length || h.clave !== "rm -r" || h.destinos.some((d) => SE_EXPANDE.test(d))) return false;
	return h.destinos.every((d) => {
		const ruta = rutaDeLaConsola(d.replace(/^["']|["']$/g, ""), temporal);
		if (!isAbsolute(ruta)) return false;
		const primera = relative(resolve(temporal), resolve(ruta)).split(/[\\/]/)[0];
		if (!primera) return false;
		const contieneLaZona = [cwd, zona].some((c) => !relative(resolve(ruta), resolve(c)).startsWith("..") && !isAbsolute(relative(resolve(ruta), resolve(c))));
		return !contieneLaZona && escribeFueraDeLaZona(ruta, { cwd, zona }) && !escribeFueraDeLaZona(ruta, { cwd, zona, temporal });
	});
}

export function escribeFueraDeLaZona(ruta: string, { cwd, zona, temporal }: { cwd: string; zona: string; temporal?: string }): boolean {
	if (!ruta.trim()) return false;
	const destino = resolve(cwd, ruta.replace(/^["']|["']$/g, ""));
	const real = lugarReal(destino);
	const dentro = (carpeta: string) => contiene(resolve(carpeta), destino) && contiene(lugarReal(resolve(carpeta)), real);
	return !dentro(zona) && !(temporal && dentro(temporal));
}
