import { readFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Colores en el modo edición: en caja.ts la palabra export tiene otro color que el texto normal; tras escribir en esa línea y esperar, recupera su color; al guardar, el archivo no tiene códigos de color; en tarea.cmd (lenguaje que Pi no colorea) el texto va con el color normal.";

const CAJA = "// nota de la caja\nexport const totalDeCaja = 42;\n";
const TAREA = "REM nota de la tarea\nset valor=1\n";

let carpeta;
export const preparar = ({ repositorio }) => {
	const p = repositorio({ "caja.ts": CAJA, "tarea.cmd": TAREA, "vacio.ts": "" });
	carpeta = p.dir;
	return p;
};

export async function correr(e, { comprobar }) {
	await e.clicEn("caja.ts");
	await e.esperarTexto("[ Editar ]");
	await e.clicEn("[ Editar ]");
	await e.esperarTexto("EDITANDO");
	e.capturar("1-caja-en-edicion");
	const normal = e.colorDe("totalDeCaja");
	const palabraClave = e.colorDe("export");
	comprobar("La palabra clave tiene otro color que el texto normal", !!palabraClave && palabraClave !== normal, `${palabraClave} y ${normal}`);
	comprobar("El comentario tiene su propio color", e.colorDe("nota de la caja") !== normal);

	await e.clicEn("totalDeCaja");
	await e.escribir("X", 1200);
	e.capturar("2-tras-escribir-y-esperar");
	comprobar("Tras la pausa, la línea cambiada recupera sus colores", e.colorDe("export") === palabraClave && e.pantalla().includes("tXotalDeCaja"));

	await e.tecla("ctrl+s", 1000);
	const guardado = readFileSync(join(carpeta, "caja.ts"), "utf8");
	comprobar("Lo guardado es el texto puro, sin códigos de color", guardado === CAJA.replace("totalDeCaja", "tXotalDeCaja") && !guardado.includes("\u001b"));

	await e.clicEn("tarea.cmd");
	await e.esperarTexto("set valor=1");
	await e.clicEn("[ Editar ]");
	await e.esperarTexto("EDITANDO");
	e.capturar("3-batch-en-edicion");
	const colores = `${e.colorDe("nota de la tarea")}, ${e.colorDe("set valor")} y ${normal}`;
	comprobar("Un lenguaje que Pi no colorea va con el color de texto normal", e.colorDe("nota de la tarea") === normal && e.colorDe("set valor") === normal, colores);
	await e.tecla("esc", 500);

	await e.clicEn("vacio.ts");
	await e.esperarTexto("[ Editar ]");
	await e.clicEn("[ Editar ]");
	await e.esperarTexto("EDITANDO");
	await e.escribir("export const sumaDeVacio = 1;", 1200);
	e.capturar("4-vacio-tras-escribir");
	const enVacio = `${e.colorDe("export")} y ${e.colorDe("sumaDeVacio")}`;
	comprobar("Un archivo que empezó vacío toma color al escribir en él", !!e.colorDe("export") && e.colorDe("export") !== e.colorDe("sumaDeVacio"), enVacio);
	await e.tecla("esc", 500);
}
