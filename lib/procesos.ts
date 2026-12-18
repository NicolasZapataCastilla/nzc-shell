import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, closeSync, renameSync, unlinkSync, watch, writeFileSync, type FSWatcher } from "node:fs";
import { borrar } from "./borrar.ts";
import { chromeDelEquipo } from "./chrome.ts";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type Proceso = {
	id: number;
	pid: number;
	dueno: number;
	nombre: string;
	comando: string;
	carpeta: string;
	grupo: string;
	parte?: string;
	archivo: string;
	inicio: number;
	fin?: number;
	codigo?: number | null;
	detenido?: boolean;
	puerto?: number;
	revisado?: number;
};

export const CARPETA_PROCESOS = join(homedir(), ".organizacion-agentica", "procesos");
export const CARPETA_SALIDAS = join(tmpdir(), "organizacion-agentica-trabajos");

export function abrirSalida(archivo: string): number {
	return openSync(archivo, "w");
}
const SESIONES = join(homedir(), ".organizacion-agentica", "sesiones");
const archivoDe = (id: number) => join(CARPETA_PROCESOS, `${id}.json`);

export function vivo(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (e) {
		return (e as { code?: string }).code === "EPERM";
	}
}

export function guardarProceso(p: Proceso): void {
	try {
		mkdirSync(CARPETA_PROCESOS, { recursive: true });
		writeFileSync(archivoDe(p.id) + ".tmp", JSON.stringify(p), "utf8");
		renameSync(archivoDe(p.id) + ".tmp", archivoDe(p.id));
	} catch {
	}
}

export function leerProcesos(): Proceso[] {
	let nombres: string[] = [];
	try {
		nombres = readdirSync(CARPETA_PROCESOS).filter((n) => /^\d+\.json$/.test(n));
	} catch {
		return [];
	}
	const lista: Proceso[] = [];
	for (const n of nombres) {
		try {
			const p = JSON.parse(readFileSync(join(CARPETA_PROCESOS, n), "utf8")) as Proceso;
			if (p.fin === undefined && !vivo(p.pid)) {
				p.fin = Date.now();
				guardarProceso(p);
			}
			if (p.fin === undefined && p.puerto === undefined) {
				const puerto = puertoEn(p.archivo);
				if (puerto) {
					p.puerto = puerto;
					guardarProceso(p);
				}
			}
			lista.push(p);
		} catch {
		}
	}
	return lista.sort((a, b) => b.id - a.id);
}

export const buscarProceso = (id: number) => leerProcesos().find((p) => p.id === id);

export function nuevoId(): number {
	const usados = new Set(leerProcesos().map((p) => p.id));
	let id = 1;
	while (usados.has(id)) id++;
	return id;
}

export function quitarProceso(p: Proceso): void {
	try { unlinkSync(archivoDe(p.id)); } catch {  }
	try { borrar(p.archivo); } catch {  }
}

const dentroDe = (madre: string, ruta: string) => {
	const rel = relative(resolve(madre), resolve(ruta));
	return rel !== "" && !rel.startsWith("..") && !/^[a-zA-Z]:/.test(rel);
};

export function ubicar(carpeta: string, raizProyectos: string | undefined): { grupo: string; parte?: string } {
	if (raizProyectos && dentroDe(raizProyectos, carpeta)) {
		const [proyecto, parte] = relative(resolve(raizProyectos), resolve(carpeta)).split(/[\\/]/);
		if (proyecto) return { grupo: proyecto, parte: parte && !parte.startsWith(".") ? parte.replace(/^\d+\s+/, "") : undefined };
	}
	return { grupo: basename(resolve(carpeta)) || carpeta };
}

export function cola(archivo: string, lineas: number): string {
	try {
		const texto = readFileSync(archivo, "utf8");
		return texto.slice(Math.max(0, texto.length - 200_000)).split(/\r?\n/).slice(-lineas).join("\n").trim();
	} catch {
		return "";
	}
}

