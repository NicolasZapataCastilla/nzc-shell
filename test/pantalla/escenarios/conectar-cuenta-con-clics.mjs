import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../../../lib/borrar.ts";

export const descripcion = "Conectar una cuenta desde /ayuda con clics: ‹ Volver, ChatGPT como suscripción, que deja su enlace en el chat y lo copia entero con [ Copiar enlace ], las claves de API más usadas y «Otro proveedor…», que abre la lista completa también con clics; una clave de DeepSeek se pega fuera del chat, la cuenta aparece en CUENTAS y en la elección del modelo, y se desconecta con clics, sin escribir /logout.";

const copiado = join(tmpdir(), `nzc-portapapeles-${process.pid}.txt`);
export const entorno = { OA_PORTAPAPELES: copiado };

export const tuberiaFalsa = { modelo: "falsa-alfa" };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const abrirConectar = async (e) => {
	await e.escribir("/ayuda", 400);
	await e.tecla("enter", 1200);
	await e.clicEn("Modelos");
	await e.esperarTexto("Conectar una cuenta", 5000);
	await e.clicEn("Conectar una cuenta");
	await e.esperarTexto("Otro proveedor…", 5000);
};

export async function correr(e, { comprobar }) {
	await e.esperarTexto("falsa-alfa", 15000);
	await abrirConectar(e);
	await e.clicEn("ChatGPT · suscripción Plus o Pro");
	await e.esperarTexto("Browser login", 8000);
	await e.clicEn("Browser login");
	await e.esperarTexto("Para entrar en ChatGPT, copia este enlace", 8000);
	e.capturar("0-enlace-en-el-chat");
	comprobar("ChatGPT deja su enlace en el chat y la ventana dice que está ahí", e.contiene("https://auth.openai.com/", "chat") && e.pantalla().includes("Copia el enlace y ábrelo en tu navegador"));
	await e.escribir("codigo-de-prueba", 400);
	comprobar("Lo que se pega entra en el campo de la ventana", e.contiene("> codigo-de-prueba"));
	await e.clicEn("[ Copiar enlace ]");
	await e.esperarTexto("✓ Copiado", 5000);
	e.capturar("0b-enlace-copiado");
	const enlace = existsSync(copiado) ? readFileSync(copiado, "utf8") : "";
	if (existsSync(copiado)) borrar(copiado);
	comprobar("El botón copia el enlace entero, en una sola línea, y no toca lo escrito", /^https:\/\/auth\.openai\.com\/oauth\/authorize\?\S+originator=nzc-shell\S*$/.test(enlace) && e.contiene("> codigo-de-prueba"));
	await e.tecla("esc", 800);
	await e.esperarTexto("Se canceló la conexión con ChatGPT", 5000);
	await abrirConectar(e);
	e.capturar("1-lista-con-clics");
	const p1 = e.pantalla();
	comprobar("La lista trae ‹ Volver, ChatGPT como suscripción, DeepSeek con clave y la lista completa de Pi", p1.includes("‹ Volver") && p1.includes("ChatGPT · suscripción Plus o Pro") && p1.includes("DeepSeek · clave de API") && p1.includes("Otro proveedor… · la lista completa"));
	comprobar("No ofrece la vía anterior de OpenAI", !p1.includes("legacy"));
	await e.clicEn("Otro proveedor…");
	await e.esperarTexto("Todos los proveedores", 5000);
	e.capturar("1b-lista-completa");
	comprobar("«Otro proveedor…» abre la lista completa con clics, sin escribir /login", e.pantalla().includes("entras con tu cuenta") && !e.contiene("/login"));
	await e.clicEn("‹ Volver");
	await e.esperarTexto("DeepSeek · clave de API", 5000);

	await e.clicEn("DeepSeek · clave de API");
	await e.esperarTexto("Pega tu clave de API de DeepSeek", 5000);
	await e.escribir("clave-de-prueba", 500);
	await e.tecla("enter", 1500);
	await e.esperarTexto("DeepSeek quedó conectada", 8000);
	e.capturar("2-conectada");
	const auth = join(e.agente, "auth.json");
	comprobar("Pi guardó la clave en su carpeta, y la clave no quedó en el chat", existsSync(auth) && readFileSync(auth, "utf8").includes("deepseek") && !e.contiene("clave-de-prueba", "chat"));

	await e.clicEn("MAIN");
	const fin = Date.now() + 8000;
	while (!e.contiene("DeepSeek", "panel") && Date.now() < fin) await new Promise((r) => setTimeout(r, 200));
	e.capturar("3-en-cuentas");
	comprobar("DeepSeek aparece en CUENTAS", e.contiene("○ DeepSeek", "panel"));

	await e.clicEn("falsa-alfa", { desdeFila: e.lineas().length - 5 });
	await e.esperarTexto("Elige la cuenta", 5000);
	e.capturar("4-en-la-eleccion-del-modelo");
	comprobar("DeepSeek aparece al elegir el modelo, como cuenta por API", /DeepSeek · API · \d+ modelos?/.test(e.pantalla()));
	await e.tecla("esc", 800);

	await e.escribir("/ayuda", 400);
	await e.tecla("enter", 1200);
	await e.clicEn("Modelos");
	await e.esperarTexto("Desconectar una cuenta", 5000);
	await e.clicEn("Desconectar una cuenta");
	await e.esperarTexto("DeepSeek · clave de API", 5000);
	e.capturar("5-desconectar-con-clics");
	comprobar("Desconectar lista con clics las cuentas guardadas, sin escribir /logout", !e.contiene("/logout"));
	await e.clicEn("DeepSeek · clave de API");
	await e.esperarTexto("DeepSeek quedó desconectada", 8000);
	e.capturar("6-desconectada");
	comprobar("Pi quitó la clave de su carpeta", !readFileSync(auth, "utf8").includes("deepseek"));
}
