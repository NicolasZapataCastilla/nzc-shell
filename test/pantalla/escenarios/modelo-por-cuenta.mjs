export const descripcion = "Elegir el modelo en dos pasos: clic en el modelo de la barra muestra las cuentas con cuántos modelos tiene cada una, la del modelo en uso marcada; luego sus modelos con ‹ Volver, y elegir uno cambia el modelo y la cuenta de la barra.";

export const tuberiaFalsa = { modelo: "falsa-alfa", otros: ["claude-bridge"] };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const barra = (e) => e.pantalla().split("\n").slice(-6).join("\n");

export async function correr(e, { comprobar }) {
	await e.esperarTexto("falsa-alfa", 15000);
	const abajo = () => ({ desdeFila: e.lineas().length - 5 });

	await e.clicEn("falsa-alfa", abajo());
	await e.esperarTexto("Elige la cuenta", 5000);
	e.capturar("1-cuentas");
	const p1 = e.pantalla();
	comprobar("Las cuentas salen una por fila, con su vía y cuántos modelos tiene", p1.includes("Claude · suscripción · 2 modelos") && /Tubería falsa \(pruebas\) · \S+ · 2 modelos/.test(p1));
	comprobar("Ningún modelo suelto en el primer paso", !p1.includes("claude-bridge/falsa-beta") && !p1.includes("tuberia-falsa/falsa-alfa"));
	comprobar("La cuenta del modelo en uso viene marcada", /★ Tubería falsa/.test(p1));

	await e.clicEn("Claude · suscripción");
	await e.esperarTexto("Modelos de Claude", 5000);
	e.capturar("2-modelos-de-claude");
	const p2 = e.pantalla();
	comprobar("El segundo paso muestra ‹ Volver y los modelos de esa cuenta, sin proveedor delante", p2.includes("‹ Volver") && p2.includes("falsa-beta") && !p2.includes("claude-bridge/"));

	await e.clicEn("‹ Volver");
	await e.esperarTexto("Elige la cuenta", 5000);
	comprobar("‹ Volver regresa a las cuentas", e.pantalla().includes("Claude · suscripción · 2 modelos"));

	await e.clicEn("Claude · suscripción");
	await e.esperarTexto("Modelos de Claude", 5000);
	await e.clicEn("falsa-beta", { desdeFila: e.ubicar("Modelos de Claude").fila });
	await e.esperarQueSeVaya("Modelos de Claude", 5000);
	const fin = Date.now() + 5000;
	while (!barra(e).includes("falsa-beta") && Date.now() < fin) await new Promise((r) => setTimeout(r, 200));
	e.capturar("3-modelo-elegido");
	const b3 = barra(e);
	comprobar("La barra muestra el modelo elegido y su cuenta", b3.includes("falsa-beta") && b3.includes("⇄ Claude"));

	await e.clicEn("falsa-beta", abajo());
	await e.esperarTexto("Elige la cuenta", 5000);
	comprobar("Al volver a abrir, la marca está en la cuenta nueva", /★ Claude · suscripción/.test(e.pantalla()));
	await e.tecla("esc");
}
