import { writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Barra con dos cuentas: ⇄ abre el consumo de las cuentas conectadas, elegir Claude muestra sus ventanas (96 %) sin cambiar el modelo, y el nombre del reparto abre sus repartos.";

export const entorno = { OA_USO_SIMULADO: "96,40,30,72" };

export const tuberiaFalsa = { modelo: "falsa-alfa", otros: ["claude-bridge"] };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const barra = (e) => e.pantalla().split("\n").slice(-6).join("\n");

export async function correr(e, { comprobar }) {
	await e.esperarTexto("falsa-alfa", 15000);
	writeFileSync(join(e.agente, "reparto.json"), JSON.stringify({ activo: "Diario", repartos: { Diario: {}, Ahorro: {} } }));
	const fin = Date.now() + 8000;
	while (!barra(e).includes("Diario") && Date.now() < fin) await new Promise((r) => setTimeout(r, 200));
	e.capturar("1-barra");
	const b1 = barra(e);
	comprobar("La fila 1 termina con el nombre del reparto", b1.includes("Diario"));
	comprobar("El botón de la cuenta dice la del modelo en uso (la tubería falsa), sin ventanas leídas", b1.includes("⇄ Tubería falsa") && /5h ▱+ —/.test(b1));

	await e.clic(e.ubicar("⇄").fila, e.ubicar("⇄").columna + 1);
	await e.esperarTexto("Consumo de las cuentas conectadas", 5000);
	e.capturar("2-consumo-de-las-cuentas");
	const p2 = e.pantalla();
	comprobar("El menú lista las dos cuentas con su consumo", p2.includes("Claude: 5 horas al 96 % · 7 días al 40 % (simulado)") && p2.includes("Tubería falsa (pruebas) (en uso): sin lectura de su cuenta"));
	await e.clicEn("Claude: 5 horas");
	await e.esperarQueSeVaya("Consumo de las cuentas conectadas", 5000);
	e.capturar("3-viendo-claude");
	const b3 = barra(e);
	comprobar("La barra mira las ventanas de Claude y lo marca con 👁", b3.includes("⇄ Claude 👁") && b3.includes("96%") && b3.includes("40%"));
	comprobar("En la barra angosta (64 columnas) caben la asignación y el gasto", b3.includes("Diario") && b3.includes("$0.000"));
	comprobar("El modelo no cambió", b3.includes("falsa-alfa"));

	await e.clic(e.ubicar("Diario", { desdeFila: e.lineas().length - 5 }).fila, e.ubicar("Diario", { desdeFila: e.lineas().length - 5 }).columna + 1);
	await e.esperarTexto("Usar \"Ahorro\"", 5000);
	e.capturar("4-asignaciones-desde-la-barra");
	comprobar("Clic en el nombre de la asignación abre las asignaciones, dice cuál usas y ofrece la otra", e.contiene('Ahora usas "Diario"', "chat") && e.contiene('Usar "Ahorro"', "chat"));
	await e.tecla("esc");
}
