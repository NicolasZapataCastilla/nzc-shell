import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Un hook propio con un error de escritura: el lanzador nzc dice en español qué pieza no carga y por qué; «Abrir sin ella» la aparta con un LEEME y abre nzc-shell; «Salir» no aparta nada; con todo sano, el lanzador abre como siempre.";

const HOOK_ROTO = "export default function (pi) {\n  pi.on('tool_call', (e) => {\n    if (e.toolName === 'bash' {\n  });\n}\n";
const PREGUNTA = "una pieza no carga";
const abrir = { lanzador: true, esperar: PREGUNTA, extensiones: { "mi-hook.ts": HOOK_ROTO } };
export { abrir };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "# Notas\n" });

export async function correr(e, { comprobar, preparado, abrirOtra }) {
	e.capturar("pregunta");
	comprobar("Dice en español que nzc-shell no abrió, qué pieza y por qué", e.contiene("nzc-shell no abrió porque una pieza no carga") && e.contiene("mi-hook.ts") && e.contiene("Tiene un error de escritura en la línea 3"));
	comprobar("Dice dónde la aparta y que se puede devolver", e.contiene("apartadas") && e.contiene("LEEME"));
	await e.clicEn("Abrir sin ella");
	await e.esperarTexto("ARCHIVOS", 40000);
	await new Promise((r) => setTimeout(r, 1500));
	await e.escribir("hola desde la prueba");
	await e.esperarTexto("hola desde la prueba", 5000);
	e.capturar("abierto-sin-ella");
	comprobar("Abre nzc-shell y el teclado le llega a Pi", true);
	const origen = join(e.agente, "extensions", "mi-hook.ts");
	const apartadas = join(e.casa, ".organizacion-agentica", "apartadas");
	const carpetas = existsSync(apartadas) ? readdirSync(apartadas) : [];
	const destino = carpetas[0] ? join(apartadas, carpetas[0]) : "";
	comprobar("La pieza ya no está donde Pi la carga", !existsSync(origen));
	comprobar("Quedó apartada entera, con un LEEME que dice de dónde vino", carpetas.length === 1 && readFileSync(join(destino, "mi-hook.ts"), "utf8") === HOOK_ROTO && readFileSync(join(destino, "LEEME.txt"), "utf8").includes(join(e.casa, ".organizacion-agentica", "agent", "extensions")), carpetas.join(", "));

	const otra = await abrirOtra(preparado.dir, {}, abrir);
	await otra.clicEn("Salir");
	await new Promise((r) => setTimeout(r, 2000));
	otra.capturar("salir");
	comprobar("«Salir» cierra sin abrir nzc-shell y lo dice", !otra.vive() && !otra.contiene("ARCHIVOS") && otra.contiene("no abrí nzc-shell; la pieza sigue donde estaba"));
	comprobar("«Salir» no aparta nada", existsSync(join(otra.agente, "extensions", "mi-hook.ts")) && !existsSync(join(otra.casa, ".organizacion-agentica", "apartadas")));
	await otra.cerrar();

	const sana = await abrirOtra(preparado.dir, {}, { lanzador: true });
	await sana.escribir("todo sano");
	await sana.esperarTexto("todo sano", 5000);
	sana.capturar("sano");
	comprobar("Con todo sano abre igual, sin texto del lanzador en la pantalla", sana.contiene("ARCHIVOS") && !sana.contiene("nzc:"));
}
