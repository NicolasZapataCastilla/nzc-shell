import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statfsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join, resolve } from "node:path";
import { carpetaDeNzc, carpetaPiDelEntorno, estaInstalada, lugaresDe, piDeLaVersion, piFijo, RAIZ, versionDelRepo } from "../lanzador/aislado.mjs";
import { huellaDe, leerRecibo } from "./recibo.mjs";

const REINSTALAR = "corre otra vez el instalador de nzc-shell: deja lo que falta y conserva tus datos";
const BUSCADOR = process.platform === "win32" ? "rg.exe" : "rg";
const CON_CLAVES = new Set(["auth.json", "web-search.json"]);
const GIGA = 1024 ** 3;
const ESPACIO_MINIMO = 2 * GIGA;

const bien = (nombre, que) => ({ estado: "bien", nombre, que });
const falla = (nombre, que, arreglo) => ({ estado: "falla", nombre, que, arreglo });
const aviso = (nombre, que, arreglo) => ({ estado: "aviso", nombre, que, arreglo });
const leerJson = (archivo) => JSON.parse(readFileSync(archivo, "utf8").replace(/^\uFEFF/, ""));
const esArchivo = (ruta) => {
	try {
		return statSync(ruta).isFile();
	} catch {
		return false;
	}
};
const responde = (programa, args) => {
	const r = spawnSync(programa, args, { encoding: "utf8", windowsHide: true, timeout: 20_000 });
	return !r.error && r.status === 0 ? (r.stdout ?? "").trim() : undefined;
};

function revisarProgramas({ lugares, raiz }) {
	if (!estaInstalada(lugares)) return [aviso("La instalación", `la versión ${lugares.version} corre desde su código, sin instalar`, REINSTALAR)];
	const salida = [];
	const pi = piDeLaVersion(lugares);
	salida.push(pi.error ? falla("Pi, el programa de base", "falta, está incompleto o es de otra versión", REINSTALAR) : bien("Pi, el programa de base", `versión ${piFijo()}`));
	const huella = (() => {
		try {
			return leerJson(join(raiz, "memoriam", "huella-del-motor.json")).sha256;
		} catch {
			return undefined;
		}
	})();
	if (!esArchivo(lugares.memoriam)) salida.push(falla("La memoria", "falta su programa", REINSTALAR));
	else if (huella && huellaDe(lugares.memoriam) !== huella) salida.push(falla("La memoria", "su programa no es el de esta versión", REINSTALAR));
	else if (!responde(lugares.memoriam, ["version"])) salida.push(falla("La memoria", "su programa no abre", `mira si el antivirus lo bloqueó; si no, ${REINSTALAR}`));
	else salida.push(bien("La memoria", "su programa es el de esta versión y abre"));
	const partes = [["la búsqueda en archivos", join(lugares.bin, BUSCADOR)], ["la búsqueda web", join(lugares.web, "pi-web-access", "package.json")]].filter(([, r]) => !esArchivo(r)).map(([n]) => n);
	salida.push(partes.length ? falla("Las demás piezas", `falta ${partes.join(" y ")}`, REINSTALAR) : bien("Las demás piezas", "están completas"));
	return salida;
}

function revisarEquipo({ lugares, env, correr }) {
	const salida = [];
	const git = correr("git", ["--version"]);
	salida.push(git ? bien("Git", git.replace(/^git version /, "versión ")) : falla("Git", "no responde: sin él no hay puntos para volver atrás", "instala Git desde https://git-scm.com y abre nzc-shell de nuevo"));
	const clave = Object.keys(env).find((k) => k.toLowerCase() === "path");
	const enElPath = (env[clave] ?? "").split(delimiter).some((c) => c.replace(/[\\/]+$/, "").toLowerCase() === join(lugares.carpeta, "bin").toLowerCase());
	if (existsSync(join(lugares.carpeta, "bin"))) salida.push(enElPath ? bien("La palabra nzc", "abre nzc-shell desde cualquier terminal") : aviso("La palabra nzc", "esta terminal no la conoce", `cierra la terminal y abre otra; si sigue igual, ${REINSTALAR}`));
	try {
		const d = statfsSync(existsSync(lugares.carpeta) ? lugares.carpeta : homedir());
		const libre = d.bavail * d.bsize;
		const texto = `${(libre / GIGA).toFixed(1).replace(".", ",")} GB libres`;
		salida.push(libre < ESPACIO_MINIMO ? aviso("El disco", texto, "libera espacio: una actualización necesita unos 2 GB") : bien("El disco", texto));
	} catch {
	}
	const f = leerRecibo(lugares.carpeta).entradas.fragmento;
	if (f?.archivos) {
		const faltan = Object.keys(f.archivos).filter((n) => !existsSync(join(f.carpeta, n)));
		salida.push(faltan.length ? aviso("La ventana de nzc-shell", "falta su aspecto en Windows Terminal", REINSTALAR) : bien("La ventana de nzc-shell", "su aspecto está en Windows Terminal"));
	}
	return salida;
}

