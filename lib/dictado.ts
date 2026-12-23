import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { literalDePowerShell } from "./literal-powershell.ts";
import { lugaresDeLaSesion } from "../config/lanzador/aislado.mjs";
import { lanzarSuelto } from "./lanzar.ts";

export function rutaHandy(lugares: { handy: string } | undefined = lugaresDeLaSesion()): string {
	return lugares?.handy ?? join(dirname(getAgentDir()), "handy", "handy.exe");
}

export function dictadoDisponible(): boolean {
	return process.platform === "win32" && existsSync(rutaHandy());
}

const ENTORNO_HANDY = { ...process.env, HANDY_DISABLE_UPDATER: "1" };

export function abrirConElEntorno(): void {
	const sesiones = join(getAgentDir(), "dictado-sesiones");
	mkdirSync(sesiones, { recursive: true });
	const vigilante = Buffer.from(guionVigilante(rutaHandy(), sesiones, process.pid), "utf16le").toString("base64");
	const neutra = literalDePowerShell(getAgentDir());
	const lanzador = `Start-Process powershell -WindowStyle Hidden -WorkingDirectory ${neutra} -ArgumentList '-NoProfile','-WindowStyle','Hidden','-EncodedCommand','${vigilante}'`;
	void lanzarSuelto("powershell", ["-NoProfile", "-EncodedCommand", Buffer.from(lanzador, "utf16le").toString("base64")], { detached: false, cwd: getAgentDir() });
}

export function guionVigilante(exe: string, sesiones: string, pidPi: number): string {
	return `
$exe = ${literalDePowerShell(exe)}
$carpeta = ${literalDePowerShell(sesiones)}
$pidPi = ${pidPi}
New-Item -ItemType File -Force -Path (Join-Path $carpeta $pidPi) | Out-Null
$abierto = Get-Process handy -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }
if (-not $abierto) { $env:HANDY_DISABLE_UPDATER = '1'; Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe) }
Wait-Process -Id $pidPi -ErrorAction SilentlyContinue
Remove-Item (Join-Path $carpeta $pidPi) -ErrorAction SilentlyContinue
$otros = Get-ChildItem $carpeta -File | Where-Object { Get-Process -Id ([int]$_.Name) -ErrorAction SilentlyContinue }
if (-not $otros) { Get-Process handy -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe } | Stop-Process -Force }
`;
}

export function alternarDictado(): void {
	void lanzarSuelto(rutaHandy(), ["--toggle-transcription"], { env: ENTORNO_HANDY });
}
