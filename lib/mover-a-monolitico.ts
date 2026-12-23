import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, statSync, utimesSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, parse, relative, resolve } from "node:path";
import { literalDePowerShell } from "./literal-powershell.ts";
import { borrar } from "./borrar.ts";
import { MONOLITICO } from "./espacios-lista.ts";
import { lanzarSuelto } from "./lanzar.ts";
import { copiarConversacionesDe } from "./mudanza.ts";

export const TOPE_DE_ARCHIVOS = 20000;
export const TOPE_DE_BYTES = 2 * 1024 ** 3;

const normal = (r: string) => resolve(r).toLowerCase();
const dentroDe = (madre: string, ruta: string) => {
	const rel = relative(normal(madre), normal(ruta));
	return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
};

export const destinoEnMonolitico = (carpeta: string, espacio: string, nombre = basename(resolve(carpeta))): string => join(resolve(espacio), MONOLITICO, nombre);

export const enMonolitico = (carpeta: string, espacios: string[]): boolean => espacios.some((e) => dentroDe(join(e, MONOLITICO), carpeta));

type Entrada = { rel: string; carpeta: boolean };
type Salvo = (rel: string) => boolean;

function recorrer(raiz: string, tope = Number.POSITIVE_INFINITY, topeBytes = Number.POSITIVE_INFINITY, salvo: Salvo = () => false): { entradas: Entrada[]; enlace?: string; muchos: boolean } {
	const entradas: Entrada[] = [];
	const pendientes = [""];
	let archivos = 0;
	let bytes = 0;
	while (pendientes.length) {
		const rel = pendientes.pop() as string;
		for (const nombre of readdirSync(join(raiz, rel))) {
			const r = join(rel, nombre);
			if (salvo(r)) continue;
			const info = lstatSync(join(raiz, r));
			if (info.isSymbolicLink()) return { entradas, enlace: r, muchos: false };
			entradas.push({ rel: r, carpeta: info.isDirectory() });
			if (info.isDirectory()) {
				pendientes.push(r);
				continue;
			}
			archivos++;
			bytes += info.size;
			if (archivos > tope || bytes > topeBytes) return { entradas, muchos: true };
		}
	}
	return { entradas: entradas.sort((a, b) => a.rel.localeCompare(b.rel)), muchos: false };
}

function ramasDeGit(carpeta: string): number {
	if (!existsSync(join(carpeta, ".git"))) return 0;
	try {
		const salida = execFileSync("git", ["worktree", "list", "--porcelain"], { cwd: carpeta, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 15000 });
		return Math.max(0, salida.split(/\r?\n/).filter((l) => l.startsWith("worktree ")).length - 1);
	} catch {
		return 0;
	}
}

type Topes = { tope?: number; topeBytes?: number };

export async function motivoParaNoMover(carpeta: string, espacio: string, { nombre, ...topes }: Topes & { nombre?: string } = {}): Promise<string | undefined> {
	const destino = destinoEnMonolitico(resolve(carpeta), espacio, nombre);
	if (existsSync(destino)) return `ya hay una carpeta "${basename(destino)}" en ${dirname(destino)}`;
	return motivoParaNoCopiar(carpeta, topes);
}

export function motivoParaNoCopiar(carpeta: string, { tope = TOPE_DE_ARCHIVOS, topeBytes = TOPE_DE_BYTES }: Topes = {}): string | undefined {
	const origen = resolve(carpeta);
	const ramas = join(origen, "worktrees");
	if ((existsSync(ramas) && readdirSync(ramas).length > 0) || ramasDeGit(origen) > 0) return "tiene versiones paralelas abiertas, y moverla las rompería: únelas o ciérralas primero";
	const r = recorrer(origen, tope, topeBytes);
	if (r.enlace) return `tiene un enlace a otra carpeta adentro (${r.enlace}), y la copia no sería igual`;
	if (r.muchos) return `es muy grande para copiarla desde aquí (más de ${tope} archivos o ${Math.max(1, Math.round(topeBytes / 1024 ** 3))} GB)`;
	return undefined;
}

