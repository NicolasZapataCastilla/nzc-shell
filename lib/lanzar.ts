import { spawn, type SpawnOptions } from "node:child_process";

export type Lanzado = { ok: true } | { ok: false; motivo: string };

export function lanzarSuelto(programa: string, args: string[] = [], opciones: SpawnOptions = {}): Promise<Lanzado> {
	return new Promise((listo) => {
		try {
			const p = spawn(programa, args, { detached: true, stdio: "ignore", windowsHide: true, ...opciones });
			p.once("spawn", () => {
				p.unref();
				listo({ ok: true });
			});
			p.once("error", (e: NodeJS.ErrnoException) => listo({ ok: false, motivo: e.code === "ENOENT" ? `no se encontró ${programa} (ENOENT)` : e.message }));
		} catch (e) {
			listo({ ok: false, motivo: e instanceof Error ? e.message : String(e) });
		}
	});
}
