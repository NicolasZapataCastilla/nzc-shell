export type ModeloConCuenta = { provider: string; id: string };

export type CuentaDeModelos<M extends ModeloConCuenta> = { proveedor: string; nombre: string; etiqueta: string; modelos: M[] };

export function cuentasDeModelos<M extends ModeloConCuenta>(modelos: readonly M[], nombreDe: (proveedor: string) => string, viaDe: (modelo: M) => string | undefined): CuentaDeModelos<M>[] {
	const grupos = new Map<string, M[]>();
	for (const modelo of modelos) {
		const grupo = grupos.get(modelo.provider);
		if (grupo) grupo.push(modelo);
		else grupos.set(modelo.provider, [modelo]);
	}
	const nombres = [...grupos.keys()].map(nombreDe);
	return [...grupos.entries()].map(([proveedor, lista], i) => {
		const nombre = nombres[i] ?? proveedor;
		const repetido = nombres.filter((n) => n === nombre).length > 1;
		const via = viaDe(lista[0] as M);
		const cuantos = `${lista.length} ${lista.length === 1 ? "modelo" : "modelos"}`;
		const etiqueta = [repetido ? `${nombre} (${proveedor})` : nombre, via, cuantos].filter(Boolean).join(" · ");
		return { proveedor, nombre, etiqueta, modelos: lista };
	});
}

export function cuentaDelModelo<M extends ModeloConCuenta>(cuentas: readonly CuentaDeModelos<M>[], modelo: ModeloConCuenta | undefined): CuentaDeModelos<M> | undefined {
	if (!modelo) return undefined;
	return cuentas.find((c) => c.proveedor === modelo.provider && c.modelos.some((x) => x.id === modelo.id));
}

export function nombresDeModelos(modelos: readonly { id: string; name?: string }[]): (modelo: { id: string; name?: string }) => string {
	const veces = new Map<string, number>();
	for (const m of modelos) for (const n of new Set([m.name, m.id])) if (n) veces.set(n, (veces.get(n) ?? 0) + 1);
	return (m) => (m.name && veces.get(m.name) === 1 ? m.name : m.id);
}
