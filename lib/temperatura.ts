const TEMPERATURA: Record<string, Record<string, number>> = { deepseek: { trabajador: 0 } };

export function temperaturaDelAyudante(puesto: string, modelo: string | undefined): number | undefined {
	const proveedor = modelo?.includes("/") ? modelo.split("/")[0] : undefined;
	return proveedor ? TEMPERATURA[proveedor]?.[puesto.toLowerCase()] : undefined;
}

export function conTemperatura(payload: unknown, valor: string | undefined): Record<string, unknown> | undefined {
	const t = valor === undefined || valor.trim() === "" ? Number.NaN : Number(valor);
	if (!Number.isFinite(t) || !payload || typeof payload !== "object" || Array.isArray(payload)) return undefined;
	return { ...(payload as Record<string, unknown>), temperature: t };
}
