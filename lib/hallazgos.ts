import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { arbolDe } from "./recibo.ts";
import { nivelDeArchivo } from "./riesgo.ts";

export type Hallazgo = { id: string; archivo: string; linea: number; gravedad: "grave" | "minor"; prueba: string; causa: string };
export type Revisado = Hallazgo & { problemas: string[]; opinion: boolean };
export type Lectura = { bloque: boolean; hallazgos: Revisado[] };

export const MAX_PASADAS = 3;
export const MAX_INTENTOS = 2;
export const MAX_CORTADAS = 2;
export const TOPE_LINEAS_ARREGLO = 200;

const COMPROBACION = /`[^`]+`|\b(npm|pnpm|yarn|npx|node|pytest|go test|cargo|git|tsc|eslint|vitest|jest|curl)\b|\btests?\b|\bfails?\b|\bfalla\b|\bfallan\b|\berror\b|\bassert|\bsalida\b|\boutput\b|\bexpected\b|\besperaba\b/i;
const OBSERVADO = /"[^"]{2,}"|«[^»]{2,}»|“[^”]{2,}”|\d|\b(captura|screenshot)\b|[a-z]\w*(?:[-_]\w+)+/i;
const SUPOSICION = /(?<!\p{L})(creo|cre[eo]mos|podr[ií]an?|deber[ií]an?|(?:me|nos) parece|quiz[aá]s?|tal vez|no me gusta|might|may|maybe|perhaps|probably|seems?|i think|could be|should be)(?!\p{L})/iu;

export const pruebaObservable = (prueba: string) => COMPROBACION.test(prueba) || (OBSERVADO.test(prueba) && !SUPOSICION.test(prueba));

export function leerHallazgos(informe: string, raiz: string): Lectura {
	const lineas = informe.replace(/\r\n/g, "\n").split("\n");
	const inicio = lineas.findIndex((l) => /^\s*\**FINDINGS\**\s*:?\s*$/i.test(l));
	if (inicio < 0) return { bloque: false, hallazgos: [] };
	const hallazgos: Revisado[] = [];
	for (const l of lineas.slice(inicio + 1)) {
		const t = l.trim();
		if (!t) {
			if (hallazgos.length) break;
			continue;
		}
		if (/^(RESULT|status:)/i.test(t)) break;
		if (/^(-\s*)?none\.?$/i.test(t)) break;
		if (!t.startsWith("-")) break;
		const partes = t.replace(/^-\s*/, "").split("|").map((p) => p.trim());
		const campo = (n: string) => partes.find((p) => p.toLowerCase().startsWith(`${n}:`))?.slice(n.length + 1).trim() ?? "";
		const h: Hallazgo = {
			id: partes[0] && !partes[0].includes(":") ? partes[0] : `H${hallazgos.length + 1}`,
			archivo: campo("file").replace(/^`|`$/g, ""),
			linea: Number.parseInt(campo("line"), 10),
			gravedad: campo("severity").toLowerCase() as Hallazgo["gravedad"],
			prueba: campo("proof"),
			causa: campo("cause"),
		};
		const problemas: string[] = [];
		const ruta = h.archivo ? join(raiz, h.archivo) : "";
		const existe = !!ruta && existsSync(ruta) && statSync(ruta).isFile();
		if (!h.archivo) problemas.push("no file");
		else if (!existe) problemas.push(`file ${h.archivo} does not exist`);
		if (!Number.isInteger(h.linea) || h.linea < 1) problemas.push("no valid line");
		else if (existe && h.linea > readFileSync(ruta, "utf8").split("\n").length) problemas.push(`line ${h.linea} is past the end of ${h.archivo}`);
		if (h.gravedad !== "grave" && h.gravedad !== "minor") problemas.push("severity must be grave or minor");
		if (!h.prueba) problemas.push("no proof");
		if (!h.causa) problemas.push("no cause");
		hallazgos.push({ ...h, problemas, opinion: !!h.prueba && !pruebaObservable(h.prueba) });
	}
	return { bloque: true, hallazgos };
}

export const graves = (l: Lectura) => l.hallazgos.filter((h) => h.gravedad === "grave" && !h.problemas.length && !h.opinion);

export type Revision = {
	pasadas: number;
	intentos: number;
	abiertos: Hallazgo[];
	cortadas?: number;
	primera?: { arbol: string; archivos: string[]; lineas: number };
};

export const revisionNueva = (): Revision => ({ pasadas: 0, intentos: 0, abiertos: [] });

export const pasadaCortada = (r: Revision): Revision => ({ ...r, cortadas: (r.cortadas ?? 0) + 1 });

export function revisionTrasLaPersona(r: Revision): Revision {
	return frenoDeLaPasada(r) ? { ...revisionNueva(), pasadas: r.abiertos.length ? 1 : 0, abiertos: r.abiertos } : r;
}

const esDePruebas = (archivo: string) => nivelDeArchivo({ ruta: archivo, agregado: "" }).motivo === "pruebas";

export function diferenciaEntre(raiz: string, desde: string, hasta: string): { archivos: string[]; lineas: number } {
	try {
		const salida = execFileSync("git", ["diff", "--numstat", desde, hasta], { cwd: raiz, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 20000 });
		let lineas = 0;
		const archivos: string[] = [];
		for (const l of salida.split("\n").filter(Boolean)) {
			const [mas, menos, archivo] = l.split("\t");
			lineas += (Number(mas) || 0) + (Number(menos) || 0);
			if (archivo) archivos.push(archivo);
		}
		return { archivos, lineas };
	} catch {
		return { archivos: [], lineas: 0 };
	}
}

export function frenoDeLaPasada(r: Revision, arreglo?: { archivos: string[]; lineas: number }): string | undefined {
	const persona = "Stop here and hand the decision to the person: explain what is still open.";
	if ((r.cortadas ?? 0) >= MAX_CORTADAS) return `[ODD] Blocked: ${MAX_CORTADAS} reviews ended without finishing. Stop here: deliver what there is and tell the person exactly what was not checked and why.`;
	if (r.pasadas >= MAX_PASADAS) return `[ODD] Blocked: this work already had ${MAX_PASADAS} review passes. ${persona}`;
	if (r.abiertos.length && r.intentos >= MAX_INTENTOS) return `[ODD] Blocked: ${MAX_INTENTOS} correction attempts are used up and grave findings are still open. ${persona}`;
	if (r.primera && arreglo) {
		const presupuesto = Math.max(TOPE_LINEAS_ARREGLO, Math.ceil(r.primera.lineas / 2));
		const fuera = arreglo.archivos.filter((a) => !r.primera!.archivos.includes(a) && !esDePruebas(a));
		if (fuera.length) return `[ODD] Blocked: the fixes touched files outside the original change (${fuera.join(", ")}). ${persona}`;
		if (arreglo.lineas > presupuesto) return `[ODD] Blocked: the fixes changed ${arreglo.lineas} lines, over the budget of ${presupuesto} (half the original change, and at least ${TOPE_LINEAS_ARREGLO}). ${persona}`;
	}
	return undefined;
}

export function encargoDeLaSegundaPasada(r: Revision): string {
	if (!r.abiertos.length) return "";
	const lista = r.abiertos.map((h) => `- ${h.id} | file: ${h.archivo} | line: ${h.linea} | cause: ${h.causa}`).join("\n");
	return `\n\nThis is pass ${r.pasadas + 1}. Check ONLY these fixed findings, not the whole change again. Reproduce each one again on the current version, and its test if the project has tests; report a new finding only if a fix caused it or it leaves the request unmet:\n${lista}`;
}

export function resumenDeLaPasada(l: Lectura, frenan: Hallazgo[]): string {
	if (!l.bloque) return "[ODD] Unverified: the verifier report has no FINDINGS block, so the code cannot certify it. No receipt taken; ask for the review again with that block.";
	const partes: string[] = [];
	const malos = l.hallazgos.filter((h) => h.problemas.length);
	if (malos.length) partes.push(`Malformed findings (not counted): ${malos.map((h) => `${h.id} (${h.problemas.join(", ")})`).join("; ")}.`);
	const opiniones = l.hallazgos.filter((h) => h.gravedad === "grave" && !h.problemas.length && h.opinion);
	if (opiniones.length) partes.push(`Grave findings without observable proof are opinions and do not block; mention them to the person: ${opiniones.map((h) => h.id).join(", ")}.`);
	if (frenan.length) partes.push(`Code verdict: fail. Correct these grave findings in one single round, together with the minor ones this change caused that the person would notice; add a permanent test for each only if the project already has tests. Correct yourself what you built; if a helper built it, send that same helper (continuar) one correction with everything: what changes, where and how it must behave. Then ask for the review again, only for these: ${frenan.map((h) => `${h.id} (${h.archivo}:${h.linea})`).join(", ")}.`);
	else partes.push("Code verdict: pass (no grave findings with observable proof).");
	if (l.hallazgos.some((h) => h.gravedad === "minor" && !h.problemas.length)) partes.push("Of the minor findings, those this change caused and the person would notice are corrected in the same round; list the rest, and problems that existed before this change, for the person as pending.");
	return `[ODD] ${partes.join(" ")}`;
}

export const textoDeLaCarpetaTemporal = (carpeta: string) =>
	`\n\nScratch folder for reproductions: ${carpeta}. To prove a finding you may create and run node or python scripts only there (absolute paths with forward slashes, the script path right after node or python); never write in the project. The project's own checks can be run where they are, with their relative path (node verificacion/x.mjs, python tests/x.py). The code compares the project before and after your review.`;

