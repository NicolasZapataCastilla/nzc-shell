export const descripcion = "La sección CUENTAS de MAIN: una fila por cuenta conectada con su consumo en el mismo formato, la del modelo en uso marcada con ●; clic en otra la muestra en la barra con 👁 sin cambiar el modelo, y clic en la del modelo en uso vuelve a ella.";

export const entorno = { OA_USO_SIMULADO: "96,40,30,72" };

export const tuberiaFalsa = { modelo: "falsa-alfa", otros: ["claude-bridge"] };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const barra = (e) => e.pantalla().split("\n").slice(-6).join("\n");
const esperar = async (cond, ms = 5000) => {
	const fin = Date.now() + ms;
	while (!cond() && Date.now() < fin) await new Promise((r) => setTimeout(r, 200));
};

export async function correr(e, { comprobar }) {
	await e.esperarTexto("falsa-alfa", 15000);
	await e.clicEn("MAIN");
	await e.esperarTexto("CUENTAS", 5000);
	await esperar(() => e.contiene("5h 96% · 7d 40% (simulado)", "panel"));
	e.capturar("1-seccion-cuentas");
	comprobar("CUENTAS cuenta las dos cuentas conectadas", /CUENTAS\s+2/.test(e.zona("panel")));
	comprobar("Claude sale con sus ventanas en el formato corto", e.contiene("○ Claude", "panel") && e.contiene("5h 96% · 7d 40% (simulado)", "panel"));
	comprobar("La cuenta del modelo en uso va marcada con ● y dice que no hay lectura", e.contiene("● Tubería falsa (pruebas)", "panel") && e.contiene("sin lectura", "panel"));

	await e.clicEn("○ Claude");
	await esperar(() => barra(e).includes("⇄ Claude 👁"));
	e.capturar("2-claude-en-la-barra");
	const b2 = barra(e);
	comprobar("Clic en Claude la muestra en la barra con 👁", b2.includes("⇄ Claude 👁") && b2.includes("96%"));
	comprobar("El modelo no cambió", b2.includes("falsa-alfa"));
	comprobar("La fila de Claude lleva el 👁", e.contiene("Claude 👁", "panel"));

	await e.clicEn("● Tubería falsa");
	await esperar(() => !barra(e).includes("👁"));
	e.capturar("3-de-vuelta-a-la-cuenta-en-uso");
	comprobar("Clic en la cuenta en uso vuelve a ella en la barra", !barra(e).includes("👁") && barra(e).includes("⇄ Tubería falsa"));
}
