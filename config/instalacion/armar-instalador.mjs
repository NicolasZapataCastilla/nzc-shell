import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { borrarTodo } from "./borrar.mjs";

const RAIZ = resolve(fileURLToPath(new URL("../..", import.meta.url)));
export const ZIP = "nzc-shell-instalador-windows.zip";
export const HUELLAS = "nzc-shell-instalador-SHA256SUMS.txt";
export const CARPETA = "Instalador de nzc-shell";
const MB = 1024 * 1024;

function tarDeWindows() {
	const sistema = process.env.SystemRoot ? join(process.env.SystemRoot, "System32", "tar.exe") : "";
	return sistema && existsSync(sistema) ? sistema : "tar";
}

function bytesDelArbol(repo, guardado) {
	const salida = execFileSync("git", ["-C", repo, "ls-tree", "-r", "-l", guardado], { encoding: "utf8", maxBuffer: 64 * MB });
	return salida.split("\n").reduce((suma, linea) => {
		const m = /^\d+ blob \w+\s+(\d+)\t/.exec(linea);
		return suma + (m ? Number(m[1]) : 0);
	}, 0);
}

function megasDelCodigo(repo, etiqueta) {
	let bytes = bytesDelArbol(repo, etiqueta);
	const submodulo = execFileSync("git", ["-C", repo, "ls-tree", etiqueta, "memoriam"], { encoding: "utf8" });
	const m = /^160000 commit (\w+)\tmemoriam$/m.exec(submodulo);
	if (m && existsSync(join(repo, "memoriam", ".git"))) bytes += bytesDelArbol(join(repo, "memoriam"), m[1]);
	return Math.ceil((2 * bytes) / MB);
}

export function armarInstalador({ etiqueta, salida, repo = RAIZ, repositorio }) {
	const etiquetaValida = /^v(\d+\.\d+\.\d+)$/.exec(etiqueta);
	if (!etiquetaValida) throw new Error(`la etiqueta tiene que ser vX.Y.Z: ${etiqueta}`);
	const version = etiquetaValida[1];
	const git = (...args) => execFileSync("git", ["-C", repo, ...args], { maxBuffer: 64 * MB });
	let guardado;
	try {
		guardado = git("rev-parse", "--verify", "--quiet", `${etiqueta}^{commit}`).toString().trim();
	} catch {
		throw new Error(`no existe la etiqueta ${etiqueta} en ${repo}`);
	}
	const paquete = JSON.parse(git("show", `${etiqueta}:package.json`).toString());
	if (paquete.version !== version) throw new Error(`la etiqueta ${etiqueta} tiene la versión ${paquete.version} en su package.json`);
	const datos = {
		version,
		repositorio: repositorio ?? (typeof paquete.repository === "string" ? paquete.repository : paquete.repository?.url),
		guardado,
		megasDelCodigo: megasDelCodigo(repo, etiqueta),
	};
	if (!datos.repositorio) throw new Error("el package.json de la etiqueta no dice su repositorio");

	const armado = mkdtempSync(join(tmpdir(), "nzc-instalador-"));
	try {
		const adentro = join(armado, CARPETA, "instalador");
		mkdirSync(adentro, { recursive: true });
		const deLaEtiqueta = (ruta) => git("show", `${etiqueta}:${ruta}`);
		const cmd = deLaEtiqueta("config/instalacion/instalador/Instalar nzc-shell.cmd").toString("utf8").replace(/\r?\n/g, "\r\n");
		writeFileSync(join(armado, CARPETA, "Instalar nzc-shell.cmd"), cmd);
		writeFileSync(join(adentro, "traer.ps1"), deLaEtiqueta("config/instalacion/instalador/traer.ps1"));
		writeFileSync(join(adentro, "requisitos.ps1"), deLaEtiqueta("config/instalacion/requisitos.ps1"));
		writeFileSync(join(adentro, "instalador.json"), `${JSON.stringify(datos, null, "\t")}\n`);

		mkdirSync(salida, { recursive: true });
		const zip = join(salida, ZIP);
		borrarTodo(zip);
		const r = spawnSync(tarDeWindows(), ["-a", "-c", "-f", zip, "-C", armado, CARPETA], { encoding: "utf8", windowsHide: true });
		if (r.status !== 0) throw new Error(`no se pudo armar el zip: ${r.stderr}`);
		const sha256 = createHash("sha256").update(readFileSync(zip)).digest("hex");
		const huellas = join(salida, HUELLAS);
		writeFileSync(huellas, `${sha256}  ${ZIP}\n`);
		return { zip, huellas, sha256, datos };
	} finally {
		borrarTodo(armado);
	}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const [etiqueta, salida] = process.argv.slice(2);
	if (!etiqueta || !salida) {
		console.log("Uso: node config/instalacion/armar-instalador.mjs <etiqueta vX.Y.Z> <carpeta de salida>");
		process.exit(2);
	}
	try {
		const r = armarInstalador({ etiqueta, salida: resolve(salida) });
		console.log(`Listo: ${r.zip} (${r.datos.version}, guardado ${r.datos.guardado.slice(0, 7)}) y ${r.huellas}`);
	} catch (error) {
		console.log(`No se armó el instalador: ${ (error).message}`);
		process.exitCode = 1;
	}
}
