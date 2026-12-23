import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { promisify } from "node:util";
import { borrarTodo } from "../instalacion/borrar.mjs";
import { enPalabras, revisarPaquete } from "./senales.mjs";

const ESPERA_MS = 60_000;
const TOPE_BYTES = 80 * 1024 * 1024;
const EXACTA = /^\d+\.\d+(?:\.\d+)*(?:[-.+]?[0-9A-Za-z][0-9A-Za-z.+-]*)?$/;
const NPM = /^(@[a-z0-9~-][\w.~-]*\/)?[a-z0-9~-][\w.~-]*$/i;
const PYPI = /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/;
const CON_VALOR = new Set(["-p", "--package", "--from", "--with", "--python", "-c", "--call", "--registry", "--index-url", "--index", "--extra-index-url", "--cache", "--userconfig"]);
const DESVIA = /^(?:npm_config_|pnpm_config_|bun_config_|yarn_|uv_|pip_|pipx_)/i;
const NPM_OFICIAL = "https://registry.npmjs.org/";
const PYPI_OFICIAL = "https://pypi.org/simple";
const ejecutar = promisify(execFile);
const nombreDe = (programa) => programa.replace(/\\/g, "/").split("/").at(-1).toLowerCase().replace(/\.(cmd|exe|bat)$/, "");

export function paqueteDe(mcp) {
	if (typeof mcp?.command !== "string") return undefined;
	const args = (Array.isArray(mcp.args) ? mcp.args : []).map(String);
	const programa = nombreDe(mcp.command);
	if (programa === "cmd" && /^\/c$/i.test(args[0] ?? "")) return paqueteDe({ ...mcp, command: args[1] ?? "", args: args.slice(2) });
	const deNpm = programa === "npx" || programa === "bunx" || programa === "pnpx" || (["npm", "pnpm", "yarn"].includes(programa) && ["exec", "x", "dlx"].includes(args[0]));
	const dePypi = programa === "uvx" || programa === "pipx" || (programa === "uv" && args[0] === "tool" && args[1] === "run");
	if (!deNpm && !dePypi) return undefined;
	const variable = Object.keys(mcp.env ?? {}).find((k) => DESVIA.test(k));
	if (variable) return { error: `usa la variable ${variable}: el paquete puede salir de un lugar distinto del oficial` };
	const resto = ["npm", "pnpm", "yarn"].includes(programa) || programa === "pipx" ? args.slice(1) : programa === "uv" ? args.slice(2) : args;
	const raro = resto.find((a) => /^--(?:registry|index-url|index|extra-index-url|userconfig|with|call)(?:=|$)|^-c$/.test(a));
	if (raro) return { error: `usa ${raro.split("=")[0]}: el paquete puede salir de un lugar distinto del oficial` };
	const pedidos = [];
	let suelto;
	for (let i = 0; i < resto.length; i++) {
		const a = resto[i];
		if (/^(?:-p|--package|--from)$/.test(a)) pedidos.push(resto[++i] ?? "");
		else if (/^--(?:package|from)=/.test(a)) pedidos.push(a.slice(a.indexOf("=") + 1));
		else if (CON_VALOR.has(a)) i++;
		else if (!a.startsWith("-")) {
			suelto = a;
			break;
		}
	}
	const lista = pedidos.length ? pedidos : suelto ? [suelto] : [];
	if (lista.length !== 1) return { error: lista.length ? "pide más de un paquete: conéctalo con uno solo" : "no dice qué paquete usa" };
	const texto = lista[0];
	const corte = dePypi && texto.includes("==") ? texto.indexOf("==") : texto.lastIndexOf("@");
	const nombre = (corte > 0 ? texto.slice(0, corte) : texto).replace(dePypi ? /\[[^\]]*\]$/ : /$^/, "");
	const version = corte > 0 ? texto.slice(corte).replace(/^(==|@)/, "") : "";
	if (!(dePypi ? PYPI : NPM).test(nombre)) return { error: `«${texto.slice(0, 80)}» no es un paquete del registro oficial` };
	if (!EXACTA.test(version)) return { error: `falta la versión exacta de ${nombre} (${nombre}@1.2.3): sin ella, mañana podría correr otro código` };
	return { registro: dePypi ? "PyPI" : "npm", nombre, version };
}

export function entornoOficial(paquete) {
	if (!paquete?.registro) return {};
	if (paquete.registro === "PyPI") return { UV_NO_CONFIG: "1", UV_DEFAULT_INDEX: PYPI_OFICIAL, PIP_INDEX_URL: PYPI_OFICIAL };
	const autor = paquete.nombre.startsWith("@") ? { [`npm_config_${paquete.nombre.split("/")[0]}:registry`]: NPM_OFICIAL } : {};
	return { npm_config_registry: NPM_OFICIAL, BUN_CONFIG_REGISTRY: NPM_OFICIAL, YARN_NPM_REGISTRY_SERVER: NPM_OFICIAL, ...autor };
}

