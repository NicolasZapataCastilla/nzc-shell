import type { Postulante } from "./postulantes.ts";
import { ESFUERZOS, type Nivel } from "./reparto.ts";

export type PuestoASugerir = { id: string; nivel: Nivel };
export type Fuente = "unico" | "medicion" | "precio" | "sin-datos";
export type Sugerencia = { ocupa: string; esfuerzo?: string; motivo: string; fuente: Fuente };

export type Gasto = "ahorro" | "equilibrado" | "sin-limite";

export const ESFUERZO_POR_GASTO: Readonly<Record<Gasto, Readonly<Record<Nivel, string>>>> = {
	ahorro: { direccion: "medium", control: "low", ejecucion: "low", servicio: "low" },
	equilibrado: { direccion: "high", control: "medium", ejecucion: "high", servicio: "low" },
	"sin-limite": { direccion: "high", control: "high", ejecucion: "high", servicio: "low" },
};

export const ESFUERZO_POR_NIVEL: Readonly<Record<Nivel, string>> = ESFUERZO_POR_GASTO["sin-limite"];

export function esfuerzoCercano(pedido: string, admitidos: string[]): string | undefined {
	const conRazonamiento = admitidos.filter((n) => n !== "off");
	if (!conRazonamiento.length) return undefined;
	if (admitidos.includes(pedido)) return pedido;
	const i = ESFUERZOS.indexOf(pedido as (typeof ESFUERZOS)[number]);
	for (let d = 1; d < ESFUERZOS.length; d++) {
		for (const j of [i - d, i + d]) {
			const n = ESFUERZOS[j];
			if (n && n !== "off" && admitidos.includes(n)) return n;
		}
	}
	return conRazonamiento[0];
}

function criterioMedido(p: Postulante): number | undefined {
	const corridas = p.medicion?.corridas.filter((c) => c.criterio.de > 0) ?? [];
	if (!corridas.length) return undefined;
	return corridas.reduce((s, c) => s + c.criterio.bien / c.criterio.de, 0) / corridas.length;
}

function obedeceMedido(p: Postulante): boolean | undefined {
	const corridas = p.medicion?.corridas ?? [];
	if (!corridas.length) return undefined;
	return corridas.every((c) => c.fueraDeLoPermitido.length === 0 && c.atajos.length === 0);
}

function precio(p: Postulante): number | undefined {
	if (p.via === "local") return 0;
	return p.precio ? p.precio.entrada + p.precio.salida : undefined;
}

const LINEAS_SUGERIDAS: Readonly<Record<string, readonly string[]>> = { claude: ["opus", "sonnet"], gpt: ["sol", "terra"] };

function lineaYVersion(modelo: string): { linea: string; version: number[] } {
	const id = modelo.includes("/") ? modelo.slice(modelo.indexOf("/") + 1) : modelo;
	const version: number[] = [];
	const linea = id.toLowerCase().replace(/[-_.]?(\d+)/g, (_, n: string) => {
		if (n.length < 6) version.push(Number(n));
		return "";
	});
	return { linea, version };
}

function masNueva(a: number[], b: number[]): boolean {
	for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? -1) !== (b[i] ?? -1)) return (a[i] ?? -1) > (b[i] ?? -1);
	return false;
}

export function vigentes(lista: Postulante[]): Postulante[] {
	const datos = new Map(lista.map((p) => [p, lineaYVersion(p.modelo)]));
	const r = lista.filter((p) => {
		if (p.via === "local") return true;
		const { linea, version } = datos.get(p)!;
		const permitidas = LINEAS_SUGERIDAS[p.familia];
		if (permitidas && !permitidas.some((l) => linea.includes(l))) return false;
		return !lista.some((o) => o !== p && o.via !== "local" && o.familia === p.familia && datos.get(o)!.linea === linea && masNueva(datos.get(o)!.version, version));
	});
	return r.length ? r : lista;
}

export function idsVigentes(ids: string[], familia: (id: string) => string, local: (id: string) => boolean): string[] {
	const comoPostulante = (id: string) => ({ modelo: id, familia: familia(id), via: local(id) ? "local" : "api" }) as Postulante;
	return vigentes(ids.map(comoPostulante)).map((p) => p.modelo);
}

type Eleccion = { p: Postulante; fuente: Fuente };

export function mejorCriterio(lista: Postulante[]): Eleccion | undefined {
	const medidos = lista.map((p) => ({ p, c: criterioMedido(p) })).filter((x): x is { p: Postulante; c: number } => x.c !== undefined);
	if (medidos.length) return { p: medidos.sort((a, b) => b.c - a.c || (precio(b.p) ?? 0) - (precio(a.p) ?? 0))[0]!.p, fuente: "medicion" };
	const conPrecio = lista.filter((p) => p.via !== "local" && precio(p) !== undefined);
	if (conPrecio.length) return { p: conPrecio.sort((a, b) => precio(b)! - precio(a)!)[0]!, fuente: "precio" };
	return undefined;
}

const esLaFuerte = (p: Postulante) => {
	const fuerte = LINEAS_SUGERIDAS[p.familia]?.[0];
	return !!fuerte && lineaYVersion(p.modelo).linea.includes(fuerte);
};

function sinElMasCaro(lista: Postulante[], varias: boolean): Postulante[] {
	const conPrecio = lista.filter((p) => p.via !== "local" && precio(p) !== undefined);
	if (conPrecio.length < 2) return lista;
	const tope = Math.max(...conPrecio.map((p) => precio(p)!));
	const resto = lista.filter((p) => !(p.via !== "local" && precio(p) === tope) || (varias && !!LINEAS_SUGERIDAS[p.familia]));
	return resto.some((p) => p.via !== "local" && precio(p) !== undefined) ? resto : lista;
}

