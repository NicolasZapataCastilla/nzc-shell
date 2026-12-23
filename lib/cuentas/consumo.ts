export type Via = "suscripcion" | "api" | "local";
export type Origen = "real" | "simulado" | "sin probar";
export type VentanaDeUso = {
	minutos: number;
	uso: number;
	reinicio?: number;
};
export type Saldo = { monto: number; moneda: string };
export type Consumo = {
	cuenta: string;
	nombre: string;
	via: Via;
	origen: Origen;
	ventanas?: VentanaDeUso[];
	saldo?: Saldo;
	encendido?: boolean;
	aviso?: string;
	leido: number;
};

const HORA_MIN = 60;
const DIA_MIN = 24 * HORA_MIN;

export const esCorta = (minutos: number) => minutos < DIA_MIN;

export function nombreVentana(minutos: number): string {
	if (minutos >= DIA_MIN && minutos % DIA_MIN === 0) return minutos === DIA_MIN ? "1 día" : `${minutos / DIA_MIN} días`;
	if (minutos >= HORA_MIN && minutos % HORA_MIN === 0) return minutos === HORA_MIN ? "1 hora" : `${minutos / HORA_MIN} horas`;
	return `${Math.round(minutos)} minutos`;
}

export function claveDeVentana(minutos: number): string {
	if (minutos >= DIA_MIN && minutos % DIA_MIN === 0) return `${minutos / DIA_MIN}d`;
	if (minutos >= HORA_MIN && minutos % HORA_MIN === 0) return `${minutos / HORA_MIN}h`;
	return `${Math.round(minutos)}m`;
}

export type Lector = {
	nombre: string;
	cuentas: readonly string[];
	puentes?: readonly string[];
	anotarCabeceras?: (cabeceras: Readonly<Record<string, string>>, proveedor: string | undefined, ahora: number) => void;
	vigilar?: (modelos: readonly { provider: string }[], permiso?: (proveedor: string) => Promise<string | undefined>) => () => void;
};

export function ventanasParaLaBarra(c: Consumo | undefined): { corta?: VentanaDeUso; larga?: VentanaDeUso } {
	const v = [...(c?.ventanas ?? [])].sort((a, b) => a.minutos - b.minutos);
	return { corta: v.filter((x) => esCorta(x.minutos)).at(-1), larga: v.filter((x) => !esCorta(x.minutos)).at(-1) };
}

export const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

type Compartido = { cuentas: Map<string, Consumo>; oyentes: Set<(c: Consumo) => void> };
const ESPACIO = Symbol.for("organizacion-agentica.cuentas");
const g = globalThis as { [ESPACIO]?: Compartido };
const compartido = (): Compartido => (g[ESPACIO] ??= { cuentas: new Map(), oyentes: new Set() });

export function anotarConsumo(c: Consumo): void {
	const s = compartido();
	const antes = s.cuentas.get(c.cuenta);
	s.cuentas.set(c.cuenta, c);
	if (antes && JSON.stringify({ ...antes, leido: 0 }) === JSON.stringify({ ...c, leido: 0 })) return;
	for (const f of s.oyentes) {
		try { f(c); } catch {  }
	}
}

export const consumoDe = (cuenta: string): Consumo | undefined => compartido().cuentas.get(cuenta);

export const consumos = (): Consumo[] => [...compartido().cuentas.values()];

export function vigilarConsumos(alCambiar: (c: Consumo) => void): () => void {
	const s = compartido();
	s.oyentes.add(alCambiar);
	return () => s.oyentes.delete(alCambiar);
}

export function olvidarConsumos(): void {
	compartido().cuentas.clear();
}
