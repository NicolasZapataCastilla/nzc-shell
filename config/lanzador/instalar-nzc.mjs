import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BOM = String.fromCharCode(0xfeff);

export function textosDeAtajos() {
	const cmd = [
		"@echo off",
		"setlocal",
		'for %%i in ("%~dp0..") do set "NZC_SHELL_CARPETA=%%~fi"',
		'set "NZC_V="',
		'if exist "%~dp0..\\actual.txt" set /p NZC_V=<"%~dp0..\\actual.txt"',
		"if not defined NZC_V (",
		"  echo nzc: no hay una version activa de nzc-shell. Vuelve a correr su instalador, instalar.ps1. 1>&2",
		"  exit /b 1",
		")",
		'"%~dp0..\\versiones\\%NZC_V%\\node\\node.exe" "%~dp0..\\versiones\\%NZC_V%\\nzc-shell\\config\\lanzador\\nzc.mjs" %*',
		"exit /b %errorlevel%",
	];
	const sh = [
		"#!/bin/sh",
		'd=$(cd "$(dirname "$0")/.." && (pwd -W 2>/dev/null || pwd))',
		'v=$(head -n 1 "$d/actual.txt" 2>/dev/null | tr -d "\\r\\n ")',
		'if [ -z "$v" ]; then echo "nzc: no hay una versión activa de nzc-shell. Vuelve a correr su instalador, instalar.ps1." >&2; exit 1; fi',
		'NZC_SHELL_CARPETA="$d"; export NZC_SHELL_CARPETA',
		'n="$d/versiones/$v/node/node.exe"; [ -f "$n" ] || n="$d/versiones/$v/node/node"',
		'exec "$n" "$d/versiones/$v/nzc-shell/config/lanzador/nzc.mjs" "$@"',
	];
	const ps1 = [
		"# Arranque del perfil de nzc-shell en Windows Terminal: carga el de la versión del puntero (actual.txt).",
		"# Lo escribe config/lanzador/instalar-nzc.mjs.",
		"$carpetaDeNzcShell = Split-Path $PSScriptRoot",
		"$versionDeNzcShell = (Get-Content -LiteralPath (Join-Path $carpetaDeNzcShell 'actual.txt') -TotalCount 1).Trim()",
		"$env:NZC_SHELL_CARPETA = $carpetaDeNzcShell",
		'. (Join-Path $carpetaDeNzcShell "versiones\\$versionDeNzcShell\\nzc-shell\\config\\windows-terminal\\iniciar.ps1")',
	];
	return {
		"nzc.cmd": `${cmd.join("\r\n")}\r\n`,
		nzc: `${sh.join("\n")}\n`,
		"iniciar.ps1": `${BOM}${ps1.join("\r\n")}\r\n`,
	};
}

export function crearAtajos(carpeta) {
	mkdirSync(carpeta, { recursive: true });
	const escritos = [];
	for (const [nombre, texto] of Object.entries(textosDeAtajos())) {
		const ruta = join(carpeta, nombre);
		if (existsSync(ruta) && readFileSync(ruta, "utf8") === texto) continue;
		writeFileSync(ruta, texto);
		if (nombre === "nzc") chmodSync(ruta, 0o755);
		escritos.push(nombre);
	}
	return escritos;
}

if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
	const carpeta = process.argv[2];
	if (!carpeta) {
		console.error("Uso: node config/lanzador/instalar-nzc.mjs <carpeta bin>");
		process.exit(1);
	}
	const escritos = crearAtajos(carpeta);
	console.log(escritos.length ? `escritos: ${escritos.join(", ")}` : "ya estaban");
}
