import { execFile } from "node:child_process";

const SCRIPT =
	"Add-Type -AssemblyName Microsoft.VisualBasic; " +
	"[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:OA_PAPELERA, 'OnlyErrorDialogs', 'SendToRecycleBin')";

export function aPapelera(ruta: string): Promise<boolean> {
	if (process.platform !== "win32") return Promise.resolve(false);
	return new Promise((resolver) => {
		execFile(
			"powershell.exe",
			["-NoProfile", "-NonInteractive", "-Command", SCRIPT],
			{ windowsHide: true, env: { ...process.env, OA_PAPELERA: ruta } },
			(error) => resolver(!error),
		);
	});
}
