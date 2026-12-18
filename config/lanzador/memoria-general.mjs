import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, renameSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { borrarTodo } from "../instalacion/borrar.mjs";

export const carpetaDeMemoriaGeneral = (casa = homedir()) => join(casa, ".organizacion-agentica", "memoria");

const ARCHIVOS = ["memoriam-vigencia.json", "memoriam-candado.json", "versiones-corregidas.json", "engram.db-wal", "engram.db"];

export function motorAbierto() {
	if (process.platform !== "win32") return false;
	const r = spawnSync("tasklist", ["/NH", "/FO", "CSV"], { encoding: "utf8", windowsHide: true, timeout: 10_000 });
	return /"(memoriam|engram)\.exe"/i.test(r.stdout ?? "");
}

export function llevarMemoriaGeneral({ casa = homedir(), enUso = motorAbierto } = {}) {
	const nueva = carpetaDeMemoriaGeneral(casa);
	if (existsSync(join(nueva, "engram.db"))) return { estado: "lista" };
	const vieja = join(casa, ".engram");
	if (!existsSync(join(vieja, "engram.db"))) return { estado: "nueva" };
	if (enUso()) return { estado: "despues" };
	const paso = `${nueva}.llevando`;
	borrarTodo(paso);
	mkdirSync(paso, { recursive: true });
	const llevados = ARCHIVOS.filter((n) => existsSync(join(vieja, n)));
	for (const n of llevados) {
		copyFileSync(join(vieja, n), join(paso, n));
		if (statSync(join(paso, n)).size !== statSync(join(vieja, n)).size) {
			borrarTodo(paso);
			throw new Error(`la copia de ${n} no quedó entera`);
		}
	}
	mkdirSync(nueva, { recursive: true });
	for (const n of llevados) renameSync(join(paso, n), join(nueva, n));
	borrarTodo(paso);
	return { estado: "llevada", desde: vieja, hasta: nueva, archivos: llevados };
}
