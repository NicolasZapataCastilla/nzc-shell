import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export type Nivel = "casi nada" | "molesto" | "caro" | "irreversible";
export type CambioDeArchivo = { ruta: string; agregado: string };
export type Motivo = { archivo: string; nivel: Nivel; motivo: string };
export type Clasificacion = { nivel: Nivel; motivos: Motivo[] };

export const NIVELES: Nivel[] = ["casi nada", "molesto", "caro", "irreversible"];

export const QUE_PIDE: Record<Nivel, string> = {
	"casi nada": "Se hace y se reporta; la revisión pasa en silencio.",
	molesto: "Se hace con una comprobación; la revisión pasa en silencio.",
	caro: "Si es grande, plan en la nota de estado. Antes de entregar, se comprueba contra el pedido; la revisión independiente, si lo construyó el equipo y antes de subir, unir o cerrar.",
	irreversible: "Plan en la nota de estado con su fuera de alcance. Guardar en el equipo no se frena; las cuatro lentes, con la seguridad completa, antes de subir, unir o cerrar, y la aprobación de la persona para unir.",
};

const REGISTRO = /^\.memoriam\//;
const DOCUMENTO = /(^|\/)docs?\/|\.(md|mdx|txt|rst|adoc)$|(^|\/)(license|changelog|authors|notice)[^/]*$/i;
const PRUEBA = /(^|\/)(test|tests|__tests__|spec|e2e|pruebas)\/|\.(test|spec)\.[cm]?[jt]sx?$|_test\.go$/i;
const ESTILO = /\.(css|scss|sass|less|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|otf)$/i;

const RUTA_IRREVERSIBLE: [RegExp, string][] = [
	[/(^|[/._-])(auth|login|logout|password|contrase[nñ]a|credential|credencial|jwt|oauth|permission|permiso|guardia|security|seguridad)/i, "seguridad"],
	[/(^|[/._-])(payment|pago|cobro|billing|factura|invoice|checkout|stripe)/i, "pagos"],
	[/(^|\/)(migrations?|migraciones?)\/|(^|[/._-])(migrations?|migraci[oó]n(es)?|migrar)([/._-]|$)|\.sql$|(^|\/)schema\.(prisma|sql)$/i, "datos guardados o migraciones"],
	[/(^|\/)\.env|(^|[/._-])(secret|secreto)|\.(pem|key|pfx|p12)$/i, "secretos"],
	[/(^|\/)\.github\/workflows\/|(^|\/)(dockerfile|docker-compose[^/]*|instalar\.ps1|install\.(sh|ps1)|setup\.(sh|ps1))$|(^|\/)git-hooks\/|(^|\/)(package(-lock)?\.json|go\.(mod|sum)|requirements\.txt|pnpm-lock\.yaml)$/i, "entrega o dependencias"],
];