export function copiarCarpeta(origen: string, destino: string, salvo?: Salvo): { archivos: number } {
	const desde = resolve(origen);
	const hacia = resolve(destino);
	if (existsSync(hacia)) throw new Error(`Ya existe ${hacia}: no se copia encima.`);
	const { entradas, enlace } = recorrer(desde, undefined, undefined, salvo);
	if (enlace) throw new Error(`Tiene un enlace adentro (${enlace}): no se copia.`);
	mkdirSync(dirname(hacia), { recursive: true });
	mkdirSync(hacia);
	let archivos = 0;
	try {
		for (const e of entradas) {
			const a = join(desde, e.rel);
			const b = join(hacia, e.rel);
			if (e.carpeta) {
				mkdirSync(b, { recursive: true });
				continue;
			}
			mkdirSync(dirname(b), { recursive: true });
			copyFileSync(a, b, constants.COPYFILE_EXCL);
			const info = statSync(a);
			utimesSync(b, info.atime, info.mtime);
			archivos++;
		}
		const diferencia = diferenciaDeCopia(desde, hacia, salvo);
		if (diferencia) throw new Error(`La copia no quedó igual (${diferencia}).`);
	} catch (e) {
		borrar(hacia, { carpeta: true });
		throw e;
	}
	return { archivos };
}

const huella = (ruta: string) => createHash("sha256").update(readFileSync(ruta)).digest("hex");

export function diferenciaDeCopia(origen: string, destino: string, salvo?: Salvo): string | undefined {
	const a = recorrer(origen, undefined, undefined, salvo).entradas;
	const b = recorrer(destino).entradas;
	const nombres = (l: Entrada[]) => l.map((e) => `${e.carpeta ? "d" : "f"}:${e.rel}`);
	const na = nombres(a);
	const nb = new Set(nombres(b));
	const falta = na.find((n) => !nb.has(n));
	if (falta) return `falta ${falta.slice(2)}`;
	if (nb.size !== na.length) return "sobran archivos en la copia";
	for (const e of a) {
		if (e.carpeta) continue;
		const x = join(origen, e.rel);
		const y = join(destino, e.rel);
		if (statSync(x).size !== statSync(y).size || huella(x) !== huella(y)) return `${e.rel} es distinto`;
	}
	return undefined;
}

export const copiarConversaciones = (carpetaPi: string, anterior: string, nueva: string): number => copiarConversacionesDe(carpetaPi, anterior, nueva);

const SE_REESCRIBEN_SOLOS = ["0_Memoria/.memoria", ".memoriam", ".propositos", ".git"];
const GUARDADOS_DE_GIT = ".git/logs/HEAD";

export function cambioDespuesDe(carpeta: string, momento: Date): string | undefined {
	const raiz = resolve(carpeta);
	const conBarras = (rel: string) => rel.replace(/\\/g, "/");
	const nuevo = (rel: string) => {
		const info = statSync(join(raiz, rel));
		return Math.max(info.mtimeMs, info.birthtimeMs) > momento.getTime();
	};
	if (existsSync(join(raiz, GUARDADOS_DE_GIT)) && nuevo(GUARDADOS_DE_GIT)) return GUARDADOS_DE_GIT;
	return recorrer(raiz, undefined, undefined, (rel) => SE_REESCRIBEN_SOLOS.includes(conBarras(rel))).entradas.find((e) => !e.carpeta && nuevo(e.rel))?.rel;
}

const q = literalDePowerShell;
const codificar = (guion: string) => Buffer.from(guion, "utf16le").toString("base64");

