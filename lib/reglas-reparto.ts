import { mkdirSync, readFileSync } from "node:fs";
import { escribirSeguro } from "./escribir.ts";
import { join } from "node:path";
import { type ArchivoReparto, cadena, ESFUERZOS, type Fila, familiaDe, MAX_RESPALDO, type Nivel, type Paso, type Reparto } from "./reparto.ts";

export type TipoFalla = "cuenta" | "pasajera" | "no-pasa";

const TOPE = /pasó su tope de \d/;
const NO_PASA = /context[_ ]?length|maximum context|context window|too (long|large)|prompt is too long|invalid[_ ]request|malformed|bad request|\b400\b/i;
const CUENTA = /rate.?limit|usage limit|quota|\b429\b|unauthori[sz]ed|authentication|\b401\b|\b403\b|forbidden|invalid.?api.?key|no api key|credit|insufficient.?balance|billing|payment/i;
const NO_EXISTE = /not_found_error|model[_ ]not[_ ]found|model[_ ]not[_ ]exist|the model [`'"]?[\w.:/-]+[`'"]? does not exist|unknown model/i;
const PASAJERA = /overloaded|\b529\b|\b50[0-4]\b|server error|unavailable|not available|timed? ?out|ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|fetch failed|socket hang up|network|connection (error|reset|refused)|terminated/i;

export function clasificarFalla(error: string | undefined): TipoFalla | undefined {
	const e = error ?? "";
	if (!e.trim()) return undefined;
	if (TOPE.test(e)) return "no-pasa";
	if (CUENTA.test(e)) return "cuenta";
	if (NO_EXISTE.test(e)) return "pasajera";
	if (NO_PASA.test(e)) return "no-pasa";
	if (PASAJERA.test(e)) return "pasajera";
	return undefined;
}

export const PAUSA_CUENTA_MS = 30 * 60_000;
export const PAUSA_PASAJERA_MS = 2 * 60_000;
const archivoPausas = (carpetaPi: string) => join(carpetaPi, "pausas.json");
const proveedorDe = (modelo: string) => modelo.slice(0, modelo.indexOf("/"));

function leerPausas(carpetaPi: string, ahora: number): Record<string, number> {
	try {
		const todas = JSON.parse(readFileSync(archivoPausas(carpetaPi), "utf8")) as Record<string, number>;
		return Object.fromEntries(Object.entries(todas).filter(([, hasta]) => typeof hasta === "number" && hasta > ahora));
	} catch {
		return {};
	}
}

export function pausar(carpetaPi: string, modelo: string, tipo: "cuenta" | "pasajera", ahora = Date.now()): number {
	const pausas = leerPausas(carpetaPi, ahora);
	const hasta = ahora + (tipo === "cuenta" ? PAUSA_CUENTA_MS : PAUSA_PASAJERA_MS);
	pausas[tipo === "cuenta" ? `cuenta:${proveedorDe(modelo)}` : `modelo:${modelo}`] = hasta;
	try {
		mkdirSync(carpetaPi, { recursive: true });
		escribirSeguro(archivoPausas(carpetaPi), JSON.stringify(pausas));
	} catch {
	}
	return hasta;
}

export function enPausa(carpetaPi: string, modelo: string, ahora = Date.now()): number | undefined {
	const pausas = leerPausas(carpetaPi, ahora);
	const hasta = Math.max(pausas[`cuenta:${proveedorDe(modelo)}`] ?? 0, pausas[`modelo:${modelo}`] ?? 0);
	return hasta > ahora ? hasta : undefined;
}

export function dejaLaCuenta(nivel: Nivel | undefined, cupo: "libre" | "aviso" | "tope" | undefined): boolean {
	if (cupo === "tope") return true;
	return cupo === "aviso" && (nivel === "servicio" || nivel === "ejecucion" || nivel === undefined);
}

export const esElNombrado = (modelo: string, nombrado: { familia: string; palabra: string }, familias?: Record<string, string>) =>
	familiaDe(modelo, familias) === nombrado.familia && (!/^(opus|sonnet)$/.test(nombrado.palabra) || modelo.toLowerCase().includes(nombrado.palabra));

export function pasoNombrado(nombrado: { familia: string; palabra: string }, o: { fila?: Fila; reparto?: Reparto; disponibles: string[]; familias?: Record<string, string> }): Paso | undefined {
	const sirve = (modelo: string) => esElNombrado(modelo, nombrado, o.familias);
	const asignados = [...(o.fila ? cadena(o.fila) : []), ...Object.values(o.reparto ?? {}).flatMap((f) => cadena(f))];
	const conectado = new Set(o.disponibles);
	const asignado = asignados.find((p) => sirve(p.ocupa) && (!conectado.size || conectado.has(p.ocupa)));
	if (asignado) return asignado;
	const suelto = o.disponibles.find(sirve);
	return suelto ? { ocupa: suelto, esfuerzo: o.fila?.esfuerzo } : undefined;
}

type ModeloEsfuerzo = { reasoning?: boolean; thinkingLevelMap?: Partial<Record<string, unknown>> };

const admiteEsfuerzo = (m: ModeloEsfuerzo, n: string) => {
	if (n === "off") return true;
	if (!m.reasoning) return false;
	const mapa = m.thinkingLevelMap ?? {};
	return mapa[n] !== null && ((n !== "xhigh" && n !== "max") || mapa[n] !== undefined);
};

export const esfuerzosAdmitidos = (m: ModeloEsfuerzo | undefined): string[] => (m ? ESFUERZOS.filter((n) => admiteEsfuerzo(m, n)) : [...ESFUERZOS]);

export function esfuerzoPosible(pedido: string | undefined, m: ModeloEsfuerzo | undefined): { esfuerzo: string | undefined; cambio: boolean } {
	if (!pedido || !m) return { esfuerzo: pedido, cambio: false };
	if (!m.reasoning) return { esfuerzo: "off", cambio: pedido !== "off" };
	const admite = (n: string) => admiteEsfuerzo(m, n);
	if (admite(pedido)) return { esfuerzo: pedido, cambio: false };
	const i = ESFUERZOS.indexOf(pedido as (typeof ESFUERZOS)[number]);
	for (let d = 1; d < ESFUERZOS.length; d++) {
		for (const j of [i - d, i + d]) {
			const n = ESFUERZOS[j];
			if (n && admite(n)) return { esfuerzo: n, cambio: true };
		}
	}
	return { esfuerzo: "off", cambio: true };
}

export type Filtros = {
	nivel?: Nivel;
	pausa: (modelo: string) => number | undefined;
	cupo: (modelo: string) => "libre" | "aviso" | "tope" | undefined;
	sensible: boolean;
	esLocal: (modelo: string) => boolean;
	autores?: Set<string>;
	escribieron?: Set<string>;
	conversacion?: string;
	familias?: Record<string, string>;
};
export type Candidato = Paso & { salto?: string };

export function candidatos(pasos: Paso[], f: Filtros): Candidato[] {
	const lista: Candidato[] = pasos.map((p) => {
		const hasta = f.pausa(p.ocupa);
		if (hasta) return { ...p, salto: `en pausa hasta las ${new Date(hasta).toTimeString().slice(0, 5)}` };
		if (f.sensible && !f.esLocal(p.ocupa)) return { ...p, salto: "carpeta sensible: sus datos saldrían del equipo" };
		const cupo = f.cupo(p.ocupa);
		const hayOtraLibre = pasos.some((q) => q !== p && !f.pausa(q.ocupa) && (!f.sensible || f.esLocal(q.ocupa)) && f.cupo(q.ocupa) !== "aviso" && f.cupo(q.ocupa) !== "tope");
		if (dejaLaCuenta(f.nivel, cupo) && (cupo === "tope" || hayOtraLibre)) return { ...p, salto: `su cuenta está en el ${cupo === "tope" ? "tope" : "aviso"} del cupo` };
		return { ...p };
	});
	if (!f.autores?.size) {
		if (!f.conversacion || lista.length < 3) return lista;
		const [primero, ...resto] = lista;
		const libre = (c: Candidato) => familiaDe(c.ocupa, f.familias) !== f.conversacion;
		return [primero!, ...resto.filter(libre), ...resto.filter((c) => !libre(c))];
	}
	const deOtra = (c: Candidato) => !f.autores!.has(familiaDe(c.ocupa, f.familias));
	const repite = (c: Candidato) => !!f.escribieron?.has(c.ocupa);
	const orden = (c: Candidato) => (repite(c) ? 2 : 0) + (deOtra(c) ? 0 : 1);
	return [0, 1, 2, 3].flatMap((n) => lista.filter((c) => orden(c) === n));
}

const AUTORES = Symbol.for("organizacion-agentica.autores");
const autores = (): Set<string> => ((globalThis as { [AUTORES]?: Set<string> })[AUTORES] ??= new Set());
const ESCRIBIERON = Symbol.for("organizacion-agentica.modelos-que-escribieron");
const escribieron = (): Set<string> => ((globalThis as { [ESCRIBIERON]?: Set<string> })[ESCRIBIERON] ??= new Set());
export const anotarAutor = (familia: string, modelo?: string) => {
	autores().add(familia);
	if (modelo) escribieron().add(modelo);
};
export const modelosQueEscribieron = (): Set<string> => new Set(escribieron());
export const autoresDeLaConversacion = (): Set<string> => new Set(autores());
export const olvidarAutores = () => {
	autores().clear();
	escribieron().clear();
};

export type Conectado = { modelo: string };

export function revisarReparto(a: ArchivoReparto, conectados: Conectado[], solo?: string): string[] {
	const avisos: string[] = [];
	const hay = new Set(conectados.map((c) => c.modelo));
	const familiasConectadas = new Set(conectados.map((c) => familiaDe(c.modelo, a.familias)));
	for (const [nombre, reparto] of Object.entries(a.repartos)) {
		if (solo !== undefined && nombre !== solo) continue;
		const familiasDelReparto = new Set(Object.values(reparto).flatMap((fila) => cadena(fila).map((p) => familiaDe(p.ocupa, a.familias))));
		for (const [puesto, fila] of Object.entries(reparto)) {
			if ((fila.respaldo?.length ?? 0) > MAX_RESPALDO) avisos.push(`${nombre}, ${puesto}: el respaldo tiene más de ${MAX_RESPALDO}; se usan los primeros ${MAX_RESPALDO}.`);
			const pasos = cadena(fila);
			if (!pasos.some((p) => hay.has(p.ocupa))) avisos.push(`${nombre}, ${puesto}: ninguno de sus modelos está conectado; lo ocupa el modelo de la conversación.`);
			if (puesto === "verificador" && familiasConectadas.size > 1 && familiasDelReparto.size > 1 && new Set(pasos.filter((p) => hay.has(p.ocupa)).map((p) => familiaDe(p.ocupa, a.familias))).size < 2) {
				avisos.push(`${nombre}: el Medio solo tiene modelos de un proveedor y no podrá revisar lo que ese proveedor hizo; haz clic en Medio y elige su modelo: el respaldo de otro proveedor se pone solo.`);
			}
		}
	}
	for (const [carpeta, nombre] of Object.entries(a.fijados ?? {})) if (!a.repartos[nombre]) avisos.push(`La carpeta ${carpeta} está fijada a la asignación "${nombre}", que no existe.`);
	return avisos;
}
