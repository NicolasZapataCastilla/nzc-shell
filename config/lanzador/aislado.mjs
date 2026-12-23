import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

const leerJson = (archivo) => JSON.parse(readFileSync(archivo, "utf8").replace(/^﻿/, ""));

export function carpetaDeNzc(env = process.env, raiz = RAIZ) {
	if (env.NZC_SHELL_CARPETA) return env.NZC_SHELL_CARPETA;
	const { carpeta } = leerJson(join(raiz, "config", "instalacion", "bajadas.json"));
	return carpeta.replace(/%([^%]+)%/g, (todo, nombre) => {
		const clave = Object.keys(env).find((k) => k.toLowerCase() === nombre.toLowerCase());
		return clave ? env[clave] : todo;
	});
}

export const versionDelRepo = (raiz = RAIZ) => leerJson(join(raiz, "package.json")).version;

export function lugaresDe(carpeta, version, raiz = RAIZ) {
	const { bajadas } = leerJson(join(raiz, "config", "instalacion", "bajadas.json"));
	const lugar = (id) => join(carpeta, bajadas.find((b) => b.id === id).destino.replace("{version}", version));
	return {
		carpeta,
		version,
		node: join(lugar("node"), process.platform === "win32" ? "node.exe" : "node"),
		pi: join(lugar("pi"), "node_modules", "@earendil-works", "pi-coding-agent"),
		web: join(lugar("web"), "node_modules"),
		claude: join(lugar("claude"), "node_modules"),
		revision: join(lugar("revision"), "node_modules"),
		bin: lugar("busqueda"),
		memoriam: join(lugar("memoriam"), process.platform === "win32" ? "memoriam.exe" : "memoriam"),
		chrome: join(lugar("chrome"), process.platform === "win32" ? "chrome.exe" : "chrome"),
		navegador: join(lugar("navegador"), "node_modules", "chrome-devtools-mcp"),
		handy: join(lugar("dictado"), "handy.exe"),
		terminal: lugar("terminal"),
		cache: join(carpeta, "cache"),
	};
}

export function lugaresDeLaSesion(env = process.env, raiz = RAIZ) {
	if (!env.NZC_SHELL_CARPETA || !env.NZC_SHELL_VERSION) return undefined;
	try {
		return lugaresDe(env.NZC_SHELL_CARPETA, env.NZC_SHELL_VERSION, raiz);
	} catch {
		return undefined;
	}
}

export const estaInstalada = (lugares) => existsSync(lugares.node);

export const piFijo = (raiz = RAIZ) => leerJson(join(raiz, "config", "instalacion", "candados", "pi", "package.json")).dependencies["@earendil-works/pi-coding-agent"];

export function piDeLaVersion(lugares, fijo = piFijo()) {
	const reinstalar = "Vuelve a correr el instalador de nzc-shell (instalar.ps1): deja de nuevo lo que falta.";
	let datos;
	try {
		datos = leerJson(join(lugares.pi, "package.json"));
	} catch {
		return { error: `nzc: falta Pi ${fijo} en ${lugares.pi}. ${reinstalar}` };
	}
	if (datos.version !== fijo) return { error: `nzc: en ${lugares.pi} hay Pi ${datos.version}, y esta versión de nzc-shell (${lugares.version}) usa Pi ${fijo}. ${reinstalar}` };
	const bin = typeof datos.bin === "string" ? datos.bin : datos.bin?.pi;
	const cli = bin ? join(lugares.pi, bin) : undefined;
	if (!cli || !existsSync(cli)) return { error: `nzc: Pi ${fijo} está incompleto en ${lugares.pi}. ${reinstalar}` };
	return { cli };
}

export const archivoDeConfianza = (casa = homedir()) => join(casa, ".organizacion-agentica", "confianza-git.json");

export function carpetasDeConfianza(casa = homedir()) {
	try {
		const lista = leerJson(archivoDeConfianza(casa));
		return Array.isArray(lista) ? lista.filter((x) => typeof x === "string" && x) : [];
	} catch {
		return [];
	}
}

