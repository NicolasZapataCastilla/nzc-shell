import { existsSync } from "node:fs";
import { join } from "node:path";

export function chromeDelEquipo(env: NodeJS.ProcessEnv = process.env, existe: (ruta: string) => boolean = existsSync): string | undefined {
	if (process.platform !== "win32") return undefined;
	return [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA]
		.filter((base): base is string => Boolean(base))
		.map((base) => join(base, "Google", "Chrome", "Application", "chrome.exe"))
		.find((ruta) => existe(ruta));
}
