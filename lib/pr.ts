import { execFile } from "node:child_process";
import { archivosEntre, baseComun, carpetas, ramaPrincipal, ramas, type ArchivoCambiado } from "./puntos.ts";

export type PedidoDeUnion = {
	rama: string;
	base: string;
	adelante: number;
	commits: string[];
	archivos: ArchivoCambiado[];
	mas: number;
	menos: number;
	carpeta?: string;
};
export type DatosPR = {
	principal: string;
	pedidos: PedidoDeUnion[];
	sinCambios: string[];
	github?: { remoto: string; abiertos?: { numero: number; titulo: string; rama: string; url?: string }[]; aviso?: string };
};

function ejecutar(comando: string, args: string[], cwd: string, esperaMs = 8000): Promise<string | undefined> {
	return new Promise((resolver) => {
		execFile(comando, args, { cwd, windowsHide: true, timeout: esperaMs, maxBuffer: 8 * 1024 * 1024 }, (error, salida) => resolver(error ? undefined : salida.trim()));
	});
}

export async function leerGithub(raiz: string): Promise<DatosPR["github"]> {
	const remoto = await ejecutar("git", ["remote", "get-url", "origin"], raiz);
	if (!remoto || !/github\.com/i.test(remoto)) return undefined;
	const salida = await ejecutar("gh", ["pr", "list", "--state", "open", "--limit", "20", "--json", "number,title,headRefName,url"], raiz);
	if (salida === undefined) return { remoto, aviso: "Para ver los pedidos de GitHub hace falta la herramienta gh con tu sesión iniciada (gh auth login)." };
	try {
		const lista = JSON.parse(salida) as { number: number; title: string; headRefName: string; url?: string }[];
		return { remoto, abiertos: lista.map((p) => ({ numero: p.number, titulo: p.title, rama: p.headRefName, ...(/^https:\/\/github\.com\/[\w./-]+$/i.test(p.url ?? "") ? { url: p.url } : {}) })) };
	} catch {
		return { remoto, aviso: "No se pudo leer la lista de GitHub." };
	}
}

export async function leerPedidos(raiz: string): Promise<DatosPR | undefined> {
	try {
		const principal = await ramaPrincipal(raiz);
		const enCarpeta = new Map((await carpetas(raiz)).filter((c) => !c.principal && c.rama).map((c) => [c.rama!, c.ruta] as const));
		const pedidos: PedidoDeUnion[] = [];
		const sinCambios: string[] = [];
		for (const r of await ramas(raiz)) {
			if (r.nombre === principal) continue;
			const commits = (await ejecutar("git", ["log", "--format=%s", `${principal}..${r.nombre}`], raiz))?.split("\n").filter(Boolean) ?? [];
			if (!commits.length) {
				sinCambios.push(r.nombre);
				continue;
			}
			const base = await baseComun(raiz, principal, r.nombre);
			const archivos = await archivosEntre(raiz, base, r.nombre);
			pedidos.push({
				rama: r.nombre,
				base,
				adelante: commits.length,
				commits,
				archivos,
				mas: archivos.reduce((s, a) => s + a.mas, 0),
				menos: archivos.reduce((s, a) => s + a.menos, 0),
				carpeta: enCarpeta.get(r.nombre),
			});
		}
		return { principal, pedidos, sinCambios };
	} catch {
		return undefined;
	}
}
