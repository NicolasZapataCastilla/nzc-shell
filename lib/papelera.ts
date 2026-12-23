import { execFile } from "node:child_process";
import { lstatSync } from "node:fs";

const SCRIPT = (accion: "DeleteFile" | "DeleteDirectory") =>
	"Add-Type -AssemblyName Microsoft.VisualBasic; " +
	`[Microsoft.VisualBasic.FileIO.FileSystem]::${accion}($env:OA_PAPELERA, 'OnlyErrorDialogs', 'SendToRecycleBin')`;

export function aPapelera(ruta: string): Promise<boolean> {
	if (process.platform !== "win32") return Promise.resolve(false);
	let carpeta: boolean;
	try {
		carpeta = lstatSync(ruta).isDirectory();
	} catch {
		return Promise.resolve(false);
	}
	return new Promise((resolver) => {
		execFile(
			"powershell.exe",
			["-NoProfile", "-NonInteractive", "-Command", SCRIPT(carpeta ? "DeleteDirectory" : "DeleteFile")],
			{ windowsHide: true, env: { ...process.env, OA_PAPELERA: ruta } },
			(error) => resolver(!error),
		);
	});
}
