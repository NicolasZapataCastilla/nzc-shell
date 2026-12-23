import { guardarDiseno, leerDiseno } from "./diseno.ts";
import { espaciosDeProyectos } from "./espacios-lista.ts";
import { modoElegido } from "./modo.ts";
import { leerPersona } from "./persona.ts";
import { listarProyectos } from "./proyectos.ts";

export type IdPaso = "modelos" | "proyectos" | "acompanar" | "permisos" | "firma" | "recorrido" | "conocerte" | "proyecto";
export type PasoInicial = { id: IdPaso; titulo: string; hecho: boolean };

const TITULOS: Readonly<Record<IdPaso, string>> = {
	modelos: "Tus cuentas y modelos",
	proyectos: "Tu carpeta Proyectos",
	acompanar: "Cómo acompañarte",
	permisos: "Qué te pregunta antes de actuar",
	firma: "Tu firma en los guardados",
	recorrido: "El recorrido",
	conocerte: "Que nzc-shell te conozca",
	proyecto: "Tu primer proyecto",
};

export const primerosPasos = (hechos: Record<IdPaso, boolean | undefined>): PasoInicial[] =>
	(Object.keys(TITULOS) as IdPaso[]).flatMap((id) => (hechos[id] === undefined ? [] : [{ id, titulo: TITULOS[id], hecho: hechos[id] }]));

function yaTuvoProyecto(anotado: boolean): boolean {
	if (anotado) return true;
	if (!listarProyectos().length) return false;
	guardarDiseno({ primerProyecto: true });
	return true;
}

export function leerPrimerosPasos(firma: boolean | undefined): PasoInicial[] {
	const diseno = leerDiseno();
	const persona = leerPersona();
	return primerosPasos({
		modelos: !!diseno.configuracionHecha,
		proyectos: !!process.env.OA_PROYECTOS?.trim() || espaciosDeProyectos().length > 0,
		acompanar: !!persona.acompanar,
		permisos: modoElegido(),
		firma,
		recorrido: !!diseno.recorridoVisto?.length,
		conocerte: !!persona.sobreTi,
		proyecto: yaTuvoProyecto(!!diseno.primerProyecto),
	});
}
