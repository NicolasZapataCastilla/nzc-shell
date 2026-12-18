import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Conectar una cuenta desde la configuración inicial: la ventana deja /login escrito, espera con un aviso, y al guardar la clave vuelve sola con la cuenta recién conectada; el recorrido espera.";

export const diseno = { configuracionHecha: false, recorridoVisto: [] };

export const tuberiaFalsa = { modelo: "falsa-alfa" };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Antes de empezar", 15000);
	await e.clicEn("Empezar ›");
	await e.esperarTexto("Tus cuentas de IA", 5000);
	comprobar("Antes de conectar hay una sola cuenta", e.pantalla().includes("✓ tuberia-falsa") && !e.pantalla().includes("deepseek"));
	await e.clicEn("+ Una clave de API");
	await e.esperarQueSeVaya("Tus cuentas de IA", 5000);
	await e.esperarTexto("Configuración inicial en pausa", 5000);
	e.capturar("1-login-escrito-y-en-pausa");
	const p1 = e.pantalla();
	comprobar("Deja /login escrito, avisa que sigue sola y queda en pausa en el panel", p1.includes("/login") && p1.includes("sigue sola") && p1.includes("Configuración inicial en pausa"));
	comprobar("El recorrido no se abre encima mientras se conecta", !p1.includes("Bienvenido a nzc-shell"));

	await e.tecla("enter", 1500);
	await e.esperarTexto("Sign in with an API key", 5000);
	await e.tecla("abajo", 500);
	await e.tecla("enter", 1500);
	await e.escribir("deepseek", 800);
	e.capturar("2-login-de-pi");
	await e.tecla("enter", 1500);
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
	await e.esperarTexto("Configuración inicial en pausa", 5000);
	for (let k = 0; k < 6; k++) await e.tecla("retroceso", 120);
	await e.escribir("/ayuda", 400);
	await e.tecla("enter", 1200);
	await e.clicEn("Modelos");
	await e.esperarTexto("cuentas y puestos, paso a paso", 5000);
	e.capturar("4-ayuda-modelos");
	await e.clicEn("cuentas y puestos, paso a paso");
	await e.esperarTexto("Tus cuentas de IA", 5000);
	e.capturar("5-retoma-donde-quedo");
	const p5 = e.pantalla();
	comprobar("Desde /ayuda retoma en Tus cuentas de IA, sin volver a empezar", p5.includes("Paso 1 de 4") && !p5.includes("Antes de empezar"));
	comprobar("Al retomar se quita la pausa", !p5.includes("Configuración inicial en pausa"));
	await e.tecla("esc", 800);
	await e.esperarTexto("Bienvenido a nzc-shell", 8000);
	comprobar("Al cerrar la ventana, recién entonces aparece el recorrido", e.pantalla().includes("Bienvenido a nzc-shell"));
}
