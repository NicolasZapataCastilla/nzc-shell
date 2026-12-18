import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { asignacionesDePowerShell } from "../lib/sesiones.ts";

const valores = ["C:\\Users\\Ana\\Proyectos", "C:\\Users\\O'Brien\\x", "C:\\Users\\O‘Brien\\x", "C:\\Users\\O’Brien\\x", "a‚b‛c", "''’’", "$env:USERPROFILE; Write-Output roto"];

test("cada valor llega a la pestaña tal cual, con apóstrofos rectos o tipográficos", { skip: process.platform !== "win32" && "solo en Windows" }, () => {
	const variables = Object.fromEntries(valores.map((v, i) => [`OA_PRUEBA_${i}`, v]));
	const lectura = valores.map((_, i) => `[Console]::Out.WriteLine($env:OA_PRUEBA_${i})`).join("; ");
	const orden = `${asignacionesDePowerShell(variables)}[Console]::OutputEncoding = [Text.Encoding]::UTF8; ${lectura}`;
	const salida = execFileSync("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(orden, "utf16le").toString("base64")], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
	assert.deepEqual(salida.trim().split(/\r?\n/), valores);
});

test("sin variables no agrega nada a la orden", () => {
	assert.equal(asignacionesDePowerShell({}), "");
});
