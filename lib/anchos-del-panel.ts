export const EXPLORADOR_MINIMO = 20;
export const EXPLORADOR_MAXIMO = 90;
export const VISOR_MINIMO = 30;
export const CHAT_MINIMO = 40;
export const ANCHO_MINIMO = EXPLORADOR_MINIMO + 1 + CHAT_MINIMO;
export const ANCHO_MINIMO_VISOR = Number(process.env.OA_ANCHO_MINIMO_VISOR ?? 150);

export type Anchos = { izq: number; der: number; conPanel: boolean; conVisor: boolean };

export function anchosDelPanel(columnas: number, elegidos: { izq: number; der: number }): Anchos {
	const conVisor = columnas >= ANCHO_MINIMO_VISOR;
	const izq = Math.max(EXPLORADOR_MINIMO, Math.min(elegidos.izq, EXPLORADOR_MAXIMO, columnas - CHAT_MINIMO - 1));
	const der = conVisor ? Math.max(CHAT_MINIMO, Math.min(elegidos.der, columnas - izq - VISOR_MINIMO - 3)) : elegidos.der;
	return { izq, der, conPanel: columnas >= ANCHO_MINIMO, conVisor };
}
