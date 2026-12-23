import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";

export const descripcion = "Una carpeta con Git de otro usuario de Windows: Crear proyecto → Monolítico · un solo trabajo no se ofrece, el aviso dice que primero hay que confiar en ella y no se escribe nada; con ▶ Confiar en esta carpeta y «Sí, confiar en ella», Crear proyecto sigue, su historia queda igual y el pedido del mapa queda en el cuadro.";

const casa = mkdtempSync(join(tmpdir(), "nzc-traer-ajeno-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));
const global = join(casa, "gitconfig");
writeFileSync(global, "");

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "", GIT_TEST_ASSUME_DIFFERENT_OWNER: "1", GIT_CONFIG_GLOBAL: global };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const preparar = ({ repositorio }) => repositorio({ "programa.js": "console.log(1);\n" }, "código-de-otro");

const historia = (dir) => execFileSync("git", ["-c", `safe.directory=${dir.replace(/\\/g, "/")}`, "log", "--format=%s"], { cwd: dir, encoding: "utf8" }).trim();

export async function correr(e, { comprobar, preparado }) {
	const dir = preparado.dir;
	const antes = historia(dir);
	await e.esperarTexto("Sin proyecto", 40000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("primero confía en ella", 15000);
	e.capturar("1-sin-confiar");
	comprobar("Dice que primero hay que confiar en la carpeta", e.contiene("otro usuario de Windows: primero confía en ella", "chat"));
	comprobar("No ofrece un solo trabajo ni sigue con un proyecto con partes", !e.contiene("¿Para qué vas a usar esta carpeta?") && !e.contiene("Proyecto nuevo: nombre"));
	comprobar("No escribió nada en la carpeta", !existsSync(join(dir, "proyecto.json")) && !existsSync(join(dir, "0_Memoria")) && !existsSync(join(dir, "AGENTS.md")));

	await e.clicEn("GIT");
	await e.esperarTexto("Confiar en esta carpeta", 15000);
	await e.clicEn("▶ Confiar en esta carpeta");
	await e.esperarTexto("Sí, confiar en ella", 15000);
	await e.clicEn("Sí, confiar en ella");
	await e.esperarTexto("sigues con su historia", 15000);

	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 15000);
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("código-de-otro · sin", 20000);
	await e.esperarTexto("Lee este proyecto una vez y deja su mapa", 8000).catch(() => {});
	e.capturar("2-confiada-y-traida");
	comprobar("Ya confiada, queda como proyecto", /👤 código-de-otro · sin/.test(e.pantalla()));
	comprobar("Su historia queda igual", historia(dir) === antes, `${antes} → ${historia(dir)}`);
	comprobar("El pedido del mapa queda escrito en el cuadro", e.contiene("Lee este proyecto una vez y deja su mapa", "chat"));
}
