import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Conectar una cuenta desde la configuración inicial: una clave de DeepSeek con clics, en una ventana fuera del chat, que vuelve a Tus cuentas de IA con la cuenta recién conectada; \"Otro proveedor…\" abre la lista completa con clics y ‹ Volver regresa; un modelo de este equipo pide los datos de llama.cpp en una ventana y cancelar vuelve a las cuentas; el recorrido espera.";

export const diseno = { configuracionHecha: false, recorridoVisto: [] };

export const tuberiaFalsa = { modelo: "falsa-alfa" };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Antes de empezar", 15000);
	await e.clicEn("Empezar ›");
	await e.esperarTexto("Tus cuentas de IA", 5000);
	comprobar("Antes de conectar hay una sola cuenta", e.pantalla().includes("✓ tuberia-falsa") && !e.pantalla().includes("deepseek"));
	await e.clicEn("+ Una clave de API");
	await e.esperarTexto("¿De qué proveedor es la clave?", 5000);
	e.capturar("1-proveedores-con-clics");
	const p1 = e.pantalla();
	comprobar("La lista de claves se elige con clics y deja la lista completa de Pi al final", p1.includes("DeepSeek · clave de API") && p1.includes("Otro proveedor…"));
	comprobar("El recorrido no se abre encima mientras se conecta", !p1.includes("Bienvenido a nzc-shell"));

	await e.clicEn("DeepSeek · clave de API");
	await e.esperarTexto("Pega tu clave de API de DeepSeek", 5000);
	e.capturar("2-clave-fuera-del-chat");
	comprobar("La clave se pide en una ventana que dice que no pasa por el chat", e.pantalla().includes("no pasa por el chat"));
	await e.escribir("clave-de-prueba", 500);
	await e.tecla("enter", 1500);

	await e.esperarTexto("Tus cuentas de IA", 15000);
	e.capturar("3-vuelve-sola");
	const p3 = e.pantalla();
	comprobar("La ventana vuelve sola en Tus cuentas de IA", p3.includes("Paso 1 de 4"));
	comprobar("Muestra la cuenta recién conectada junto a la que ya estaba", p3.includes("recién conectada") && p3.includes("✓ tuberia-falsa"));
	comprobar("El aviso de pausa se quitó", !p3.includes("Configuración inicial en pausa"));
	const auth = join(e.agente, "auth.json");
	comprobar("Pi guardó la credencial en su carpeta de la prueba", existsSync(auth) && readFileSync(auth, "utf8").includes("deepseek"));

	await e.clicEn("+ Una suscripción");
	await e.esperarTexto("¿Qué suscripción?", 5000);
	comprobar("La suscripción de ChatGPT se ofrece con un clic", e.pantalla().includes("ChatGPT · suscripción Plus o Pro"));
	await e.clicEn("Otro proveedor…");
	await e.esperarTexto("Todos los proveedores", 5000);
	e.capturar("3b-lista-completa-con-clics");
	const p3b = e.pantalla();
	comprobar("Otro proveedor abre la lista completa con clics, sin escribir /login", p3b.includes("‹ Volver") && p3b.includes("entras con tu cuenta") && !p3b.includes("/login"));
	await e.clicEn("‹ Volver");
	await e.esperarTexto("¿Qué suscripción?", 5000);
	comprobar("‹ Volver regresa a la lista corta", e.pantalla().includes("ChatGPT · suscripción Plus o Pro") && !e.pantalla().includes("Todos los proveedores"));
	await e.tecla("esc", 800);
	await e.esperarTexto("Tus cuentas de IA", 5000);
	await e.clicEn("+ Un modelo en este equipo");
	await e.esperarTexto("Dirección del servidor de llama.cpp", 8000);
	await new Promise((r) => setTimeout(r, 800));
	e.capturar("3c-modelo-local");
	comprobar("Un modelo de este equipo pide los datos de llama.cpp en una ventana, sin mandar a escribir /login ni /llama", !e.contiene("/login") && !e.contiene("/llama"));
	await e.tecla("esc", 1200);
	await e.esperarTexto("Tus cuentas de IA", 8000);
	comprobar("Cancelar la ventana de llama.cpp vuelve a Tus cuentas de IA, sin pausa", e.pantalla().includes("Paso 1 de 4") && !e.pantalla().includes("Configuración inicial en pausa"));
	await e.tecla("esc", 800);
	await e.esperarTexto("Bienvenido a nzc-shell", 8000);
	comprobar("Al cerrar la ventana, recién entonces aparece el recorrido", e.pantalla().includes("Bienvenido a nzc-shell"));
}
