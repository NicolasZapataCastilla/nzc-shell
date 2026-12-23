import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { literalDePowerShell } from "../lib/literal-powershell.ts";

const RAROS = ["O'Brien", "O\u2019Brien", "a\u2018b\u201Ac\u201Bd", "x\u2019; Write-Output COLADO; \u2019", "$env:USERNAME `n"];

test("un nombre con cualquier comilla llega entero a PowerShell y no corre como orden", { skip: process.platform !== "win32" && "solo en Windows" }, () => {
	const guion = RAROS.map((t) => `[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(${literalDePowerShell(t)}))`).join("; ");
	const salida = execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(guion, "utf16le").toString("base64")], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
	assert.deepEqual(salida.trim().split(/\r?\n/).map((l) => Buffer.from(l, "base64").toString("utf8")), RAROS);
});