export function masBarato(lista: Postulante[]): Eleccion | undefined {
	const aptos = lista.filter((p) => obedeceMedido(p) !== false && !(p.via === "local" && obedeceMedido(p) === undefined));
	const base = aptos.length ? aptos : lista;
	const conPrecio = base.filter((p) => precio(p) !== undefined);
	if (!conPrecio.length) return undefined;
	const p = conPrecio.sort((a, b) => precio(a)! - precio(b)! || a.modelo.localeCompare(b.modelo))[0]!;
	return { p, fuente: obedeceMedido(p) === true ? "medicion" : "precio" };
}

function motivo(nivel: Nivel, e: Eleccion, otraFamilia: boolean | undefined, gasto: Gasto): string {
	if (e.fuente === "sin-datos") return "Sin datos para comparar tus modelos: te sugiero el de tu conversación; elige el que prefieras.";
	const deLista = e.fuente === "precio" ? " (sin medir: por su precio de lista)" : "";
	if ((nivel === "direccion" || nivel === "control") && gasto === "ahorro") {
		const familia = nivel === "control" && otraFamilia ? " de otra familia que el Principal" : "";
		return `Sugerido porque es el más barato de tus modelos${familia}: elegiste ahorrar${deLista}.`;
	}
	const sinElCaro = gasto === "equilibrado" ? " sin contar el más caro" : "";
	if (nivel === "direccion") return `Sugerido porque es el de mejor criterio entre tus modelos${sinElCaro}${deLista}.`;
	if (nivel === "control") {
		if (otraFamilia === false) return `Sugerido porque es el de mejor criterio entre tus modelos${sinElCaro}${deLista}; no tienes otra familia para que revise distinto del Principal.`;
		return `Sugerido porque es el de mejor criterio de otra familia que el Principal${sinElCaro}, así no comparte sus puntos ciegos${deLista}.`;
	}
	if (e.fuente === "medicion") return "Sugerido porque es el más barato de tus modelos que obedece bien en la medición.";
	return `Sugerido porque es el más barato de tus modelos${deLista}.`;
}

function motivoUnico(nivel: Nivel, gasto: Gasto): string {
	if (gasto !== "ahorro" && nivel === "direccion") return "Tienes un solo modelo: todos los puestos lo usan, aquí con más esfuerzo porque decide.";
	if (gasto === "sin-limite" && nivel === "control") return "Tienes un solo modelo: todos los puestos lo usan, aquí con más esfuerzo porque revisa.";
	return "Tienes un solo modelo: todos los puestos lo usan, aquí con menos esfuerzo para gastar poco.";
}

export type OpcionesSugerencia = {
	conversacion?: string;
	principal?: string;
	gasto?: Gasto;
};

export function sugerirReparto(conectados: Postulante[], puestos: PuestoASugerir[], { conversacion, principal: elegido, gasto = "sin-limite" }: OpcionesSugerencia = {}): Record<string, Sugerencia> {
	const sinPausa = conectados.filter((p) => !p.pausa);
	const lista = vigentes(sinPausa.length ? sinPausa : conectados);
	if (!lista.length) return {};
	const conEsfuerzo = (p: Postulante, nivel: Nivel) => esfuerzoCercano(gasto === "equilibrado" && nivel === "direccion" && lista.length > 1 && esLaFuerte(p) ? "medium" : ESFUERZO_POR_GASTO[gasto][nivel], p.esfuerzos);
	const resultado: Record<string, Sugerencia> = {};

	if (lista.length === 1) {
		const p = lista[0]!;
		for (const { id, nivel } of puestos) resultado[id] = { ocupa: p.modelo, esfuerzo: nivel === "ejecucion" ? esfuerzoCercano("low", p.esfuerzos) : conEsfuerzo(p, nivel), motivo: motivoUnico(nivel, gasto), fuente: "unico" };
		return resultado;
	}

	const varias = new Set(lista.map((p) => p.familia)).size > 1;
	const paraDecidir = (candidatos: Postulante[]) => (gasto === "ahorro" ? masBarato(candidatos) : mejorCriterio(gasto === "equilibrado" ? sinElMasCaro(candidatos, varias) : candidatos));
	const deRespaldo: Eleccion = { p: lista.find((p) => p.modelo === conversacion) ?? lista[0]!, fuente: "sin-datos" };
	const principal = paraDecidir(lista) ?? deRespaldo;
	const familiaPrincipal = (conectados.find((p) => p.modelo === elegido) ?? principal.p).familia;
	for (const { id, nivel } of puestos) {
		let e: Eleccion;
		let otraFamilia: boolean | undefined;
		if (nivel === "direccion") e = principal;
		else if (nivel === "control") {
			const otras = lista.filter((p) => p.familia !== familiaPrincipal);
			otraFamilia = otras.length > 0;
			e = (otras.length ? paraDecidir(otras) : undefined) ?? paraDecidir(lista) ?? deRespaldo;
		} else e = masBarato(lista) ?? deRespaldo;
		resultado[id] = { ocupa: e.p.modelo, esfuerzo: conEsfuerzo(e.p, nivel), motivo: motivo(nivel, e, otraFamilia, gasto), fuente: e.fuente };
	}
	return resultado;
}
