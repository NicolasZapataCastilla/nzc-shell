export const ALTO_MINIMO_ARRIBA = 9;
export const ALTO_MINIMO_ABAJO = 5;

export function altoDeAbajo(alto: number, necesarioAbajo: number, necesarioArriba: number, elegido?: number): number {
	const tope = alto - ALTO_MINIMO_ARRIBA - 1;
	if (elegido !== undefined) return Math.max(ALTO_MINIMO_ABAJO, Math.min(elegido, tope));
	const libre = Math.max(Math.floor(alto / 2), alto - 1 - necesarioArriba);
	return Math.max(ALTO_MINIMO_ABAJO, Math.min(necesarioAbajo, libre, tope));
}

export type Ventana = { desde: number; hasta: number; aviso: string | undefined };

export function ventanaDeFilas(total: number, lugar: number, desde: number, ancho = Number.POSITIVE_INFINITY): Ventana {
	if (total <= lugar) return { desde: 0, hasta: total, aviso: undefined };
	const filas = Math.max(0, lugar - 1);
	const inicio = Math.max(0, Math.min(desde, total - filas));
	const hasta = inicio + filas;
	const corto = hasta < total ? `▾ ${total - hasta} más` : `▴ ${inicio} arriba`;
	const largo = hasta < total ? `${corto} · rueda o clic para ver` : `${corto} · rueda o clic para volver`;
	return { desde: inicio, hasta, aviso: largo.length + 2 <= ancho ? largo : corto };
}
