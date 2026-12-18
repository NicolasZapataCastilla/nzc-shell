import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const TIPOS = ["feat", "fix", "docs", "refactor", "test", "chore", "perf"];
const CONVENCIONAL = new RegExp(String.raw`^(${TIPOS.join("|")})(\([^()\s]+\))?!?: \S`);
const DEL_ENTORNO = /^(Unir la rama |Propósito |Inicio del proyecto|Merge |Revert |fixup! |squash! |amend! )/;

export function titulo(mensaje) {
	return (
		mensaje
			.split(/\r?\n/)
			.find((l) => l.trim() && !l.startsWith("#"))
			?.trim() ?? ""
	);
}

export function mensajeValido(mensaje) {
	const t = titulo(mensaje);
	return CONVENCIONAL.test(t) || DEL_ENTORNO.test(t);
}

function esProducto() {
	try {
		return execFileSync("git", ["config", "--local", "--get", "nzc.terminosInternos"], { encoding: "utf8" }).trim() !== "";
	} catch {
		return false;
	}
}

function principal() {
	const archivo = process.argv[2];
	if (!archivo || !esProducto()) return 0;
	const mensaje = readFileSync(archivo, "utf8");
	if (mensajeValido(mensaje)) return 0;
	console.error(`✗ El guardado no se hizo: el mensaje debe empezar con su tipo (${TIPOS.join(", ")}), por ejemplo "feat: título de la pestaña con el nombre de la conversación" o "fix(memoria): la búsqueda no encontraba tildes". Un "!" antes de los dos puntos marca un cambio que obliga a hacer algo.`);
	console.error(`  Mensaje recibido: ${titulo(mensaje) || "(vacío)"}`);
	return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(principal());