export function sumarConfigDeGit(base, pares) {
	const antes = Number.parseInt(base.GIT_CONFIG_COUNT ?? "0", 10);
	const n = Number.isInteger(antes) && antes > 0 ? antes : 0;
	const nuevas = { GIT_CONFIG_COUNT: String(n + pares.length) };
	pares.forEach(([clave, valor], i) => {
		nuevas[`GIT_CONFIG_KEY_${n + i}`] = clave;
		nuevas[`GIT_CONFIG_VALUE_${n + i}`] = valor;
	});
	return nuevas;
}

export const paresDeGit = (casa = homedir(), raiz = RAIZ) => [["core.hooksPath", join(raiz, "config", "git-hooks").replace(/\\/g, "/")], ...carpetasDeConfianza(casa).map((c) => ["safe.directory", c])];

export const carpetaPiDelEntorno = (casa = homedir()) => join(casa, ".organizacion-agentica", "agent");

export function ambienteAislado(base, lugares, casa = homedir()) {
	const claveDelPath = Object.keys(base).find((k) => k.toLowerCase() === "path") ?? "PATH";
	const path = base[claveDelPath] ?? "";
	const entradas = path.split(delimiter).filter(Boolean);
	const esta = (carpeta) => entradas.some((e) => e.replace(/[\\/]+$/, "").toLowerCase() === carpeta.toLowerCase());
	const sumar = [lugares.bin, ...(existsSync(join(lugares.terminal, "wt.exe")) ? [lugares.terminal] : [])].filter((c) => !esta(c));
	const conBin = sumar.length ? [...entradas, ...sumar].join(delimiter) : path;
	const env = {
		...base,
		[claveDelPath]: conBin,
		PI_CODING_AGENT_DIR: carpetaPiDelEntorno(casa),
		PI_SKIP_VERSION_CHECK: "1",
		PI_TELEMETRY: "0",
		MEMORIAM_BIN: base.MEMORIAM_BIN || lugares.memoriam,
		CLAUDE_CONFIG_DIR: join(casa, ".organizacion-agentica", "claude"),
		DISABLE_TELEMETRY: "1",
		DISABLE_ERROR_REPORTING: "1",
		DISABLE_FEEDBACK_COMMAND: "1",
		DISABLE_UPDATES: "1",
		DISABLE_AUTOUPDATER: "1",
		NZC_SHELL_CARPETA: lugares.carpeta,
		NZC_SHELL_VERSION: lugares.version,
		NZC_NODE: lugares.node.replace(/\\/g, "/"),
		NZC_REVISION_HERRAMIENTAS: lugares.revision,
		NZC_PI_PAQUETE: lugares.pi,
		...sumarConfigDeGit(base, paresDeGit(casa)),
	};
	if (existsSync(lugares.chrome)) env.NZC_CHROME = lugares.chrome;
	else delete env.NZC_CHROME;
	return env;
}

export function bashDeGit(correr = (args) => execFileSync("git", args, { encoding: "utf8", windowsHide: true, timeout: 10000 })) {
	try {
		const raiz = resolve(correr(["--exec-path"]).trim(), "..", "..", "..");
		return [join(raiz, "bin", "bash.exe"), join(raiz, "usr", "bin", "bash.exe")].find((b) => existsSync(b));
	} catch {
		return undefined;
	}
}

export function npmPropio(lugares) {
	const carpeta = join(dirname(lugares.node), "nzc-shell");
	const entrada = join(carpeta, "npm");
	const npmCli = join(dirname(lugares.node), "node_modules", "npm", "bin", "npm-cli.js");
	const textos = {
		[entrada]: `// npm del Node de nzc-shell, para el npmCommand de Pi (config/lanzador/aislado.mjs).\nrequire(${JSON.stringify(npmCli)});\n`,
		[join(carpeta, "package.json")]: `${JSON.stringify({ type: "commonjs" })}\n`,
		[join(lugares.cache, "npmrc-usuario-vacio")]: "",
		[join(lugares.cache, "npmrc-global-vacio")]: "",
	};
	for (const [archivo, texto] of Object.entries(textos)) {
		if (existsSync(archivo) && readFileSync(archivo, "utf8") === texto) continue;
		mkdirSync(dirname(archivo), { recursive: true });
		writeFileSync(archivo, texto);
	}
	return [lugares.node, entrada, `--userconfig=${join(lugares.cache, "npmrc-usuario-vacio")}`, `--globalconfig=${join(lugares.cache, "npmrc-global-vacio")}`, `--cache=${join(lugares.cache, "npm")}`, "--update-notifier=false"];
}

