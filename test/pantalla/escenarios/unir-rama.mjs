import { writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "En la pestaña UNIR, sección RAMAS, clic en una rama con trabajo nuevo, Unir a main, confirmar, y comprobar que su guardado pasó a main y la rama se borró.";

export function preparar({ repositorio }) {
	const r = repositorio({ "notas.md": "# Prueba\n" });
	r.git("switch", "-q", "-c", "mejora");
	writeFileSync(join(r.dir, "horario.md"), "Lunes a sábado de 8 a 20.\n");
	r.git("add", "-A");
	r.git("commit", "-q", "-m", "Horario de atención");
	r.git("switch", "-q", "main");
	return r;
}

export async function correr(e, { comprobar, preparado }) {
	await e.clicEn("UNIR");
	await e.esperarTexto("mejora");
	e.capturar("pestana-unir");
	comprobar("RAMAS muestra la rama mejora con trabajo sin unir", /mejora.*sin unir/.test(e.pantalla()), e.lineas().find((l) => l.includes("mejora"))?.trim());

	await e.clicEn("mejora");
	await e.esperarTexto("Unir a main");
	e.capturar("menu-de-la-rama");
	comprobar("El menú de la rama ofrece Ver qué trae, Unir a main y Descartar", ["Ver qué trae", "Unir a main", "Descartar"].every((t) => e.pantalla().includes(t)));

	await e.clicEn("Unir a main");
	await e.esperarTexto("Sí, unir");
	e.capturar("confirmacion");
	await e.clicEn("Sí, unir");
	await e.esperarTexto("quedó unida a main", 15000);
	e.capturar("unida");
	comprobar("Avisa que la rama quedó unida a main", true);

	const enMain = preparado.git("log", "main", "--format=%s");
	comprobar("El guardado de la rama está en main", enMain.includes("Horario de atención"), enMain.trim());
	const ramas = preparado.git("branch", "--format=%(refname:short)");
	comprobar("La rama mejora se borró", !ramas.split("\n").includes("mejora"), ramas.trim());
}
