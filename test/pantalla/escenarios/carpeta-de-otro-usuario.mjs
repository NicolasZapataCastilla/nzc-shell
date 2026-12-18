import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";

export const descripcion = "Un proyecto con Git de otro usuario de Windows: el aviso al abrir y la pestaña GIT dicen la causa y ofrecen ▶ Confiar en esta carpeta; Cancelar no cambia nada; con «Sí, confiar en ella», GIT muestra la rama y la historia del proyecto.";

const aparte = mkdtempSync(join(tmpdir(), "nzc-ajeno-global-"));
const global = join(aparte, "gitconfig");
writeFileSync(global, "");

export const entorno = { GIT_TEST_ASSUME_DIFFERENT_OWNER: "1", GIT_CONFIG_GLOBAL: global };
export const limpiar = () => borrarCarpeta(aparte, { reintentos: 5, espera: 300 });

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "# Semana 1\n" }, "Práctica");

const confiadas = () => readFileSync(global, "utf8");

export async function correr(e, { comprobar }) {
	await e.esperarTexto("otro usuario de Windows", 40000);
	e.capturar("aviso-al-abrir");
	comprobar("Al abrir, el aviso dice que la carpeta es de otro usuario", e.contiene("otro usuario de Windows") && !e.contiene("actívalo en la pestaña GIT"));

	await e.clicEn("GIT");
	await e.esperarTexto("Confiar en esta carpeta", 15000);
	e.capturar("pestana-git");
	comprobar("GIT dice la causa, sin «ya contiene otros proyectos» ni ▶ Activar Git", e.contiene("De otro usuario") && e.contiene("hasta que confíes") && !e.contiene("ya contiene otros") && !e.contiene("Activar Git"));

	await e.clicEn("▶ Confiar en esta carpeta");
	await e.esperarTexto("Sí, confiar en ella", 15000);
	e.capturar("confirmar");
	comprobar("La ventana explica por qué Git la protege y cómo se quita", e.contiene("repositorio ajeno") && e.contiene("safe.directory"));
	await e.clicEn("Cancelar");
	await new Promise((r) => setTimeout(r, 1500));
	comprobar("Cancelar no cambia nada", !confiadas().includes("safe") && e.contiene("Confiar en esta carpeta"));

	await e.clicEn("▶ Confiar en esta carpeta");
	await e.esperarTexto("Sí, confiar en ella", 15000);
	await e.clicEn("Sí, confiar en ella");
	await e.esperarTexto("sigues con su historia", 15000);
	await e.esperarTexto("Inicio", 15000);
	e.capturar("confiada");
	comprobar("Queda como de confianza solo esa carpeta", /\[safe\][\s\S]*directory = .*Práctica/.test(confiadas()) && !confiadas().includes("*"), confiadas());
	comprobar("GIT muestra la rama y el primer guardado del proyecto", e.contiene("main") && e.contiene("Inicio") && !e.contiene("De otro usuario"));
}
