export const descripcion = "/ayuda → Ayuda → Versión muestra la versión y cuatro opciones con clics: buscar una versión nueva, actualizar o instalar limpio, volver a la anterior y desinstalar; cada una dice qué escribir en una terminal con nzc-shell cerrado.";

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const abrirVersion = async (e) => {
	await e.escribir("/ayuda", 400);
	await e.tecla("enter", 1200);
	await e.clicEn("recorrido, manual, atajos");
	await e.esperarTexto("· Pi ", 5000);
	await e.clicEn("· Pi ");
	await e.esperarTexto("Buscar una versión nueva", 5000);
};

export async function correr(e, { comprobar }) {
	await abrirVersion(e);
	e.capturar("1-menu-version");
	const p1 = e.pantalla();
	comprobar("El menú Versión dice la versión y trae las cuatro opciones con ‹ Volver", p1.includes("Versión: nzc-shell") && p1.includes("‹ Volver") && ["Buscar una versión nueva", "Actualizar o instalar limpio", "Volver a la versión anterior", "Desinstalar"].every((x) => p1.includes(x)));
	await e.clicEn("Actualizar o instalar limpio");
	await e.esperarTexto("nzc actualizar", 5000);
	e.capturar("2-como-actualizar");
	comprobar("Actualizar explica las dos opciones y qué escribir", e.contiene("nzc actualizar") && e.contiene("instalar limpio"));
	await abrirVersion(e);
	await e.clicEn("Desinstalar");
	await e.esperarTexto("nzc desinstalar", 5000);
	e.capturar("3-como-desinstalar");
	comprobar("Desinstalar dice qué escribir y que tus datos se preguntan aparte", e.contiene("nzc desinstalar") && e.contiene("se preguntan aparte"));
}
