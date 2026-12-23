import { readFileSync } from "node:fs";
import { redactSecrets } from "../../memoriam/pi/private-redaction.js";

const MOTIVO =
	"Este mensaje lleva una clave y no se mandó a la IA. Pon la clave en el .env de su conexión " +
	"(0_Memoria\\conexiones\\<herramienta>\\.env; CREDENCIALES.md dice cómo) y vuelve a escribir el mensaje sin ella.";

export function respuestaPara(mensaje) {
	if (typeof mensaje !== "string" || redactSecrets(mensaje) === mensaje) return undefined;
	return { decision: "block", reason: MOTIVO, hookSpecificOutput: { hookEventName: "UserPromptSubmit", suppressOriginalPrompt: true } };
}

function principal() {
	if (process.env.PI_CODING_AGENT) return;
	let entrada;
	try {
		entrada = JSON.parse(readFileSync(0, "utf8"));
	} catch {
		return;
	}
	const r = respuestaPara(entrada?.prompt);
	if (r) process.stdout.write(JSON.stringify(r));
}

if (process.argv[1]?.endsWith("frenar-claves.mjs")) principal();
