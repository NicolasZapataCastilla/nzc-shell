import { writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "💾 Guardar cambios con una clave en el código y luego con un comentario que cuenta historia: no guarda, avisa el motivo y el visor muestra el detalle; corregido, guarda.";

const claveFalsa = () => "sk-" + "Ab1".repeat(11);
const comentario = (t) => "/" + "/ " + t;

export const preparar = ({ repositorio }) => repositorio({ "app.ts": "export const total = 1;\n" });

async function guardarConBoton(e) {
	await e.clicEn("💾 Guardar cambios");
	await e.esperarTexto("Nombre de este guardado", 40000);
	vioElSugerido ||= e.contiene("Sugerido: «");
	await e.tecla("enter", 2500);
}
let vioElSugerido = false;

export async function correr(e, { comprobar, preparado }) {
	await e.clicEn("GIT");
	await e.esperarTexto("💾 Guardar cambios");

	writeFileSync(join(preparado.dir, "app.ts"), `export const total = 1;\nexport const apiKey = "${claveFalsa()}";\n`);
	await guardarConBoton(e);
	await e.esperarTexto("NO SE GUARDÓ", 15000);
	e.capturar("frenado-por-clave");
	const p1 = e.pantalla();
	comprobar("La ventana del nombre muestra el sugerido", vioElSugerido);
	comprobar("Avisa que no se guardó y por qué (lleva una clave)", p1.includes("No se guardó") && p1.includes("lleva una clave"));
	comprobar("El visor muestra el detalle con el archivo y la línea", p1.includes("app.ts:2"));
	comprobar("No aparece el comando de Git ni los avisos de saltos de línea", !p1.includes("Command failed") && !p1.includes("LF will be replaced"));
	comprobar("La clave no se ve en la pantalla", !p1.includes(claveFalsa()));

	writeFileSync(join(preparado.dir, "app.ts"), `${comentario("Decisión del usuario: total fijo.")}\nexport const total = 2;\n`);
	await guardarConBoton(e);
	await e.esperarTexto("historia", 15000);
	e.capturar("frenado-por-historia");
	const p2 = e.pantalla();
	comprobar("Con un comentario que cuenta historia, tampoco guarda y lo dice", p2.includes("No se guardó") && p2.includes("historia") && p2.includes("app.ts:1"));

	writeFileSync(join(preparado.dir, "app.ts"), `${comentario("El total es fijo: lo pide el cálculo del cierre de caja.")}\nexport const total = 2;\n`);
	await guardarConBoton(e);
	await e.esperarTexto("Cambios guardados", 15000);
	e.capturar("guardado");
	comprobar("Corregido, guarda y lo avisa", true);
	const ultimo = preparado.git("log", "-1", "--format=%s");
	comprobar("El guardado quedó en el historial", ultimo.trim() !== "Inicio", ultimo.trim());
}