const CONTENIDO_IRREVERSIBLE: [RegExp, string][] = [
	[/\b(bcrypt|argon2|scrypt|jsonwebtoken|jwt\.(sign|verify)|setCookie|httpOnly|Authorization|Bearer\s)/, "seguridad"],
	[/\b(stripe|culqi|niubiz|izipay|mercadopago)\b/i, "pagos"],
	[/\b(DROP|ALTER|TRUNCATE)\s+TABLE\b|\bDELETE\s+FROM\b|\bUPDATE\s+\w+\s+SET\b/i, "datos guardados o migraciones"],
	[/\b(migrar|migrate)\w*\s*\(/i, "datos guardados o migraciones"],
	[/\bFOR\s+UPDATE\b|\bSERIALIZABLE\b|\bmutex\b|advisory_lock|\bBEGIN\s+TRANSACTION\b/i, "concurrencia"],
	[/\.transaction\((?!\s*(?:["'`[]|[\w$.]+\s*,))/i, "concurrencia"],
	[/^(?![\s\S]*\bindexedDB\b)[\s\S]*\.transaction\((?![^()]*,\s*["'`]read(?:write|only)["'`])/i, "concurrencia"],
];

const PAQUETE = /(^|\/)package\.json$/i;
const TRAE_O_ENTREGA = /"(pre|post)?install"|"(pre|post)?(prepare|publish|pack|version)\w*"|:\s*"(?:[\^~<>=v\s]*\d|\*|latest|next|npm:|git|https?:|file:|link:|workspace:)|"\w*[dD]ependencies"|"(bin|private|publishConfig|overrides)"/;

export function nivelDeArchivo(c: CambioDeArchivo): Motivo {
	const ruta = c.ruta.replace(/\\/g, "/");
	if (REGISTRO.test(ruta)) return { archivo: ruta, nivel: "casi nada", motivo: "registro del trabajo" };
	if (DOCUMENTO.test(ruta)) return { archivo: ruta, nivel: "casi nada", motivo: "texto o documentación" };
	if (PRUEBA.test(ruta)) return { archivo: ruta, nivel: "molesto", motivo: "pruebas" };
	if (ESTILO.test(ruta)) return { archivo: ruta, nivel: "molesto", motivo: "estilo o recursos" };
	if (PAQUETE.test(ruta) && c.agregado.trim() && !TRAE_O_ENTREGA.test(c.agregado)) return { archivo: ruta, nivel: "caro", motivo: "comandos del proyecto" };
	for (const [re, motivo] of RUTA_IRREVERSIBLE) if (re.test(ruta)) return { archivo: ruta, nivel: "irreversible", motivo: `${motivo} (por la ruta)` };
	for (const [re, motivo] of CONTENIDO_IRREVERSIBLE) if (re.test(c.agregado)) return { archivo: ruta, nivel: "irreversible", motivo: `${motivo} (por lo que se agregó)` };
	return { archivo: ruta, nivel: "caro", motivo: "código de la aplicación" };
}

export function clasificar(cambios: CambioDeArchivo[]): Clasificacion {
	const motivos = cambios.map(nivelDeArchivo);
	const nivel = motivos.reduce<Nivel>((max, m) => (NIVELES.indexOf(m.nivel) > NIVELES.indexOf(max) ? m.nivel : max), "casi nada");
	return { nivel, motivos };
}

export function cambiosDeDiferencia(diferencia: string): CambioDeArchivo[] {
	const porArchivo = new Map<string, string[]>();
	let actual: string | undefined;
	for (const fila of diferencia.split(/\r?\n/)) {
		if (fila.startsWith("diff --git ")) {
			actual = /\sb\/(.+)$/.exec(fila)?.[1];
			if (actual && !porArchivo.has(actual)) porArchivo.set(actual, []);
		} else if (fila.startsWith("+++ ") || fila.startsWith("--- ")) {
			continue;
		} else if (actual && fila.startsWith("+")) {
			porArchivo.get(actual)?.push(fila.slice(1));
		}
	}
	return [...porArchivo].map(([ruta, lineas]) => ({ ruta, agregado: lineas.join("\n") }));
}

const TOPE_ARCHIVO_NUEVO = 200 * 1024;

export function cambiosDeLaCarpeta(cwd: string, base = "HEAD"): CambioDeArchivo[] {
	const git = (args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
	const raiz = git(["rev-parse", "--show-toplevel"]).trim();
	let diferencia = "";
	try {
		diferencia = git(["diff", base, "--no-color", "--no-ext-diff", "-U0"]);
	} catch {
		diferencia = git(["diff", "--cached", "--no-color", "--no-ext-diff", "-U0"]);
	}
	const cambios = cambiosDeDiferencia(diferencia);
	const nuevos = git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
	for (const ruta of nuevos) {
		let agregado = "";
		try {
			const archivo = join(raiz, ruta);
			if (statSync(archivo).size <= TOPE_ARCHIVO_NUEVO) agregado = readFileSync(archivo, "utf8");
		} catch {
		}
		cambios.push({ ruta, agregado });
	}
	return cambios;
}

export function informeDeRiesgo(c: Clasificacion): string {
	if (!c.motivos.length) return "Nivel de riesgo: casi nada (sin cambios). " + QUE_PIDE["casi nada"];
	const altos = c.motivos.filter((m) => m.nivel === c.nivel).slice(0, 8);
	return [
		`Nivel de riesgo: ${c.nivel}. ${QUE_PIDE[c.nivel]}`,
		`Por: ${altos.map((m) => `${m.archivo} (${m.motivo})`).join("; ")}${c.motivos.filter((m) => m.nivel === c.nivel).length > altos.length ? "; y otros" : ""}.`,
		`Archivos: ${c.motivos.length}.`,
	].join("\n");
}
