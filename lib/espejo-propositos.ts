import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

export const CARPETA_ESPEJOS = join(".memoriam", "propositos");
export const ARCHIVO_ESPEJO = "proposito.json";

export const CAMPOS_DURABLES = ["nombre", "estado", "creado", "actualizado", "resultado", "historial", "parte", "asignado"] as const;

export type DatosDurables = Partial<Record<(typeof CAMPOS_DURABLES)[number], unknown>>;

export const rutaEspejo = (parte: string, id: string) => join(parte, CARPETA_ESPEJOS, id, ARCHIVO_ESPEJO);

export function datosDurables(p: Record<string, unknown>, carpetaProyecto?: string): DatosDurables {
	const d: DatosDurables = {};
	for (const campo of CAMPOS_DURABLES) {
		let valor = p[campo];
		if (valor === undefined) continue;
		if (campo === "parte" && typeof valor === "string" && carpetaProyecto) valor = relative(carpetaProyecto, valor).replace(/\\/g, "/");
		if (campo === "historial" && Array.isArray(valor) && carpetaProyecto) {
			valor = valor.map((h: { desde?: string }) => (h?.desde ? { ...h, desde: relative(carpetaProyecto, h.desde).replace(/\\/g, "/") } : h));
		}
		d[campo] = valor;
	}
	return d;
}

const dentroDe = (madre: string, ruta: string) => {
	const rel = relative(resolve(madre), resolve(ruta));
	return rel === "" || (!rel.startsWith("..") && !/^[a-zA-Z]:/.test(rel));
};

export function parteDelProposito(p: { parte?: string; historial?: { desde?: string }[] }, partes: string[]): string | undefined {
	if (p.parte) return partes.find((x) => resolve(x) === resolve(p.parte!));
	const desdes = (p.historial ?? []).map((h) => h?.desde).filter((d): d is string => !!d).reverse();
	for (const d of desdes) {
		const parte = partes.find((x) => dentroDe(x, d));
		if (parte) return parte;
	}
	return undefined;
}

function git(cwd: string, args: string[]): string {
	return execFileSync("git", args, { cwd, encoding: "utf8", timeout: 8000, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
}

export type ResultadoEspejo = "igual" | "guardado" | "escrito-sin-guardar" | "sin-parte" | "error";

function comparable(texto: string): string {
	const datos = JSON.parse(texto) as { asignado?: { quien?: unknown; equipo?: unknown } };
	const a = datos.asignado;
	return JSON.stringify(a ? { ...datos, asignado: { quien: String(a.quien ?? "").replace(/ · sesión .*$/, ""), equipo: a.equipo } } : datos);
}

function mismoContenido(ruta: string, texto: string): boolean {
	try {
		return comparable(readFileSync(ruta, "utf8")) === comparable(texto);
	} catch {
		return false;
	}
}

export function escribirEspejo(id: string, datos: DatosDurables, parte: string | undefined): ResultadoEspejo {
	if (!parte || !existsSync(join(parte, ".git"))) return "sin-parte";
	try {
		const ruta = rutaEspejo(parte, id);
		const texto = JSON.stringify(datos, null, 2) + "\n";
		if (mismoContenido(ruta, texto)) return "igual";
		mkdirSync(dirname(ruta), { recursive: true });
		writeFileSync(ruta + ".tmp", texto, "utf8");
		renameSync(ruta + ".tmp", ruta);
		const rel = relative(parte, ruta).replace(/\\/g, "/");
		try {
			git(parte, ["add", "--", rel]);
			const autor = (() => {
				try {
					return git(parte, ["config", "user.name"]) ? [] : ["-c", "user.name=Organización agéntica", "-c", "user.email=entorno@local"];
				} catch {
					return ["-c", "user.name=Organización agéntica", "-c", "user.email=entorno@local"];
				}
			})();
			git(parte, [...autor, "commit", "-q", "-m", `Propósito ${String(datos.nombre ?? id)}: ${String(datos.estado ?? "").replace(/_/g, " ")}`.trim(), "--", rel]);
			return "guardado";
		} catch {
			return "escrito-sin-guardar";
		}
	} catch {
		return "error";
	}
}

export function leerEspejos(partes: string[]): { id: string; datos: DatosDurables; parte: string }[] {
	const lista: { id: string; datos: DatosDurables; parte: string }[] = [];
	for (const parte of partes) {
		const madre = join(parte, CARPETA_ESPEJOS);
		let ids: string[] = [];
		try {
			ids = readdirSync(madre).filter((n) => statSync(join(madre, n)).isDirectory());
		} catch {
			continue;
		}
		for (const id of ids) {
			try {
				const datos = JSON.parse(readFileSync(join(madre, id, ARCHIVO_ESPEJO), "utf8")) as DatosDurables;
				if (typeof datos?.nombre === "string" && datos.nombre.trim()) lista.push({ id, datos, parte });
			} catch {
			}
		}
	}
	return lista;
}

export function datosLocales(d: DatosDurables, carpetaProyecto: string): DatosDurables {
	const r: DatosDurables = { ...d };
	if (typeof r.parte === "string") r.parte = join(carpetaProyecto, r.parte);
	if (Array.isArray(r.historial)) r.historial = r.historial.map((h: { desde?: string }) => (h?.desde ? { ...h, desde: join(carpetaProyecto, h.desde) } : h));
	return r;
}
