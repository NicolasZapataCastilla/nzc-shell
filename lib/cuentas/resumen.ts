import { type Consumo, claveDeVentana } from "./consumo.ts";

export type FilaDeCuenta = { cuenta: string; nombre: string; enUso: boolean; texto: string; conDato: boolean };

export function textoCortoDeConsumo(c: Consumo | undefined): string {
	if (!c) return "sin lectura";
	const partes = [...(c.ventanas ?? [])].sort((a, b) => a.minutos - b.minutos).map((v) => `${claveDeVentana(v.minutos)} ${Math.round(v.uso)}%`);
	if (c.saldo) partes.push(`saldo ${c.saldo.monto.toFixed(2)} ${c.saldo.moneda}`);
	if (c.encendido !== undefined) partes.push(c.encendido ? "encendido" : "apagado");
	if (!partes.length) return c.aviso ? "su proveedor no lo publica" : "sin lectura";
	return partes.join(" · ") + (c.origen === "real" ? "" : ` (${c.origen})`);
}

export function filasDeCuentas(cuentas: readonly string[], o: { consumoDe: (cuenta: string) => Consumo | undefined; nombreDe: (cuenta: string) => string; enUso?: string }): FilaDeCuenta[] {
	return [...new Set(cuentas)].map((cuenta) => {
		const c = o.consumoDe(cuenta);
		return { cuenta, nombre: o.nombreDe(cuenta), enUso: cuenta === o.enUso, texto: textoCortoDeConsumo(c), conDato: !!(c?.ventanas?.length || c?.saldo || c?.encendido !== undefined) };
	});
}
