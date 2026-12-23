import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const BASE = join(homedir(), ".organizacion-agentica");
const PROCESOS = join(BASE, "procesos");
const SESIONES = join(BASE, "sesiones");
const MARCA = join(PROCESOS, "vigia.pid");

const vivo = (pid) => {
	try { process.kill(pid, 0); return true; } catch (e) { return e?.code === "EPERM"; }
};
const leer = (carpeta, filtro) => {
	try {
		return readdirSync(carpeta).filter(filtro).flatMap((n) => {
			try { return [JSON.parse(readFileSync(join(carpeta, n), "utf8"))]; } catch { return []; }
		});
	} catch { return []; }
};

try {
	if (existsSync(MARCA) && vivo(Number(readFileSync(MARCA, "utf8").trim()))) process.exit(0);
	writeFileSync(MARCA, String(process.pid), "utf8");
} catch { process.exit(0); }

const salir = () => {
	try { if (readFileSync(MARCA, "utf8").trim() === String(process.pid)) unlinkSync(MARCA); } catch {  }
	process.exit(0);
};

function horas(pids) {
	const r = new Map();
	if (!pids.length || process.platform !== "win32") return r;
	const orden = `Get-Process -Id ${pids.join(",")} -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Id) $([DateTimeOffset]::new($_.StartTime).ToUnixTimeMilliseconds())" }`;
	const s = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", orden], { encoding: "utf8", windowsHide: true, timeout: 15_000 });
	if (s.error || s.signal) return undefined;
	for (const l of (s.stdout ?? "").split(/\r?\n/)) {
		const [pid, h] = l.trim().split(" ").map(Number);
		if (pid && h) r.set(pid, h);
	}
	return r;
}

function revisar() {
	const procesos = leer(PROCESOS, (n) => /^\d+\.json$/.test(n));
	if (!procesos.length) return salir();
	const pestanas = leer(SESIONES, (n) => n.endsWith(".json")).filter((s) => typeof s.pid === "number" && vivo(s.pid));
	if (pestanas.length) return;
	const corriendo = procesos.filter((p) => p.fin === undefined && vivo(p.pid));
	const h = horas(corriendo.map((p) => p.pid));
	if (!h) return;
	for (const p of corriendo) {
		if (process.platform !== "win32") {
			try { process.kill(-p.pid, "SIGTERM"); } catch { try { process.kill(p.pid, "SIGTERM"); } catch {  } }
			continue;
		}
		const inicio = h.get(p.pid);
		if (inicio !== undefined && Math.abs(inicio - p.inicio) < 10_000) {
			spawnSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
		}
	}
	for (const p of procesos) {
		try { unlinkSync(join(PROCESOS, `${p.id}.json`)); } catch {  }
		try { unlinkSync(p.archivo); } catch {  }
	}
	salir();
}

setInterval(revisar, 10_000);
