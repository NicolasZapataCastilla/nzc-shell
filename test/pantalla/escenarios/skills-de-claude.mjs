export const descripcion = "Carpeta con .claude/skills: nzc-shell pregunta si se confía y dice que trae skills de Claude Code; con \"Confiar solo esta vez\" el modelo recibe la skill entre las disponibles.";

export const tuberiaFalsa = { modelo: "falsa-alfa", guion: [{ texto: "Hola, la veo." }] };

const SKILL = "---\nname: revisar-pedidos\ndescription: Revisa los pedidos del equipo de prueba antes de enviarlos.\n---\nRevisa cada pedido.\n";

export const preparar = ({ repositorio }) => repositorio({ ".claude/skills/revisar-pedidos/SKILL.md": SKILL, "CLAUDE.md": "# Reglas\n", "notas.md": "notas\n" }, "de-claude");

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("Trae skills de Claude Code", 20000);
	e.capturar("1-pregunta");
	comprobar("Pregunta si se confía y nombra la carpeta de skills", e.pantalla().includes("¿Confías en esta carpeta?") && e.pantalla().includes(".claude"));
	await e.clicEn("Confiar solo esta vez");
	await e.esperarTexto("Escribe aquí lo que necesitas", 15000);
	await new Promise((r) => setTimeout(r, 1500));
	await e.escribir("Hola");
	await e.tecla("enter", 500);
	await e.esperarTexto("Hola, la veo.", 60000);
	e.capturar("2-con-la-skill");
	const enviado = JSON.stringify(tuberia.pedidos.at(-1)?.mensajes ?? []);
	comprobar("El modelo recibe la skill de Claude Code entre las disponibles", enviado.includes("revisar-pedidos") && enviado.includes("Revisa los pedidos del equipo de prueba"), enviado.slice(0, 200));
}
