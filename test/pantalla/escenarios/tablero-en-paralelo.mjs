import { writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Tablero en paralelo: dos trabajadores con título propio y el acuerdo del principal; AGENTES AHORA muestra a cada uno con su título, en curso, con qué hace según su herramienta y ■ detener; ▦ ver el tablero lo abre en el visor con las tarjetas y la nota, y se actualiza hasta el final; detener a uno pide confirmación, el otro termina y el principal recibe el tablero final y el aviso de que la persona detuvo al primero.";

const RESULT = "Hecho.\n\nRESULT\nstatus: done\nsummary: listo\nfiles: none\nrisks: none\nnext: none";
const usar = (nombre, argumentos) => ({ modelo: "falsa-beta", demora: 4000, herramienta: { nombre, argumentos } });
const ACUERDO = "Each file holds one lowercase word and a final newline.";

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{
			modelo: "falsa-alfa",
			herramienta: {
				nombre: "delegar",
				argumentos: {
					motivo: "escribir_en_paralelo",
					acuerdo: ACUERDO,
					tareas: [
						{ puesto: "trabajador", titulo: "Archivo uno", encargo: "Write a.txt with the word uno.", archivos: ["a.txt"] },
						{ puesto: "trabajador", titulo: "Archivo dos", encargo: "Write b.txt with the word dos.", archivos: ["b.txt"] },
					],
				},
			},
		},
		usar("tablero", { accion: "nota", texto: "Assumed no trailing spaces." }),
		usar("read", { path: "README.md" }),
		{ modelo: "falsa-beta", texto: RESULT, demora: 9000 },
		{ modelo: "falsa-beta", texto: RESULT, demora: 9000 },
		{ modelo: "falsa-alfa", texto: "Listo: delegación terminada." },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Prueba\n" });

const resultadoDeDelegar = (tuberia) =>
	(tuberia.pedidos.filter((p) => p.modelo === "falsa-alfa").at(-1)?.mensajes ?? [])
		.filter((m) => m.role === "tool")
		.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)))
		.find((t) => t.includes("Delegated")) ?? "";

export async function correr(e, { comprobar, tuberia }) {
	writeFileSync(join(e.agente, "reparto.json"), JSON.stringify({ activo: "Diario", repartos: { Diario: { trabajador: { ocupa: "tuberia-falsa/falsa-beta" } } } }));
	await e.esperarTexto("ARCHIVOS", 15000);
	await e.escribir("Escribe a.txt y b.txt en paralelo");
	await e.tecla("enter", 500);
	await e.esperarTexto("deja una nota en el tablero", 30000);
	await e.esperarTexto("lee README.md", 10000);
	const p1 = e.pantalla();
	e.capturar("1-dos-en-curso");
	comprobar("AGENTES AHORA muestra a cada trabajador con el título de su tarjeta, en curso", /trabajador: Archivo uno[^\n]*\n?[^\n]*en curso/.test(p1) && /trabajador: Archivo dos[^\n]*\n?[^\n]*en curso/.test(p1));
	comprobar("Qué hace cada uno sale de su herramienta, sin que marque estados", p1.includes("deja una nota en el tablero") && p1.includes("lee README.md"));
	comprobar("Cada uno trae su ■ detener", (p1.match(/■ detener/g) ?? []).length === 2);

	await e.clicEn("▦ ver el tablero");
	await e.esperarTexto("TABLERO DE TAREAS", 5000);
	await e.esperarTexto("Assumed no trailing spaces.", 10000).catch(() => {});
	e.capturar("1b-tablero-en-el-visor");
	const v1 = e.zona("visor");
	comprobar("▦ ver el tablero abre la vista con las dos tarjetas en curso y la nota", v1.includes("En curso (2)") && v1.includes("Archivo uno") && v1.includes("Archivo dos") && e.contiene("Assumed no trailing spaces.", "visor"));

	await e.clicEn("■ detener");
	await e.esperarTexto("¿Detener a trabajador?", 5000);
	e.capturar("2-confirmar");
	comprobar("Detener pide confirmación y ofrece dejarlo trabajar", e.pantalla().includes("Detener a trabajador (los demás siguen)") && e.pantalla().includes("Dejarlo trabajar"));
	await e.clicEn("Detener a trabajador (los demás siguen)");
	await e.esperarTexto("falló", 10000);
	const p3 = e.pantalla();
	e.capturar("3-uno-detenido");
	comprobar("El detenido queda como falló y el otro sigue en curso", p3.includes("falló") && /trabajador: Archivo \S+[^\n]*\n?[^\n]*en curso/.test(p3));

	await e.esperarTexto("Listo: delegación terminada.", 60000);
	e.capturar("4-terminado");
	const v4 = e.zona("visor");
	comprobar("La vista del tablero queda con el final: terminó, una hecha y la detenida aparte", v4.includes("La delegación terminó") && v4.includes("Hecho (1)") && v4.includes("No terminó (1)"));
	const r = resultadoDeDelegar(tuberia);
	comprobar("El principal recibe 1 de 2 terminadas", r.includes("1/2 finished"));
	comprobar("El informe del detenido dice que lo detuvo la persona", r.includes("la persona lo detuvo desde AGENTES AHORA"));
	comprobar("El principal recibe el tablero final: los dos títulos, hecha la que terminó y la nota", r.includes("Task board at the end") && r.includes("trabajador: Archivo uno") && r.includes("trabajador: Archivo dos") && r.includes("[done]") && r.includes("note: Assumed no trailing spaces."));
	comprobar("La tarjeta del detenido dice que no terminó", r.includes("now: did not finish: se detuvo"));
	const pidieron = tuberia.pedidos.filter((p) => p.modelo === "falsa-beta");
	const primeros = pidieron.map((p) => JSON.stringify(p.mensajes));
	comprobar("Los subagentes recibieron la herramienta tablero y la regla liviana", pidieron.length >= 2 && pidieron.every((p) => p.herramientas.includes("tablero")) && primeros.every((t) => t.includes("task board") && t.includes("Do not wait for the other helpers")));
	comprobar("Cada encargo trae el acuerdo del principal como algo ya decidido", primeros.every((t) => t.includes("Decided by the lead") && t.includes(ACUERDO)));
}
