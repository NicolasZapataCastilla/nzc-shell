export const descripcion = "Recargar mientras la configuración inicial espera una cuenta: se corta la espera sin errores y se vuelve a abrir desde /ayuda.";

export const diseno = { configuracionHecha: false };

export const tuberiaFalsa = { modelo: "falsa-alfa" };

export const entorno = { LLAMA_BASE_URL: "http://127.0.0.1:9" };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Antes de empezar", 15000);
	await e.clicEn("Empezar ›");
	await e.esperarTexto("Tus cuentas de IA", 5000);
	await e.clicEn("+ Un modelo en este equipo");
	await e.esperarTexto("Configuración inicial en pausa", 8000);
	await e.tecla("esc", 600);
	await e.escribir("/reload", 400);
	await e.tecla("enter", 4000);
	await e.esperarTexto("ARCHIVOS", 15000);
	await new Promise((r) => setTimeout(r, 3000));
	e.capturar("1-despues-de-recargar");
	const p1 = e.pantalla();
	comprobar("nzc-shell sigue abierto después de recargar", p1.includes("ARCHIVOS") && p1.includes("falsa-alfa"));
	comprobar("Sin errores en pantalla", !/stale|Error|error:/i.test(p1));
	comprobar("La pausa se fue con la sesión anterior", !p1.includes("Configuración inicial en pausa"));

	await e.escribir("/ayuda", 400);
	await e.tecla("enter", 1200);
	await e.clicEn("Modelos");
	await e.esperarTexto("cuentas y puestos, paso a paso", 5000);
	await e.clicEn("cuentas y puestos, paso a paso");
	await e.esperarTexto("Antes de empezar", 5000);
	e.capturar("2-desde-ayuda");
	comprobar("Desde /ayuda se vuelve a abrir desde el principio", e.pantalla().includes("Antes de empezar"));
	await e.tecla("esc", 600);
}
