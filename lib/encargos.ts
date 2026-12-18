import { createHash } from "node:crypto";

const TOPE = 50;

type Entrada<R> = { estado: "en curso" | "terminado"; hora: number; resultado?: R; trabajo?: string };

export function huellaDeEncargo(puesto: string, encargo: string, archivos: string[] = []): string {
	const texto = encargo.replace(/\s+/g, " ").trim().toLowerCase();
	const lista = [...archivos].map((a) => a.replace(/\\/g, "/").toLowerCase()).sort();
	return createHash("sha256").update(puesto).update("\0").update(texto).update("\0").update(lista.join("\n")).digest("hex");
}

export type Decision<R> = { lanzar: true } | { lanzar: false; motivo: "en curso"; hora: number } | { lanzar: false; motivo: "repetido"; hora: number; resultado: R };

export class RegistroDeEncargos<R extends { ok: boolean }> {
	private entradas = new Map<string, Entrada<R>>();

	decidir(huella: string, trabajoAhora: string | undefined): Decision<R> {
		const e = this.entradas.get(huella);
		if (!e) return { lanzar: true };
		if (e.estado === "en curso") return { lanzar: false, motivo: "en curso", hora: e.hora };
		if (e.resultado?.ok && e.trabajo !== undefined && e.trabajo === trabajoAhora) return { lanzar: false, motivo: "repetido", hora: e.hora, resultado: e.resultado };
		return { lanzar: true };
	}

	empezar(huella: string, ahora = Date.now()): void {
		this.entradas.delete(huella);
		this.entradas.set(huella, { estado: "en curso", hora: ahora });
		while (this.entradas.size > TOPE) this.entradas.delete(this.entradas.keys().next().value!);
	}

	terminar(huella: string, resultado: R, trabajo: string | undefined, ahora = Date.now()): void {
		this.entradas.set(huella, { estado: "terminado", hora: ahora, resultado, trabajo });
	}

	soltar(huella: string): void {
		if (this.entradas.get(huella)?.estado === "en curso") this.entradas.delete(huella);
	}
}