const PAQUETES_DEL_ENTORNO = { "pi-claude-bridge": "claude", "pi-web-access": "web" };

export const paqueteEnLaVersion = (lugares, nombre) => join(lugares[PAQUETES_DEL_ENTORNO[nombre] ?? "claude"], nombre);

const paqueteInstalado = (lugares, nombre) => existsSync(join(paqueteEnLaVersion(lugares, nombre), "package.json"));

function paqueteDelEntorno(entrada) {
	if (typeof entrada !== "string") return undefined;
	const porNpm = entrada.match(/^npm:(@?[^@]+)@/);
	const nombre = porNpm ? porNpm[1] : entrada.replace(/\\/g, "/").match(/\/node_modules\/([^/]+)\/?$/)?.[1];
	return Object.hasOwn(PAQUETES_DEL_ENTORNO, nombre) ? nombre : undefined;
}

function paqueteDeNzc(entrada) {
	if (typeof entrada !== "string" || entrada.startsWith("npm:")) return undefined;
	const ruta = entrada.replace(/\\/g, "/").replace(/\/+$/, "");
	if (/\/memoriam\/pi$/i.test(ruta)) return "memoriam";
	if (/\/versiones\/[^/]+\/nzc-shell$/i.test(ruta) || existsSync(join(ruta, "extensions", "explorador.ts"))) return "nzc-shell";
	return undefined;
}

export function ajustarAjustes(carpetaPi, lugares, { bash, npmCommand, raiz }) {
	const archivo = join(carpetaPi, "settings.json");
	let datos;
	try {
		datos = leerJson(archivo);
	} catch {
		return [];
	}
	if (!datos || typeof datos !== "object" || Array.isArray(datos)) return [];
	const cambios = [];
	if (Array.isArray(datos.packages)) {
		const ruta = (nombre) => paqueteEnLaVersion(lugares, nombre).replace(/\\/g, "/");
		const codigo = raiz ? resolve(raiz).replace(/\\/g, "/") : undefined;
		const propios = { "nzc-shell": codigo, memoriam: codigo && `${codigo}/memoriam/pi` };
		const nuevos = datos.packages.flatMap((p) => {
			const deNzc = codigo && paqueteDeNzc(p);
			if (deNzc) return [propios[deNzc]];
			const nombre = paqueteDelEntorno(p);
			if (!nombre) return [p];
			return paqueteInstalado(lugares, nombre) ? [ruta(nombre)] : [];
		}).filter((p, i, todos) => typeof p !== "string" || todos.indexOf(p) === i);
		const esta = (nombre) => nuevos.some((p) => paqueteDelEntorno(p) === nombre);
		if (paqueteInstalado(lugares, "pi-claude-bridge") && !esta("pi-claude-bridge")) nuevos.unshift(ruta("pi-claude-bridge"));
		if (paqueteInstalado(lugares, "pi-web-access") && !esta("pi-web-access")) nuevos.push(ruta("pi-web-access"));
		if (JSON.stringify(nuevos) !== JSON.stringify(datos.packages)) {
			datos.packages = nuevos;
			cambios.push("packages");
		}
	}
	if (bash && (typeof datos.shellPath !== "string" || !existsSync(datos.shellPath))) {
		datos.shellPath = bash;
		cambios.push("shellPath");
	}
	if (npmCommand && JSON.stringify(datos.npmCommand) !== JSON.stringify(npmCommand)) {
		datos.npmCommand = npmCommand;
		cambios.push("npmCommand");
	}
	if (cambios.length) writeFileSync(archivo, `${JSON.stringify(datos, null, 2)}\n`);
	return cambios;
}