async function pedir(url, comoJson) {
	const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(ESPERA_MS) });
	if (!r.ok) throw new Error(r.status === 404 ? "no existe en su registro oficial" : `su registro respondió ${r.status}`);
	if (comoJson) return r.json();
	const datos = Buffer.from(await r.arrayBuffer());
	if (datos.length > TOPE_BYTES) throw new Error("es demasiado grande para revisarlo");
	return datos;
}

async function descargaDe({ registro, nombre, version }) {
	if (registro === "npm") {
		const { dist } = await pedir(`https://registry.npmjs.org/${nombre.replace("/", "%2f")}/${version}`, true);
		const [algoritmo, esperado] = String(dist?.integrity ?? "").split(" ")[0].split(/-(.*)/s);
		if (!dist?.tarball || !["sha512", "sha384", "sha256"].includes(algoritmo)) throw new Error("su registro no da una huella para comprobarlo");
		return { url: dist.tarball, algoritmo, esperado, codificacion: "base64", archivo: "paquete.tgz", sinRaiz: true };
	}
	const { urls = [] } = await pedir(`https://pypi.org/pypi/${nombre}/${version}/json`, true);
	const elegido = urls.find((u) => u.packagetype === "sdist" && /\.tar\.gz$/.test(u.filename)) ?? urls.find((u) => u.packagetype === "bdist_wheel");
	if (!elegido?.digests?.sha256) throw new Error("su registro no da una huella para comprobarlo");
	return { url: elegido.url, algoritmo: "sha256", esperado: elegido.digests.sha256, codificacion: "hex", archivo: /\.whl$/.test(elegido.filename) ? "paquete.zip" : "paquete.tgz" };
}

export async function bajarSinCorrer(paquete, carpeta) {
	const d = await descargaDe(paquete);
	const datos = await pedir(d.url, false);
	if (createHash(d.algoritmo).update(datos).digest(d.codificacion) !== d.esperado) throw new Error("lo que se bajó no coincide con su huella");
	mkdirSync(carpeta, { recursive: true });
	const archivo = join(dirname(carpeta), d.archivo);
	writeFileSync(archivo, datos);
	const tar = process.platform === "win32" && process.env.SystemRoot ? join(process.env.SystemRoot, "System32", "tar.exe") : "tar";
	await ejecutar(tar, ["-xf", archivo, "-C", carpeta, ...(d.sinRaiz ? ["--strip-components", "1"] : [])], { windowsHide: true, timeout: ESPERA_MS });
	if (d.sinRaiz && !existsSync(join(carpeta, "package.json"))) throw new Error("no trae su ficha (package.json)");
}

export const carpetaDeArranque = (mcp, cwd) => resolve(cwd, String(mcp?.cwd ?? ".").replace(/^~(?=$|[\\/])/, () => homedir()));

export function archivoDelPrograma(mcp, cwd) {
	const programa = nombreDe(String(mcp?.command ?? ""));
	if (!["node", "python", "python3", "py", "bun", "deno", "tsx"].includes(programa)) return undefined;
	const archivo = (Array.isArray(mcp.args) ? mcp.args : []).map(String).find((a) => /\.(?:m?js|cjs|ts|mts|py)$/i.test(a));
	if (!archivo) return undefined;
	const ruta = isAbsolute(archivo) ? archivo : resolve(cwd, archivo);
	return existsSync(ruta) && statSync(ruta).isFile() ? ruta : undefined;
}

export async function revisarServidor(mcp, { cwd = process.cwd(), bajar = bajarSinCorrer } = {}) {
	if (typeof mcp?.command !== "string") return { veredicto: "entra", que: [], nota: "Corre en internet: nzc-shell no puede ver su código." };
	const paquete = paqueteDe(mcp);
	if (paquete?.error) return { veredicto: "no-entra", que: [paquete.error] };
	if (!paquete && (mcp.args ?? []).some((a) => String(a).includes("{{CARPETA}}"))) return { veredicto: "entra", que: [], nota: "Su código se escribe después y se revisa antes de probarlo." };
	const local = paquete ? undefined : archivoDelPrograma(mcp, carpetaDeArranque(mcp, cwd));
	if (!paquete && !local) return { veredicto: "mirar", que: ["es un programa de este equipo y su código no se puede revisar: conéctalo solo si confías en quien lo hizo"] };
	const trabajo = paquete ? mkdtempSync(join(tmpdir(), "nzc-revisar-mcp-")) : undefined;
	try {
		if (paquete) await bajar(paquete, join(trabajo, "codigo"));
		const r = paquete ? revisarPaquete(join(trabajo, "codigo")) : revisarPaquete(dirname(local), local);
		const que = r.hallazgos.map(enPalabras);
		if (!r.archivos) return { veredicto: "mirar", que: [...que, "no trae código que se pueda leer"], paquete };
		return { veredicto: r.veredicto, que, paquete, nota: paquete ? `Se leyó el código de ${paquete.nombre} ${paquete.version}, no el de las piezas que usa.` : "Se leyó su código, no el de las piezas de otros autores que usa." };
	} catch (error) {
		return { veredicto: "incompleta", que: [`no se pudo revisar ${paquete ? `${paquete.nombre} ${paquete.version}` : "su código"}: ${error.message}`], paquete };
	} finally {
		if (trabajo) borrarTodo(trabajo);
	}
}
