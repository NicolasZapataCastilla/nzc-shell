import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";

export const descripcion = "Lo que falta del inicio a quien ya usaba nzc-shell: pide la firma y, con Esc, la deja pendiente; la ventana «Último paso: crea tu primer proyecto»; Ahora no la deja en PRIMEROS PASOS; la firma se da desde la lista; Tu primer proyecto abre el menú de siempre y, creado el proyecto, PRIMEROS PASOS desaparece";

const casa = mkdtempSync(join(tmpdir(), "nzc-primero-"));
mkdirSync(join(casa, "Proyectos"));
mkdirSync(join(casa, ".organizacion-agentica"));
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [join(casa, "Proyectos")] }));
const global = join(casa, "gitconfig");

export const entorno = { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "", OA_PAPELERA_DE_PRUEBA: "1", GIT_AUTHOR_NAME: null, GIT_AUTHOR_EMAIL: null, GIT_CONFIG_GLOBAL: global };

export const diseno = { primerProyecto: false };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" }, "mi-trabajo");

export async function correr(e, { comprobar }) {
	await e.esperarTexto("¿Con qué nombre quieres firmar", 15000);
	e.capturar("1-firma");
	await e.tecla("esc", 800);
	await e.esperarTexto("Último paso: crea tu primer proyecto", 10000);
	e.capturar("2-primer-proyecto");
	comprobar("La ventana ofrece crearlo o dejarlo para después", e.contiene("Crear mi primer proyecto") && e.contiene("Ahora no"));
	await e.clicEn("Ahora no");
	await e.esperarTexto("Queda pendiente en PRIMEROS PASOS", 8000);
	await e.esperarTexto("6/8", 8000);
	e.capturar("3-pendientes");
	comprobar("PRIMEROS PASOS muestra la firma y el primer proyecto", e.contiene("○ Tu firma en los guardados", "panel") && e.contiene("○ Tu primer proyecto", "panel"));

	await e.clicEn("Tu firma en los guardados");
	await e.esperarTexto("¿Con qué nombre quieres firmar", 8000);
	await e.escribir("Ana Prueba");
	await e.tecla("enter", 800);
	await e.esperarTexto("¿Y tu correo?", 8000);
	await e.tecla("enter", 800);
	await e.esperarTexto("7/8", 15000);
	comprobar("La firma se da desde la lista y queda en Git", readFileSync(global, "utf8").includes("Ana Prueba") && !e.contiene("Tu firma en los guardados", "panel"));

	await e.clicEn("Tu primer proyecto");
	await e.esperarTexto("Todavía no hay proyectos: crea el primero", 10000);
	await e.clicEn("＋ Crear proyecto");
	await e.esperarTexto("Monolítico · un solo trabajo", 8000);
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("¿La mueves a Monolítico?", 8000);
	await e.clicEn("Moverla a");
	await e.esperarTexto("es tu proyecto", 30000);
	const fin = Date.now() + 12000;
	while (e.contiene("PRIMEROS PASOS", "panel") && Date.now() < fin) await new Promise((r) => setTimeout(r, 300));
	e.capturar("4-creado");
	comprobar("El proyecto queda en Monolítico y la pestaña trabaja ahí", existsSync(join(casa, "Proyectos", "Monolítico", "mi-trabajo", "notas.md")));
	comprobar("Con todo hecho, PRIMEROS PASOS desaparece y ninguna ventana queda encima", !e.contiene("PRIMEROS PASOS", "panel") && !e.contiene("Último paso", "chat"));
}
