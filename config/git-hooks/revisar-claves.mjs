import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { redactSecrets } from "../../memoriam/pi/private-redaction.js";

const CEROS = /^0+$/;
const TOPE_HALLAZGOS = 15;

const git = (args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, windowsHide: true });

export function buscarClaves(diferencia) {
	const hallazgos = [];
	let archivo = "";
	let linea = 0;
	let guardado = "";
	for (const fila of diferencia.split(/\r?\n/)) {
		if (fila.startsWith("commit ")) guardado = fila.slice(7, 14);
		else if (fila.startsWith("+++ ")) archivo = fila.replace(/^\+\+\+ (b\/)?/, "");
		else if (fila.startsWith("@@")) linea = Number(/\+(\d+)/.exec(fila)?.[1] ?? 0);
		else if (fila.startsWith("+")) {
			const texto = fila.slice(1);
			const oculto = redactSecrets(texto);
			if (oculto !== texto) hallazgos.push({ archivo, linea, guardado, muestra: oculto.trim().slice(0, 120) });
			linea++;
		} else if (!fila.startsWith("-") && !fila.startsWith("\\")) linea++;
	}
	return hallazgos;
}

export function rangosDePush(entrada) {
	const rangos = [];
	for (const fila of entrada.split(/\r?\n/)) {
		const [, local, , remoto] = fila.trim().split(/\s+/);
		if (!local || CEROS.test(local)) continue;
		rangos.push(!remoto || CEROS.test(remoto) ? [local, "--not", "--remotes"] : [`${remoto}..${local}`]);
	}
	return rangos;
}

function diferenciaDe(modo) {
	if (modo === "pre-commit") return git(["diff", "--cached", "-U0", "--no-color", "--no-ext-diff"]);
	let entrada = "";
	try {
		entrada = readFileSync(0, "utf8");
	} catch {
	}
	return rangosDePush(entrada).map((r) => git(["log", "-p", "-U0", "--no-color", "--no-ext-diff", "--format=commit %H", ...r])).join("\n");
}

function principal() {
	const modo = process.argv[2];
	if (modo !== "pre-commit" && modo !== "pre-push") {
		console.error("Uso: node revisar-claves.mjs pre-commit | pre-push");
		process.exit(2);
	}
	const hallazgos = buscarClaves(diferenciaDe(modo));
	if (!hallazgos.length) return;
	const que = modo === "pre-commit" ? "Este guardado" : "Esta subida";
	console.error(`\n✖ ${que} lleva ${hallazgos.length === 1 ? "una clave" : `${hallazgos.length} claves`}. No se hace.\n`);
	for (const h of hallazgos.slice(0, TOPE_HALLAZGOS)) {
		console.error(`  * ${h.archivo}:${h.linea}${h.guardado ? ` (guardado ${h.guardado})` : ""}  ${h.muestra}`);
	}
	if (hallazgos.length > TOPE_HALLAZGOS) console.error(`  * y ${hallazgos.length - TOPE_HALLAZGOS} más`);
	console.error("\nQué hacer: saca la clave del archivo. El nombre va en .env.example (sin valor) y el valor en el .env de tu equipo, que Git no sigue.");
	if (modo === "pre-push") console.error("Si la clave ya quedó en un guardado anterior, hay que sacarla de ese guardado antes de subir: pide ayuda antes de seguir.");
	console.error("");
	process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
