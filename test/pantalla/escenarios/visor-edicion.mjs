import { readFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Abrir un archivo en el visor, entrar a [ Editar ], salir con Esc y comprobar que lo que se escribe va al chat, no al archivo.";

const TEXTO = "# Prueba\n\nTexto de prueba del visor.\n";
export const preparar = ({ repositorio }) => repositorio({ "notas.md": TEXTO });

export async function correr(e, { comprobar, preparado }) {
	await e.clicEn("notas.md");
	await e.esperarTexto("Texto de prueba del visor.");
	e.capturar("archivo-en-visor");
	comprobar("El visor muestra el archivo con el botón [ Editar ]", e.pantalla().includes("[ Editar ]"));

	await e.clicEn("[ Editar ]");
	e.capturar("modo-edicion");
	const enEdicion = e.pantalla();
	comprobar("El modo edición se abre (números de línea a la vista)", /\b1\s+# Prueba/.test(enEdicion) || /\b1\s*│?\s*# Prueba/.test(enEdicion), enEdicion.split("\n").find((l) => l.includes("# Prueba"))?.trim());

	await e.tecla("esc", 800);
	e.capturar("salio-de-edicion");
	await e.escribir("hola desde el teclado", 800);
	e.capturar("escribe-en-el-chat");
	const chat = e.chat();
	comprobar("Lo escrito aparece en el cuadro del chat", chat.includes("hola desde el teclado"));
	comprobar("El archivo no cambió", readFileSync(join(preparado.dir, "notas.md"), "utf8") === TEXTO);
	for (let i = 0; i < "hola desde el teclado".length; i++) await e.tecla("retroceso", 20);
}
