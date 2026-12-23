export const descripcion = "Al elegir el modelo, cada cuenta muestra las dos versiones más nuevas de cada familia y \"Ver todos (N más)\"; ahí está la lista completa, con ‹ Volver a la corta.";

const CLAUDE = ["claude-fable-5-1", "claude-fable-5", "claude-opus-5-5", "claude-opus-5", "claude-opus-4-8", "claude-opus-4-7", "claude-sonnet-5-5", "claude-sonnet-5", "claude-sonnet-4-6", "claude-haiku-5-5", "claude-haiku-5", "claude-haiku-4-5"];

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	otros: ["claude-bridge"],
	catalogo: (modelos) => {
		const claude = modelos.providers["claude-bridge"];
		const base = claude.models[0];
		claude.models = CLAUDE.map((id) => ({ ...base, id, name: id }));
	},
};

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.esperarTexto("falsa-alfa", 15000);

	await e.clicEn("falsa-alfa", { desdeFila: e.lineas().length - 5 });
	await e.esperarTexto("Elige la cuenta", 5000);
	await e.clicEn("Claude · suscripción");
	await e.esperarTexto("Modelos de Claude", 5000);
	e.capturar("1-recientes");
	const p1 = e.pantalla();
	const desde = e.ubicar("Modelos de Claude").fila;
	const lista = e.lineas().slice(desde).join("\n");
	comprobar("Muestra las dos versiones más nuevas de cada familia", ["claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-haiku-5"].every((id) => lista.includes(id)));
	comprobar("Esconde las versiones viejas y ofrece verlas", !lista.includes("claude-opus-4-8") && !lista.includes("claude-haiku-4-5") && p1.includes("Ver todos (4 más)"));

	await e.clicEn("Ver todos (4 más)");
	await e.esperarTexto("Todos los modelos de Claude", 5000);
	e.capturar("2-todos");
	const todos = e.lineas().slice(e.ubicar("Todos los modelos de Claude").fila).join("\n");
	comprobar("Ver todos muestra también los viejos", todos.includes("claude-opus-4-8") && todos.includes("‹ Volver"));

	await e.clicEn("‹ Volver", { desdeFila: e.ubicar("Todos los modelos de Claude").fila });
	await e.esperarTexto("Modelos de Claude", 5000);
	comprobar("‹ Volver regresa a la lista corta", e.pantalla().includes("Ver todos (4 más)") && !e.pantalla().includes("Todos los modelos de Claude"));
	await e.tecla("esc");
}