const MARCA_SIN_LEER = "sin-leer:";

const ESTADO_PARA_LO_QUE_SIGUE = ["MERGE_HEAD", "MERGE_MODE", "MERGE_MSG", "SQUASH_MSG", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply", "sequencer", "rr-cache", join("info", "grafts"), "shallow", join("objects", "info", "alternates"), join("info", "sparse-checkout")];

function estadoDeGit(cwd: string): string {
	const sinLeer: string[] = [];
	const git = (args: string[]) => {
		try {
			return execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 20000, maxBuffer: 256 * 1024 * 1024 }).trim();
		} catch (error) {
			if (gitNoTermino(error)) sinLeer.push(args.join(" "));
			return "";
		}
	};
	const leer = (ruta: string) => {
		try {
			return readFileSync(ruta, "utf8");
		} catch {
			return "";
		}
	};
	const ruta = (que: string) => resolve(cwd, git(["rev-parse", "--git-path", que]) || join(".git", que));
	const contenido = (carpeta: string) => {
		try {
			return (readdirSync(carpeta, { recursive: true }) as string[]).sort().map((a) => `${a}\n${leer(join(carpeta, a))}`);
		} catch {
			return undefined;
		}
	};
	const carpetasDeHooks = [...new Set([ruta("hooks"), resolve(cwd, git(["rev-parse", "--git-common-dir"]) || ".git", "hooks")])];
	const hooks = carpetasDeHooks.flatMap((carpeta) => [carpeta, ...(contenido(carpeta) ?? [])]);
	const aMedias = ESTADO_PARA_LO_QUE_SIGUE.flatMap((nombre) => {
		const donde = ruta(nombre);
		const archivos = contenido(donde);
		if (archivos) return [nombre, ...archivos];
		return existsSync(donde) ? [nombre, leer(donde)] : [];
	});
	const partes = [
		git(["rev-parse", "HEAD"]),
		git(["symbolic-ref", "-q", "HEAD"]),
		git(["for-each-ref", "--format=%(refname) %(objectname)"])
			.split("\n")
			.filter((l) => !l.startsWith("refs/puntos/"))
			.join("\n"),
		git(["config", "--list", "--show-origin"]),
		leer(ruta(join("info", "exclude"))),
		leer(ruta(join("info", "attributes"))),
		git(["ls-files", "--stage", "-v"])
			.split("\n")
			.filter((l) => !/\t\.memoriam\//.test(l))
			.join("\n"),
		...aMedias,
		...hooks,
	];
	if (sinLeer.length) return `${MARCA_SIN_LEER}${sinLeer.join(", ")}`;
	return createHash("sha1").update(partes.join("\0")).digest("hex");
}

