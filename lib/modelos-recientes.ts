export type PartesDelModelo = { familia: string; version: number[] };

const CLAUDE = /^claude-([a-z]+)-(\d{1,2}(?:-\d{1,2})?)$/;
const GPT = /^gpt-(\d{1,2}(?:\.\d{1,2})?)(?:-([a-z][a-z-]*))?$/;
type Regla = { porFamilia: number; generaciones: number; aparte: readonly string[] };
const REGLAS: Record<"claude" | "gpt", Regla> = {
	claude: { porFamilia: 2, generaciones: 2, aparte: [] },
	gpt: { porFamilia: 1, generaciones: 1, aparte: ["cyber"] },
};
const SU_FICHA = "ORQUESTACIÓN → POSTULANTES";

export function partesDelModelo(id: string): PartesDelModelo | undefined {
	const c = CLAUDE.exec(id);
	if (c) return { familia: c[1] as string, version: (c[2] as string).split("-").map(Number) };
	const g = GPT.exec(id);
	if (!g || g[2]?.includes("latest")) return undefined;
	return { familia: g[2] ?? "gpt", version: (g[1] as string).split(".").map(Number) };
}

const esquemaDe = (id: string): keyof typeof REGLAS => (id.startsWith("claude-") ? "claude" : "gpt");

const comparar = (a: number[], b: number[]) => {
	for (let i = 0; i < Math.max(a.length, b.length); i++) {
		const d = (a[i] ?? 0) - (b[i] ?? 0);
		if (d) return d;
	}
	return 0;
};

const SOLO_FLASH = /^deepseek-(?!flash$)/;

export function modelosRecientes<M extends { id: string }>(todos: readonly M[], enUso?: string): { visibles: M[]; escondidos: number } {
	const modelos = todos.filter((m) => m.id === enUso || !SOLO_FLASH.test(m.id));
	const r = recientes(modelos, enUso);
	return { visibles: r, escondidos: todos.length - r.length };
}

function recientes<M extends { id: string }>(modelos: readonly M[], enUso?: string): M[] {
	const partes = new Map(modelos.map((m) => [m.id, partesDelModelo(m.id)]));
	const leidas = modelos.flatMap((m) => {
		const p = partes.get(m.id);
		return p ? [{ ...p, esquema: esquemaDe(m.id) }] : [];
	});
	if (!leidas.length) return [...modelos];
	const familias = new Map<string, { esquema: keyof typeof REGLAS; familia: string; versiones: number[][] }>();
	for (const p of leidas) {
		const clave = `${p.esquema}:${p.familia}`;
		const grupo = familias.get(clave) ?? { esquema: p.esquema, familia: p.familia, versiones: [] };
		grupo.versiones.push(p.version);
		familias.set(clave, grupo);
	}
	const mayores = new Map<string, number>();
	for (const p of leidas) mayores.set(p.esquema, Math.max(mayores.get(p.esquema) ?? 0, p.version[0] ?? 0));
	const elegidas = new Map<string, number[][]>();
	for (const [clave, { esquema, familia, versiones }] of familias) {
		const regla = REGLAS[esquema];
		const orden = versiones.sort((a, b) => comparar(b, a));
		if (regla.aparte.includes(familia) || (orden[0]?.[0] ?? 0) <= (mayores.get(esquema) ?? 0) - regla.generaciones) continue;
		elegidas.set(clave, orden.slice(0, regla.porFamilia));
	}
	return modelos.filter((m) => {
		if (m.id === enUso) return true;
		const p = partes.get(m.id);
		return !!p && !!elegidas.get(`${esquemaDe(m.id)}:${p.familia}`)?.some((v) => comparar(v, p.version) === 0);
	});
}

export function textoDePostulantesNuevos(nuevos: readonly string[]): string {
	const cabeza = nuevos.length === 1 ? "Hay un postulante nuevo" : `Hay ${nuevos.length} postulantes nuevos`;
	const porCuenta = new Map<string, { id: string; completo: string }[]>();
	for (const completo of nuevos) {
		const corte = completo.indexOf("/");
		const cuenta = corte > 0 ? completo.slice(0, corte) : "";
		porCuenta.set(cuenta, [...(porCuenta.get(cuenta) ?? []), { id: completo.slice(corte + 1), completo }]);
	}
	const recientes = [...porCuenta.values()].flatMap((lista) => modelosRecientes(lista).visibles.map((m) => m.completo));
	if (recientes.length === nuevos.length) return `${cabeza}, sin medir: ${nuevos.join(", ")}. Su ficha está en ${SU_FICHA}.`;
	return `${cabeza}, sin medir. Los más recientes: ${recientes.join(", ")}. Todos, con su ficha, en ${SU_FICHA}.`;
}
