import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const CARPETA = dirname(fileURLToPath(import.meta.url)).replaceAll("\\", "/");
export const HOOKS = [
	{ evento: "UserPromptSubmit", script: "frenar-claves.mjs" },
	{ evento: "SessionStart", script: "recordar-odd.mjs" },
];

export function conHook(ajustes, carpeta = CARPETA) {
	const hooks = { ...(ajustes.hooks ?? {}) };
	let cambio = false;
	for (const { evento, script } of HOOKS) {
		const lista = hooks[evento] ?? [];
		if (lista.some((g) => (g.hooks ?? []).some((h) => typeof h.command === "string" && h.command.includes(script)))) continue;
		hooks[evento] = [...lista, { hooks: [{ type: "command", command: `node "${carpeta}/${script}"`, timeout: 10 }] }];
		cambio = true;
	}
	return cambio ? { ...ajustes, hooks } : undefined;
}

function principal() {
	const archivo = process.env.NZC_CLAUDE_SETTINGS ?? join(homedir(), ".claude", "settings.json");
	let ajustes = {};
	if (existsSync(archivo)) {
		try {
			ajustes = JSON.parse(readFileSync(archivo, "utf8"));
		} catch {
			console.log("No pude leer la configuración de Claude Code (no es JSON válido): no la cambio.");
			return 1;
		}
	}
	const nuevo = conHook(ajustes);
	if (!nuevo) {
		console.log("ya estaba");
		return 0;
	}
	mkdirSync(dirname(archivo), { recursive: true });
	if (existsSync(archivo)) copyFileSync(archivo, `${archivo}.antes-de-instalar`);
	writeFileSync(archivo, `${JSON.stringify(nuevo, null, 2)}\n`);
	console.log("activado");
	return 0;
}

if (process.argv[1]?.endsWith("activar-hook.mjs")) process.exit(principal());
