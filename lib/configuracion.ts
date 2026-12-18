import { NOMBRE_INICIAL, ponerPaso } from "./editar-reparto.ts";
import type { Ficha } from "./orquestacion.ts";
import type { ArchivoReparto, Nivel } from "./reparto.ts";

export type Tarjeta = { id: string; nivel: Nivel; titulo: string; hace: string; conviene: string; puestos: string[] };
export type Eleccion = { ocupa: string; esfuerzo?: string };

const SERVICIO = "servicio";

const TEXTOS: Readonly<Record<string, { hace: string; conviene: string }>> = {
	principal: { hace: "Conversa contigo, decide cómo resolver cada pedido, reparte el trabajo y te entrega lo comprobado.", conviene: "El mejor criterio." },
	verificador: { hace: "Revisa el trabajo terminado sin haberlo hecho y busca lo que está mal antes de que llegue a ti.", conviene: "Buen criterio, y un modelo de otra familia que el que hizo el trabajo." },
	explorador: { hace: "Lee archivos y busca en la web, y devuelve un resumen corto.", conviene: "Rápido y barato." },
	trabajador: { hace: "Hace una parte del trabajo, solo lo asignado, y comprueba su parte.", conviene: "Barato y obediente." },
	[SERVICIO]: { hace: "Tareas pequeñas: anotar en qué va cada trabajo, nombrar cada guardado y responder tus preguntas rápidas (/btw).", conviene: "El más barato." },
};
const CONVIENE_POR_NIVEL: Readonly<Record<Nivel, string>> = { direccion: "El mejor criterio.", control: "Buen criterio.", ejecucion: "Barato y obediente.", servicio: "El más barato." };

export const SOLO_MODELO = new Set(["redactor"]);

export const ESFUERZO_EN_PALABRAS: Readonly<Record<string, string>> = { off: "apagado", minimal: "mínimo", low: "bajo", medium: "medio", high: "alto", xhigh: "muy alto", max: "máximo" };

export function lineaDelPuesto(puesto: string, modelo: string, esfuerzo: string | undefined, deLaConversacion: boolean): string {
	const conEsfuerzo = esfuerzo && esfuerzo !== "off" ? ` · ${ESFUERZO_EN_PALABRAS[esfuerzo] ?? esfuerzo}` : "";
	return `▸ ${puesto} con ${modelo}${conEsfuerzo}${deLaConversacion ? " (el de tu conversación: no tiene uno asignado)" : ""}`;
}

export function tarjetas(todas: Ficha[]): Tarjeta[] {
	const lista: Tarjeta[] = [];
	for (const f of todas) {
		if (f.estado !== "existe" && f.estado !== "local") continue;
		if (f.estado === "existe" && f.nivel === "servicio") {
			const grupo = lista.find((t) => t.id === SERVICIO);
			if (grupo) grupo.puestos.push(f.id);
			else lista.push({ id: SERVICIO, nivel: "servicio", titulo: "Servicio", ...TEXTOS[SERVICIO]!, puestos: [f.id] });
			continue;
		}
		const texto = TEXTOS[f.id] ?? { hace: f.proposito, conviene: CONVIENE_POR_NIVEL[f.nivel] };
		lista.push({ id: f.id, nivel: f.nivel, titulo: f.nombre, ...texto, puestos: [f.id] });
	}
	return lista;
}

export const repartoDondeSeGuarda = (a: ArchivoReparto | undefined): string => (a?.activo && a.repartos[a.activo] ? a.activo : NOMBRE_INICIAL);

export function aplicarConfiguracion(a: ArchivoReparto | undefined, lista: Tarjeta[], elegidas: Record<string, Eleccion>): ArchivoReparto {
	const nombre = repartoDondeSeGuarda(a);
	let nuevo: ArchivoReparto = a ? structuredClone(a) : { repartos: {}, familias: {}, fijados: {} };
	for (const t of lista) {
		const e = elegidas[t.id];
		if (!e || t.id === "principal") continue;
		for (const puesto of t.puestos) nuevo = ponerPaso(nuevo, nombre, puesto, 0, { ocupa: e.ocupa, esfuerzo: SOLO_MODELO.has(puesto) ? undefined : e.esfuerzo });
	}
	if (!nuevo.repartos[nombre]) nuevo.repartos[nombre] = {};
	nuevo.activo = nombre;
	return nuevo;
}
