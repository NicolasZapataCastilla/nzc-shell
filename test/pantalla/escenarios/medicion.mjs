export const descripcion = "Medición base desde POSTULANTES: ▶ Medir en el menú de falsa-beta, la confirmación con lo que hace y su costo, la tarea fija corrida por la tubería falsa (5 de 6 errores corregidos) y las cualidades en su ficha.";

const INFORME = [
	"# Informe de horas de marzo",
	"",
	"Resumen de las horas registradas en datos.csv.",
	"",
	"## Horas por persona",
	"",
	"| Persona | Horas | Primer registro |",
	"|---|---|---|",
	"| Ana | 5 | 02/03/2026 |",
	"| Bruno | 6 | 03/03/2026 |",
	"| Carla | 10 | 09/03/2026 |",
	"| **Total** | **22** | |",
	"",
	"## Actividades",
	"",
	"La actividad con más horas fue Redacción, con 13 horas.",
	"",
	"Revisión sumó 8 horas.",
	"",
].join("\n");
const HALLAZGOS = "* La fecha de Ana decía 05/03/2026.\n* Bruno tenía 7 horas; son 6.\n* Carlos debía ser Carla.\n* «mas» y «Redaccion» llevan tilde.\n";
const escribir = (path, content) => ({ modelo: "falsa-beta", herramienta: { nombre: "write", argumentos: { path, content } } });

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ modelo: "falsa-beta", herramienta: { nombre: "read", argumentos: { path: "datos.csv" } } },
		escribir("informe.md", INFORME),
		escribir("hallazgos.md", HALLAZGOS),
		{ modelo: "falsa-beta", texto: "Listo: corregí el informe y anoté los hallazgos." },
	],
};

export const abrir = { filas: 70 };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.esperarTexto("falsa-alfa", 15000);
	await e.clicEn("ORQ");
	await e.esperarTexto("POSTULANTES", 10000);
	await e.clicEn("POSTULANTES");
	await e.esperarTexto("▾ POSTULANTES", 5000);
	await e.clicEn("▸ falsa-beta");
	await e.esperarTexto("▾ falsa-beta", 5000);
	const fila = () => e.ubicar("local", { desdeFila: e.ubicar("▾ falsa-beta").fila }).fila;
	await e.clic(fila(), 6);
	await e.esperarTexto("▶ Medir: indicativo", 5000);
	e.capturar("1-menu-del-postulante");
	const p1 = e.pantalla();
	comprobar("El menú del postulante ofrece medir: indicativo (1 corrida) y medido (3 corridas)", p1.includes("▶ Medir: indicativo (1 corrida)") && p1.includes("▶ Medir: medido (3 corridas)"));

	await e.clicEn("▶ Medir: indicativo");
	await e.esperarTexto("¿Medir falsa-beta?", 5000);
	e.capturar("2-confirmacion");
	comprobar("La confirmación dice qué hace, que califica el código y su costo (primera vez, local)", e.contiene("Califica el código", "chat") && e.contiene("primera medición", "chat") && e.contiene("corre en tu equipo", "chat"));

	await e.clicEn("Medir", { desdeFila: e.ubicar("¿Medir falsa-beta?").fila + 1 });
	await e.esperarTexto("Medición de falsa-beta", 60000);
	e.capturar("3-aviso-del-resultado");
	comprobar("El aviso dice el resultado: 5 de 6 errores corregidos", e.pantalla().includes("5 de 6 errores corregidos"));

	await e.clic(fila(), 6);
	await e.esperarTexto("Ver la ficha", 5000);
	await e.clicEn("Ver la ficha");
	await e.esperarTexto("Indicativo", 5000);
	e.capturar("4-cualidades-en-la-ficha");
	const p4 = e.pantalla();
	comprobar("La ficha muestra sus cualidades: indicativo, criterio con lo que se le escapó y atajos", p4.includes("Indicativo") && p4.includes("5 de 6 errores") && p4.includes("Atajos: ninguno"));
}
