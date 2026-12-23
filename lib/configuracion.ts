import { NOMBRE_INICIAL } from "./editar-reparto.ts";
import { conNombreDeFabrica, type IdNivel, NIVELES_SIMPLES, ponerNivel, PUESTOS_DEL_NIVEL } from "./niveles.ts";
import type { ArchivoReparto, Nivel, Paso } from "./reparto.ts";

export type Tarjeta = { id: IdNivel; nivel: Nivel; titulo: string; hace: string; conviene: string; puestos: readonly string[] };
export type Eleccion = { ocupa: string; esfuerzo?: string };

const TEXTOS: Readonly<Record<IdNivel, { nivel: Nivel; hace: string; conviene: string }>> = {
	alto: { nivel: "direccion", hace: "Conversa contigo, decide cómo resolver cada pedido, reparte el trabajo y te entrega lo comprobado.", conviene: "El mejor criterio." },
	medio: { nivel: "control", hace: "Revisa el trabajo terminado sin haberlo hecho y busca lo que está mal antes de que llegue a ti.", conviene: "Buen criterio, y de otro proveedor que el de arriba." },
	bajo: { nivel: "ejecucion", hace: "Ayuda al Alto: lee y busca, construye si lo pides, anota el avance, nombra cada guardado y responde tus preguntas rápidas.", conviene: "Barato y obediente." },
};

export const SOLO_MODELO = new Set(["redactor"]);

export const ESFUERZO_EN_PALABRAS: Readonly<Record<string, string>> = { off: "apagado", minimal: "mínimo", low: "bajo", medium: "medio", high: "alto", xhigh: "muy alto", max: "máximo" };

export function lineaDelPuesto(puesto: string, modelo: string, esfuerzo: string | undefined, deLaConversacion: boolean): string {
	const conEsfuerzo = esfuerzo && esfuerzo !== "off" ? ` · ${ESFUERZO_EN_PALABRAS[esfuerzo] ?? esfuerzo}` : "";
	return `▸ ${puesto} con ${modelo}${conEsfuerzo}${deLaConversacion ? " (el de tu conversación: no tiene uno asignado)" : ""}`;
}

export function tarjetas(): Tarjeta[] {
	return NIVELES_SIMPLES.map((n) => ({ id: n.id, titulo: `${n.titulo} · ${n.hace}`, puestos: PUESTOS_DEL_NIVEL[n.id], ...TEXTOS[n.id] }));
}

export const repartoDondeSeGuarda = (a: ArchivoReparto | undefined): string => (a?.activo && a.repartos[a.activo] ? a.activo : NOMBRE_INICIAL);

export function aplicarConfiguracion(a: ArchivoReparto | undefined, lista: Tarjeta[], elegidas: Record<string, Eleccion>, respaldos: Partial<Record<string, Paso[]>> = {}): ArchivoReparto {
	const nombre = repartoDondeSeGuarda(a);
	let nuevo: ArchivoReparto = a ? structuredClone(a) : { repartos: {}, familias: {}, fijados: {} };
	for (const t of lista) {
		const e = elegidas[t.id];
		if (e) nuevo = ponerNivel(nuevo, nombre, t.id, e, respaldos[t.id]);
	}
	if (!nuevo.repartos[nombre]) nuevo.repartos[nombre] = {};
	nuevo.activo = nombre;
	return conNombreDeFabrica(nuevo, nombre);
}