export function puertoEn(archivo: string): number | undefined {
	let fd: number | undefined;
	try {
		fd = openSync(archivo, "r");
		const buf = Buffer.alloc(64 * 1024);
		const leidos = readSync(fd, buf, 0, buf.length, 0);
		const texto = buf.subarray(0, leidos).toString("utf8").replace(/\x1b\[[0-9;]*m/g, "");
		const m = /(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):(\d{2,5})/i.exec(texto);
		const n = m ? Number(m[1]) : NaN;
		return n > 0 && n < 65536 ? n : undefined;
	} catch {
		return undefined;
	} finally {
		if (fd !== undefined) try { closeSync(fd); } catch {  }
	}
}

function horasDeInicio(pids: number[]): Map<number, number> | undefined {
	const horas = new Map<number, number>();
	if (!pids.length || process.platform !== "win32") return horas;
	const orden = `Get-Process -Id ${pids.join(",")} -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Id) $([DateTimeOffset]::new($_.StartTime).ToUnixTimeMilliseconds())" }`;
	try {
		const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", orden], { encoding: "utf8", windowsHide: true, timeout: 15_000 });
		if (r.error || r.signal) return undefined;
		for (const linea of (r.stdout ?? "").split(/\r?\n/)) {
			const [pid, hora] = linea.trim().split(" ").map(Number);
			if (pid && hora) horas.set(pid, hora);
		}
	} catch {
		return undefined;
	}
	return horas;
}

const esElMismo = (p: Proceso, horas: Map<number, number>) => {
	const h = horas.get(p.pid);
	return h !== undefined && Math.abs(h - p.inicio) < 10_000;
};

function matar(pid: number): void {
	if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
	else try { process.kill(-pid, "SIGTERM"); } catch { try { process.kill(pid, "SIGTERM"); } catch {  } }
}

export function detenerProcesos(lista: Proceso[]): Proceso[] {
	const corriendo = lista.filter((p) => p.fin === undefined && vivo(p.pid));
	const horas = horasDeInicio(corriendo.map((p) => p.pid));
	const sinDetener = horas ? [] : corriendo;
	for (const p of lista) {
		if (p.fin !== undefined || sinDetener.includes(p)) continue;
		p.fin = Date.now();
		p.detenido = true;
		guardarProceso(p);
	}
	if (horas) for (const p of corriendo) if (process.platform !== "win32" || esElMismo(p, horas)) matar(p.pid);
	return sinDetener;
}

export const avisoSinDetener = (lista: Proceso[]) =>
	`No pude detener ${lista.map((p) => p.nombre).join(", ")}: Windows no contestó a tiempo y sigue${lista.length === 1 ? "" : "n"} corriendo. Prueba de nuevo en un momento.`;

const BUSCAR_PUERTOS = `
$procs = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate
$hijos = @{}
$nacio = @{}
foreach ($p in $procs) { $nacio[[int]$p.ProcessId] = $p.CreationDate; $k = [int]$p.ParentProcessId; if (-not $hijos.ContainsKey($k)) { $hijos[$k] = New-Object System.Collections.ArrayList }; [void]$hijos[$k].Add([int]$p.ProcessId) }
$escuchas = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue)
foreach ($raiz in $env:OA_PIDS.Split(',')) {
  if (-not $nacio.ContainsKey([int]$raiz)) { continue }
  $set = New-Object 'System.Collections.Generic.HashSet[int]'
  $cola = New-Object System.Collections.Queue
  $cola.Enqueue([int]$raiz)
  while ($cola.Count -gt 0) { $x = $cola.Dequeue(); if ($set.Add($x) -and $hijos.ContainsKey($x)) { foreach ($h in $hijos[$x]) { if ($nacio[$h] -ge $nacio[$x]) { $cola.Enqueue($h) } } } }
  $puerto = ($escuchas | Where-Object { $set.Contains([int]$_.OwningProcess) } | Sort-Object LocalPort | Select-Object -First 1).LocalPort
  if ($puerto) { "$raiz $puerto" }
}
`;

export function puertosDelSistema(pids: number[]): Promise<Map<number, number>> {
	const r = new Map<number, number>();
	if (!pids.length || process.platform !== "win32") return Promise.resolve(r);
	return new Promise((resolver) => {
		try {
			const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(BUSCAR_PUERTOS, "utf16le").toString("base64")], {
				env: { ...process.env, OA_PIDS: pids.join(",") },
				windowsHide: true,
				stdio: ["ignore", "pipe", "ignore"],
			});
			let salida = "";
			p.stdout.on("data", (d) => (salida += d));
			const fin = setTimeout(() => { try { p.kill(); } catch {  } }, 20_000);
			p.on("exit", () => {
				clearTimeout(fin);
				for (const l of salida.split(/\r?\n/)) {
					const [pid, puerto] = l.trim().split(" ").map(Number);
					if (pid && puerto) r.set(pid, puerto);
				}
				resolver(r);
			});
			p.on("error", () => resolver(r));
		} catch {
			resolver(r);
		}
	});
}