function revisarTusDatos({ casa }) {
	const agente = carpetaPiDelEntorno(casa);
	if (!existsSync(agente)) return [aviso("Tus datos", "todavía no hay", "abre nzc-shell una vez: se crean solos")];
	const salida = [];
	const rotos = [];
	for (const [carpeta, nombres] of [[agente, readdirSync(agente)], [join(casa, ".organizacion-agentica"), ["espacios.json", "accesos.json", "confianza-git.json"]]]) {
		for (const nombre of nombres.filter((n) => n.endsWith(".json") && !CON_CLAVES.has(n) && existsSync(join(carpeta, n)))) {
			try {
				leerJson(join(carpeta, nombre));
			} catch {
				rotos.push(join(carpeta, nombre));
			}
		}
	}
	salida.push(...rotos.map((r) => falla("Un archivo de ajustes", `no se puede leer: ${r}`, "cámbiale el nombre y abre nzc-shell: crea uno nuevo con lo de fábrica")));
	if (!rotos.length) salida.push(bien("Tus ajustes", "se leen bien"));
	try {
		const { packages = [], shellPath } = leerJson(join(agente, "settings.json"));
		const perdidos = packages.map((p) => (typeof p === "string" ? p : p?.source)).filter((p) => typeof p === "string" && isAbsolute(p) && !existsSync(p));
		if (perdidos.length) salida.push(falla("Las piezas que carga", `una ya no está: ${perdidos.join(", ")}`, "cierra nzc-shell y ábrelo con nzc: corrige las suyas; si es una tuya, quítala de settings.json"));
		if (shellPath && !existsSync(shellPath)) salida.push(falla("La consola de la IA", "su programa (bash, de Git) ya no está donde estaba", "cierra nzc-shell y ábrelo con nzc: lo busca de nuevo"));
	} catch {
	}
	const conAlgo = (archivo) => existsSync(archivo) && statSync(archivo).size > 4;
	const cuentas = conAlgo(join(agente, "auth.json")) || conAlgo(join(casa, ".organizacion-agentica", "claude", ".credentials.json"));
	salida.push(cuentas ? bien("Las cuentas de IA", "hay al menos una guardada") : aviso("Las cuentas de IA", "no hay ninguna conectada", "/ayuda → Modelos → Conectar una cuenta"));
	try {
		const { proyectos = [], trabajos = [] } = leerJson(join(casa, ".organizacion-agentica", "espacios.json"));
		const perdidas = [...proyectos, ...trabajos].map((p) => (typeof p === "string" ? p : p?.ruta ?? p?.carpeta)).filter((p) => typeof p === "string" && !existsSync(p));
		salida.push(perdidas.length ? aviso("Tus proyectos", `${perdidas.length === 1 ? "una carpeta ya no está" : `${perdidas.length} carpetas ya no están`}: ${perdidas.slice(0, 3).join(", ")}`, "conecta el disco donde estaban, o quítalas de la pestaña PROYECTOS") : bien("Tus proyectos", "sus carpetas están en su lugar"));
	} catch {
	}
	return salida;
}

export function revisarInstalacion({ env = process.env, casa = homedir(), raiz = RAIZ, carpeta = resolve(carpetaDeNzc(env)), correr = responde } = {}) {
	const lugares = lugaresDe(carpeta, versionDelRepo(raiz), raiz);
	return [...revisarProgramas({ lugares, raiz }), ...revisarEquipo({ lugares, env, correr }), ...revisarTusDatos({ casa })];
}

const SIGNO = { bien: "✓", aviso: "!", falla: "✗" };

export function resumenDe(puntos) {
	const cuantas = (estado) => puntos.filter((p) => p.estado === estado).length;
	const [fallas, avisos] = [cuantas("falla"), cuantas("aviso")];
	if (!fallas && !avisos) return `Todo está bien: ${puntos.length} cosas revisadas.`;
	const partes = [fallas && `${fallas} por arreglar`, avisos && `${avisos} para mirar`].filter(Boolean);
	return `${partes.join(" y ")}, de ${puntos.length} cosas revisadas.`;
}

export const renglonesDe = (puntos) => puntos.flatMap((p) => [`${SIGNO[p.estado]} ${p.nombre}: ${p.que}.`, ...(p.arreglo ? [`  Qué hacer: ${p.arreglo}.`] : [])]);

export function ordenRevisar(opciones = {}) {
	const puntos = revisarInstalacion(opciones);
	console.log(`nzc-shell ${versionDelRepo(opciones.raiz)}. Solo se mira: no se cambia nada.\n`);
	for (const r of renglonesDe(puntos)) console.log(r);
	console.log(`\n${resumenDe(puntos)}`);
	return puntos.some((p) => p.estado === "falla") ? 1 : 0;
}
