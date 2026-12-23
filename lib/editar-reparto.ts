import { type ArchivoReparto, escribirArchivoReparto, leerArchivoReparto, MAX_RESPALDO, mismaCarpeta, type Paso, type Reparto } from "./reparto.ts";

export const NOMBRE_INICIAL = "Un proveedor";
export const NOMBRE_VARIOS = "Varios proveedores";
export const LARGO_NOMBRE = 30;

const copia = (a: ArchivoReparto | undefined): ArchivoReparto => (a ? structuredClone(a) : { repartos: {}, familias: {}, fijados: {} });

function asegurar(a: ArchivoReparto, nombre: string): Reparto {
	if (!a.repartos[nombre]) a.repartos[nombre] = {};
	if (!a.activo || !a.repartos[a.activo]) a.activo = nombre;
	return a.repartos[nombre]!;
}

export function ponerPaso(a0: ArchivoReparto | undefined, nombre: string, puesto: string, i: number, p: Paso): ArchivoReparto {
	const a = copia(a0);
	const r = asegurar(a, nombre);
	const id = puesto.toLowerCase();
	const f = r[id];
	const nuevo: Paso = { ocupa: p.ocupa, ...(p.esfuerzo ? { esfuerzo: p.esfuerzo } : {}) };
	if (!f) {
		r[id] = { ...nuevo, respaldo: [] };
		return a;
	}
	if (i <= 0) {
		r[id] = { ...f, ocupa: nuevo.ocupa, esfuerzo: nuevo.esfuerzo };
		return a;
	}
	const respaldo = [...(f.respaldo ?? [])];
	if (i - 1 < respaldo.length) respaldo[i - 1] = nuevo;
	else if (respaldo.length < MAX_RESPALDO) respaldo.push(nuevo);
	r[id] = { ...f, respaldo };
	return a;
}

export function quitarPaso(a0: ArchivoReparto, nombre: string, puesto: string, i: number): ArchivoReparto {
	const a = copia(a0);
	const r = a.repartos[nombre];
	const id = puesto.toLowerCase();
	const f = r?.[id];
	if (!r || !f) return a;
	const respaldo = [...(f.respaldo ?? [])];
	if (i > 0) {
		respaldo.splice(i - 1, 1);
		r[id] = { ...f, respaldo };
	} else if (respaldo.length) {
		const [primero, ...resto] = respaldo;
		r[id] = { ...f, ocupa: primero!.ocupa, esfuerzo: primero!.esfuerzo, respaldo: resto };
	} else delete r[id];
	return a;
}

export function subirPaso(a0: ArchivoReparto, nombre: string, puesto: string, i: number): ArchivoReparto {
	const a = copia(a0);
	const id = puesto.toLowerCase();
	const f = a.repartos[nombre]?.[id];
	if (!f || i <= 0) return a;
	const pasos: Paso[] = [{ ocupa: f.ocupa, esfuerzo: f.esfuerzo }, ...(f.respaldo ?? [])];
	if (i >= pasos.length) return a;
	[pasos[i - 1], pasos[i]] = [pasos[i]!, pasos[i - 1]!];
	const [ocupa, ...respaldo] = pasos;
	a.repartos[nombre]![id] = { ...f, ocupa: ocupa!.ocupa, esfuerzo: ocupa!.esfuerzo, respaldo };
	return a;
}

export function ponerTope(a0: ArchivoReparto, nombre: string, puesto: string, tope: number | undefined): ArchivoReparto {
	const a = copia(a0);
	const id = puesto.toLowerCase();
	const f = a.repartos[nombre]?.[id];
	if (!f) return a;
	const { tope: _viejo, ...resto } = f;
	a.repartos[nombre]![id] = tope && tope > 0 ? { ...resto, tope } : resto;
	return a;
}

export function quitarFila(a0: ArchivoReparto, nombre: string, puesto: string): ArchivoReparto {
	const a = copia(a0);
	delete a.repartos[nombre]?.[puesto.toLowerCase()];
	return a;
}

export function corregirFamilia(a0: ArchivoReparto | undefined, modelo: string, familia: string | undefined): ArchivoReparto {
	const a = copia(a0);
	const familias = { ...(a.familias ?? {}) };
	if (familia?.trim()) familias[modelo] = familia.trim().toLowerCase();
	else delete familias[modelo];
	a.familias = familias;
	return a;
}

export function motivoNombre(a: ArchivoReparto | undefined, nombre: string): string | undefined {
	const n = nombre.trim();
	if (!n) return "El nombre está vacío.";
	if (n.length > LARGO_NOMBRE) return `El nombre pasa de ${LARGO_NOMBRE} caracteres.`;
	if (a && Object.keys(a.repartos).some((x) => x.toLowerCase() === n.toLowerCase())) return `Ya hay una asignación llamada "${n}".`;
	return undefined;
}

export function activar(a0: ArchivoReparto, nombre: string): ArchivoReparto {
	const a = copia(a0);
	if (a.repartos[nombre]) a.activo = nombre;
	return a;
}

export function copiarReparto(a0: ArchivoReparto | undefined, origen: string | undefined, nuevo: string): ArchivoReparto {
	const a = copia(a0);
	a.repartos[nuevo.trim()] = structuredClone((origen && a.repartos[origen]) || {});
	a.activo = nuevo.trim();
	return a;
}

export function renombrar(a0: ArchivoReparto, viejo: string, nuevo: string): ArchivoReparto {
	const a = copia(a0);
	const n = nuevo.trim();
	if (!a.repartos[viejo] || viejo === n) return a;
	a.repartos = Object.fromEntries(Object.entries(a.repartos).map(([k, v]) => [k === viejo ? n : k, v]));
	if (a.activo === viejo) a.activo = n;
	for (const [carpeta, x] of Object.entries(a.fijados ?? {})) if (x === viejo) a.fijados![carpeta] = n;
	return a;
}

export function borrarReparto(a0: ArchivoReparto, nombre: string): ArchivoReparto {
	const a = copia(a0);
	if (!a.repartos[nombre] || Object.keys(a.repartos).length <= 1) return a;
	delete a.repartos[nombre];
	for (const [carpeta, x] of Object.entries(a.fijados ?? {})) if (x === nombre) delete a.fijados![carpeta];
	if (a.activo === nombre) a.activo = Object.keys(a.repartos)[0];
	return a;
}

export function fijar(a0: ArchivoReparto, carpeta: string, nombre: string): ArchivoReparto {
	const a = desfijar(a0, carpeta);
	if (!a.repartos[nombre]) return a;
	a.fijados = { ...(a.fijados ?? {}), [carpeta.replace(/\\/g, "/")]: nombre };
	return a;
}

export function desfijar(a0: ArchivoReparto, carpeta: string): ArchivoReparto {
	const a = copia(a0);
	for (const c of Object.keys(a.fijados ?? {})) if (mismaCarpeta(c, carpeta)) delete a.fijados![c];
	return a;
}

export function cambiarArchivoReparto(carpetaPi: string, cambio: (a: ArchivoReparto | undefined) => ArchivoReparto): ArchivoReparto {
	const nuevo = cambio(leerArchivoReparto(carpetaPi));
	escribirArchivoReparto(carpetaPi, nuevo);
	return nuevo;
}
