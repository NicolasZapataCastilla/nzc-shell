import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function textoOdd(raiz = RAIZ) {
	const comando = `run: node "${join(raiz, "config", "odd", "riesgo.mjs").replaceAll("\\", "/")}"`;
	return readFileSync(join(raiz, "config", "odd", "recordatorio.md"), "utf8").replace("{{RIESGO}}", comando).trim();
}

function principal() {
	if (process.env.PI_CODING_AGENT) return;
	try {
		process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: textoOdd() } }));
	} catch {
	}
}

if (process.argv[1]?.endsWith("recordar-odd.mjs")) principal();