let buscando = false;
export async function completarPuertos(): Promise<void> {
	if (buscando) return;
	const pendientes = leerProcesos().filter((p) => p.fin === undefined && p.puerto === undefined && Date.now() - (p.revisado ?? 0) > 15_000);
	if (!pendientes.length) return;
	buscando = true;
	try {
		for (const p of pendientes) guardarProceso({ ...p, revisado: Date.now() });
		const puertos = await puertosDelSistema(pendientes.map((p) => p.pid));
		for (const p of pendientes) {
			const puerto = puertos.get(p.pid);
			const actual = buscarProceso(p.id);
			if (puerto && actual && actual.pid === p.pid) guardarProceso({ ...actual, puerto });
		}
	} finally {
		buscando = false;
	}
}

export function hayOtrasPestanas(): boolean {
	try {
		for (const n of readdirSync(SESIONES).filter((x) => x.endsWith(".json"))) {
			try {
				const s = JSON.parse(readFileSync(join(SESIONES, n), "utf8")) as { pid?: number };
				if (typeof s.pid === "number" && s.pid !== process.pid && vivo(s.pid)) return true;
			} catch {  }
		}
	} catch {  }
	return false;
}

export function cerrarTodos(): void {
	const lista = leerProcesos();
	if (!lista.length) return;
	const sinDetener = detenerProcesos(lista);
	for (const p of lista) if (!sinDetener.includes(p)) quitarProceso(p);
}

export function lanzarVigia(): void {
	try {
		const marca = join(CARPETA_PROCESOS, "vigia.pid");
		if (existsSync(marca) && vivo(Number(readFileSync(marca, "utf8").trim()))) return;
		const guion = join(dirname(fileURLToPath(import.meta.url)), "vigia-procesos.mjs");
		const node = /node(\.exe)?$/i.test(process.execPath) ? process.execPath : "node";
		const p = spawn(node, [guion], { detached: true, stdio: "ignore", windowsHide: true });
		p.on("error", () => {});
		p.unref();
	} catch {  }
}

export function vigilarProcesos(alCambiar: () => void): () => void {
	let vigia: FSWatcher | undefined;
	let espera: ReturnType<typeof setTimeout> | undefined;
	try {
		mkdirSync(CARPETA_PROCESOS, { recursive: true });
		vigia = watch(CARPETA_PROCESOS, () => {
			if (espera) clearTimeout(espera);
			espera = setTimeout(alCambiar, 150);
		});
		vigia.on("error", () => {});
	} catch {  }
	const reloj = setInterval(alCambiar, 5_000);
	reloj.unref();
	return () => {
		vigia?.close();
		clearInterval(reloj);
		if (espera) clearTimeout(espera);
	};
}

export function abrirEnNavegador(url: string): void {
	if (process.platform !== "win32") {
		try { spawn(process.platform === "darwin" ? "open" : "xdg-open", [url], { detached: true, stdio: "ignore" }).unref(); } catch {  }
		return;
	}
	const chrome = chromeDelEquipo();
	try {
		const p = chrome
			? spawn(chrome, [url], { detached: true, stdio: "ignore" })
			: spawn("cmd.exe", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true });
		p.on("error", () => {});
		p.unref();
	} catch {  }
}

export function vistaDeSalida(p: Proceso): { id: string; titulo: string; subtitulo: string; markdown: string } {
	const estado = p.fin === undefined ? "corriendo" : p.detenido ? "detenido" : "terminó solo";
	return {
		id: `proceso-${p.id}`,
		titulo: `PROCESO · ${p.nombre}`,
		subtitulo: `${p.grupo}${p.parte ? " · " + p.parte : ""}${p.puerto ? ` · puerto ${p.puerto}` : ""} · ${estado}`,
		markdown: `**Comando:** \`${p.comando}\`\n\n**Carpeta:** \`${p.carpeta}\`\n\n## Salida (últimas líneas)\n\n` + "```\n" + (cola(p.archivo, 200) || "(sin salida todavía)") + "\n```",
	};
}

export function duracion(ms: number): string {
	const s = Math.max(0, Math.floor(ms / 1000));
	if (s < 60) return `${s} s`;
	const m = Math.floor(s / 60);
	return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function duracionCorta(ms: number): string {
	const m = Math.floor(Math.max(0, ms) / 60_000);
	if (m < 1) return "<1 min";
	return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