export function guionDePapelera(origen: string, destino: string, copiada: Date): string {
	const solos = SE_REESCRIBEN_SOLOS.map((r) => r.replace(/[.]/g, "\\.").replace(/\//g, "\\\\")).join("|");
	return [
		`$p = ${q(origen)}; $d = ${q(destino)}; $m = [DateTimeOffset]::FromUnixTimeMilliseconds(${copiada.getTime()}).UtcDateTime`,
		`function Cambio { foreach ($f in Get-ChildItem -LiteralPath $p -Recurse -Force -File -ErrorAction SilentlyContinue) { $r = $f.FullName.Substring($p.TrimEnd('\\').Length + 1); if ($r -ne '${GUARDADOS_DE_GIT.replace(/\//g, "\\")}' -and $r -match '^(${solos})(\\\\|$)') { continue }; if ($f.LastWriteTimeUtc -gt $m -or $f.CreationTimeUtc -gt $m) { return $true } }; return $false }`,
		"function Mandar { if (-not (Test-Path -LiteralPath $p)) { return $true }; if (-not (Test-Path -LiteralPath $d)) { return $true }; if (Cambio) { return $true }",
		"  $t = $p + '.nzc-' + [guid]::NewGuid().ToString('N').Substring(0, 6)",
		"  try { [System.IO.Directory]::Move($p, $t); [System.IO.Directory]::Move($t, $p) } catch { return $false }",
		"  Add-Type -AssemblyName Microsoft.VisualBasic",
		"  try { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($p, 'OnlyErrorDialogs', 'SendToRecycleBin', 'DoNothing') } catch { return $false }",
		"  return -not (Test-Path -LiteralPath $p) }",
	].join("\n");
}

export function preguntarAPowerShell(guion: string, espera: number): string {
	return execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", codificar(guion)], { encoding: "utf8", windowsHide: true, timeout: espera, stdio: ["ignore", "pipe", "ignore"] }).trim();
}

export function discoConPapelera(ruta: string): boolean {
	try {
		return preguntarAPowerShell(`"$(([System.IO.DriveInfo]::new(${q(parse(resolve(ruta)).root)})).DriveType)"`, 15000) === "Fixed";
	} catch {
		return false;
	}
}

export function enLaPapeleraAlCerrar(origen: string, destino: string, copiada: Date): "papelera" | "al-cerrar" | "se-queda" {
	const p = resolve(origen);
	const d = resolve(destino);
	if (process.platform !== "win32" || !existsSync(d) || !existsSync(p) || !discoConPapelera(p) || cambioDespuesDe(p, copiada)) return "se-queda";
	if (process.env.OA_PAPELERA_DE_PRUEBA === "1") return "al-cerrar";
	const ahora = `${guionDePapelera(p, d, copiada)}\nif (Mandar) { 'si' } else { 'no' }`;
	try {
		const r = preguntarAPowerShell(ahora, 60000);
		if (r.endsWith("si") && !existsSync(p)) return "papelera";
	} catch {
	}
	const vigilante = [
		guionDePapelera(p, d, copiada),
		`$ids = @(${process.ppid})`,
		`$abuelo = (Get-CimInstance Win32_Process -Filter "ProcessId=${process.ppid}" -ErrorAction SilentlyContinue).ParentProcessId`,
		"if ($abuelo) { $ids += $abuelo }",
		"Wait-Process -Id $ids -ErrorAction SilentlyContinue",
		"for ($i = 0; $i -lt 30; $i++) { if (Mandar) { break }; Start-Sleep -Seconds 2 }",
	].join("\n");
	const neutra = join(homedir(), ".organizacion-agentica");
	const lanzador = `Start-Process powershell -WindowStyle Hidden -WorkingDirectory ${q(neutra)} -ArgumentList '-NoProfile','-WindowStyle','Hidden','-EncodedCommand','${codificar(vigilante)}'`;
	void lanzarSuelto("powershell", ["-NoProfile", "-EncodedCommand", codificar(lanzador)], { detached: false, cwd: existsSync(neutra) ? neutra : homedir() });
	return "al-cerrar";
}