export function gitNoTermino(error: unknown): boolean {
	return typeof (error as { status?: unknown } | undefined)?.status !== "number";
}

export function fotoDeLaRevision(cwd: string): string | undefined {
	const arbol = arbolDe(cwd);
	if (arbol) return `${arbol} ${estadoDeGit(cwd)}`;
	return hayGit(cwd) ? `${MARCA_SIN_LEER}the working tree` : undefined;
}

function hayGit(cwd: string): boolean {
	try {
		return execFileSync("git", ["rev-parse", "--is-inside-work-tree"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 20000 }).trim() === "true";
	} catch (error) {
		return gitNoTermino(error);
	}
}

export function proyectoCambiadoEnLaRevision(antes: string | undefined, despues: string | undefined): string | undefined {
	if (!antes) return undefined;
	const sinLeer = [antes, despues].map((f) => f?.split(MARCA_SIN_LEER)[1]).find((x) => x !== undefined);
	if (sinLeer !== undefined) return `[ODD] Unverified: Git could not be read to compare the project before and after the review (could not read: ${sinLeer}). No receipt taken. Tell the person and ask for the review again.`;
	if (antes === despues) return undefined;
	return "[ODD] Unverified: the project files changed while the verifier worked (its files, or its Git state: commits, branches, config, local excludes or hooks), and it must only read and write in its scratch folder. No receipt taken. Tell the person, check what changed with git status, git diff, git log and the Git hooks and config, and ask for the review again.";
}

export function contextoDelEncargo(c: { nota?: string; base?: string }): string {
	const partes: string[] = [];
	if (c.nota) partes.push(`Status note with the plan: ${c.nota} (read it first; check the change against its objective and out of scope).`);
	if (c.base && c.base !== "HEAD") partes.push(`Changes to review: everything since commit ${c.base.slice(0, 7)} (git diff ${c.base.slice(0, 7)}), committed or not, plus new files.`);
	return partes.length ? `\n\n${partes.join("\n")}` : "";
}
