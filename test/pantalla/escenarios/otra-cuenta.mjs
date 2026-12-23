export const descripcion = "Con la tubería falsa como modelo y el cupo de Claude simulado al 96 %: el pedido se envía sin confirmación, la respuesta llega y la barra muestra falsa-alfa, sin sub y sin las ventanas de Claude.";

export const entorno = { OA_USO_SIMULADO: "96,40,30,72" };

export const tuberiaFalsa = { modelo: "falsa-alfa", guion: [{ texto: "Hola, te responde la tubería falsa." }] };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("falsa-alfa", 15000);
	e.capturar("al-abrir");
	const barra = e.pantalla().split("\n").slice(-6).join("\n");
	comprobar("La barra muestra el modelo en uso, falsa-alfa", barra.includes("falsa-alfa"));
	comprobar("La barra no marca sub: la tubería falsa no es una suscripción", !/\bsub\b/.test(barra));
	comprobar("Las ventanas de la barra no muestran el 96 % de Claude", !barra.includes("96%"));

	await e.escribir("hola tubería");
	await e.tecla("enter", 2500);
	await e.esperarTexto("te responde la tubería falsa", 20000);
	e.capturar("respuesta");
	const p = e.pantalla();
	comprobar("No pidió confirmación por el cupo de Claude", !p.includes("¿Enviar este pedido igual?"));
	comprobar("La respuesta de la tubería falsa llegó al chat", p.includes("te responde la tubería falsa"));
	comprobar("La tubería falsa recibió el pedido", tuberia.pedidos.some((x) => JSON.stringify(x.mensajes).includes("hola tubería")));
}
