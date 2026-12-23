export const descripcion = "Con el cupo de 5 horas de Claude simulado al 96 % y un modelo de esa cuenta en uso: el aviso al abrir; un pedido pide confirmación con Seguir o Esperar, y Esperar deja el texto en el cuadro sin enviarlo.";

export const entorno = { OA_USO_SIMULADO: "96,40,30,72" };

export const tuberiaFalsa = { proveedor: "claude-bridge", modelo: "falsa-alfa" };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Cupo de Claude en el tope", 15000);
	e.capturar("aviso-al-abrir");
	const p1 = e.zona("chat").replace(/\s+/g, " ");
	comprobar("Avisa al abrir que el cupo de 5 horas está en el tope, con su reinicio", /5 horas al 96 %/.test(p1) && /reinicia (mañana )?a las/.test(p1));
	const barra = e.pantalla().split("\n").slice(-6).join("\n");
	comprobar("La barra marca sub y muestra las ventanas de Claude (5h al 96 %, 7d al 40 %)", /\bsub\b/.test(barra) && barra.includes("96%") && barra.includes("40%"));

	await e.escribir("pedido de prueba del cupo");
	await e.tecla("enter", 2500);
	await e.esperarTexto("Esperar", 10000);
	e.capturar("confirmacion");
	const p2 = e.pantalla();
	comprobar("El pedido pide confirmación con Seguir o Esperar", p2.includes("Seguir") && p2.includes("Esperar") && p2.includes("¿Enviar este pedido igual?"));

	await e.clicEn("Esperar");
	await e.esperarTexto("Pedido en espera", 10000);
	e.capturar("en-espera");
	const p3 = e.pantalla();
	comprobar("Avisa que el pedido quedó en espera", p3.includes("Pedido en espera"));
	comprobar("El texto volvió al cuadro, sin enviarse", p3.includes("pedido de prueba del cupo"));
}
