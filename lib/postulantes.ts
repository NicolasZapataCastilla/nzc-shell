import { mkdirSync, readFileSync } from "node:fs";
import { escribirSeguro } from "./escribir.ts";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type Consumo, nombreVentana } from "./cuentas/consumo.ts";
import { clasificarCostos, costoPorCorrida, type CostoRelativo, cualidadesEnTexto, type Medicion, MEDICIONES_GUARDADAS } from "./medicion.ts";
import { esfuerzosAdmitidos, type TipoFalla } from "./reglas-reparto.ts";
import { familiaDe } from "./reparto.ts";

const PAQUETE = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export type PoliticaDeDatos = { cuenta: string; texto: string; enlace: string; fecha: string };
export type DatosDeProveedores = { venceEnDias: number; proveedores: Record<string, PoliticaDeDatos> };

export function leerDatosDeProveedores(archivo = join(PAQUETE, "config", "datos-de-proveedores.json")): DatosDeProveedores {
	try {
		const crudo = JSON.parse(readFileSync(archivo, "utf8")) as { vence_en_dias?: unknown; proveedores?: Record<string, Partial<PoliticaDeDatos>> };
		const proveedores: Record<string, PoliticaDeDatos> = {};
		for (const [k, v] of Object.entries(crudo.proveedores ?? {})) {
			if (typeof v?.texto === "string" && typeof v.enlace === "string" && typeof v.fecha === "string") proveedores[k] = { cuenta: v.cuenta ?? k, texto: v.texto, enlace: v.enlace, fecha: v.fecha };
		}
		return { venceEnDias: typeof crudo.vence_en_dias === "number" ? crudo.vence_en_dias : 183, proveedores };
	} catch {
		return { venceEnDias: 183, proveedores: {} };
	}
}

export type Fiabilidad = { bien: number; cuenta: number; pasajera: number; otra: number; ultimaFalla?: number };
export type Observado = { vistos: string[]; fiabilidad: Record<string, Fiabilidad>; mediciones?: Record<string, Medicion[]> };

export const archivoPostulantes = (carpetaPi: string) => join(carpetaPi, "postulantes.json");

export function leerObservado(carpetaPi: string): Observado | undefined {
	try {
		const crudo = JSON.parse(readFileSync(archivoPostulantes(carpetaPi), "utf8")) as Partial<Observado>;
		return {
			vistos: Array.isArray(crudo.vistos) ? crudo.vistos.filter((x) => typeof x === "string") : [],
			fiabilidad: crudo.fiabilidad && typeof crudo.fiabilidad === "object" ? crudo.fiabilidad : {},
			mediciones: crudo.mediciones && typeof crudo.mediciones === "object" ? crudo.mediciones : {},
		};
	} catch {
		return undefined;
	}
}

function escribirObservado(carpetaPi: string, o: Observado): void {
	try {
		mkdirSync(carpetaPi, { recursive: true });
		escribirSeguro(archivoPostulantes(carpetaPi), `${JSON.stringify(o, null, "\t")}\n`);
	} catch {
	}
}

export function anotarResultado(carpetaPi: string, modelo: string, falla: TipoFalla | "otra" | undefined, ahora = Date.now()): void {
	if (falla === "no-pasa") return;
	const o = leerObservado(carpetaPi) ?? { vistos: [], fiabilidad: {} };
	const f = o.fiabilidad[modelo] ?? { bien: 0, cuenta: 0, pasajera: 0, otra: 0 };
	o.fiabilidad[modelo] = f;
	if (!falla) f.bien++;
	else {
		f[falla]++;
		f.ultimaFalla = ahora;
	}
	escribirObservado(carpetaPi, o);
}

export function anotarMedicion(carpetaPi: string, modelo: string, m: Medicion): void {
	const o = leerObservado(carpetaPi) ?? { vistos: [], fiabilidad: {} };
	const mediciones = o.mediciones ?? {};
	mediciones[modelo] = [...(mediciones[modelo] ?? []), m].slice(-MEDICIONES_GUARDADAS);
	escribirObservado(carpetaPi, { ...o, mediciones });
}

export const ultimaMedicion = (o: Observado | undefined, modelo: string): Medicion | undefined => o?.mediciones?.[modelo]?.at(-1);

export function anotarVistos(carpetaPi: string, conectados: string[]): string[] {
	const o = leerObservado(carpetaPi);
	if (!o) {
		escribirObservado(carpetaPi, { vistos: [...new Set(conectados)], fiabilidad: {} });
		return [];
	}
	const nuevos = conectados.filter((m) => !o.vistos.includes(m));
	if (nuevos.length) escribirObservado(carpetaPi, { ...o, vistos: [...o.vistos, ...nuevos] });
	return [...new Set(nuevos)];
}

export type ModeloDelCatalogo = {
	provider: string;
	id: string;
	name?: string;
	api?: string;
	baseUrl?: string;
	input?: string[];
	reasoning?: boolean;
	thinkingLevelMap?: Partial<Record<string, unknown>>;
	contextWindow?: number;
	maxTokens?: number;
	cost?: { input: number; output: number; cacheRead?: number; cacheWrite?: number };
};

export type ViaPostulante = "suscripcion" | "api" | "local";
export type Postulante = {
	modelo: string;
	nombre: string;
	tuberia: string;
	via: ViaPostulante;
	familia: string;
	familiaCorregida: boolean;
	imagenes: boolean;
	razonamiento: boolean;
	esfuerzos: string[];
	contexto?: number;
	salida?: number;
	precio?: { entrada: number; salida: number; deLista: boolean };
	saleDelEquipo: boolean;
	politica?: PoliticaDeDatos & { vencida: boolean };
	consumo?: Consumo;
	pausa?: number;
	fiabilidad?: Fiabilidad;
	medicion?: Medicion;
	costoRelativo?: CostoRelativo;
	nuevo: boolean;
};

export type Contexto = {
	esSuscripcion: (m: ModeloDelCatalogo) => boolean;
	esLocal: (m: ModeloDelCatalogo) => boolean;
	precioDeLista: (m: ModeloDelCatalogo) => ModeloDelCatalogo["cost"] | undefined;
	consumo: (proveedor: string) => Consumo | undefined;
	pausa: (modelo: string) => number | undefined;
	familias?: Record<string, string>;
	datos: DatosDeProveedores;
	observado?: Observado;
	nuevos: Set<string>;
	ahora?: number;
};

export function postulante(m: ModeloDelCatalogo, c: Contexto): Postulante {
	const modelo = `${m.provider}/${m.id}`;
	const local = c.esLocal(m);
	const via: ViaPostulante = local ? "local" : c.esSuscripcion(m) ? "suscripcion" : "api";
	const propio = m.cost && (m.cost.input > 0 || m.cost.output > 0) ? m.cost : undefined;
	const lista = !propio && via === "suscripcion" ? c.precioDeLista(m) : undefined;
	const precio = propio ? { entrada: propio.input, salida: propio.output, deLista: false } : lista ? { entrada: lista.input, salida: lista.output, deLista: true } : undefined;
	const pol = c.datos.proveedores[m.provider];
	const ahora = c.ahora ?? Date.now();
	return {
		modelo,
		nombre: m.name || m.id,
		tuberia: m.provider,
		via,
		familia: familiaDe(modelo, c.familias),
		familiaCorregida: !!c.familias?.[modelo],
		imagenes: !!m.input?.includes("image"),
		razonamiento: !!m.reasoning,
		esfuerzos: esfuerzosAdmitidos(m),
		contexto: m.contextWindow,
		salida: m.maxTokens,
		precio,
		saleDelEquipo: !local,
		politica: pol && !local ? { ...pol, vencida: ahora - Date.parse(pol.fecha) > c.datos.venceEnDias * 86_400_000 } : undefined,
		consumo: c.consumo(m.provider),
		pausa: c.pausa(modelo),
		fiabilidad: c.observado?.fiabilidad[modelo],
		medicion: ultimaMedicion(c.observado, modelo),
		nuevo: c.nuevos.has(modelo),
	};
}

export function postulantes(conectados: ModeloDelCatalogo[], c: Contexto): Postulante[] {
	const lista = conectados.map((m) => postulante(m, c));
	const relativos = clasificarCostos(Object.fromEntries(lista.filter((p) => p.medicion).map((p) => [p.modelo, costoPorCorrida(p.medicion!, p.precio)])), new Set(lista.filter((p) => p.via === "local").map((p) => p.modelo)));
	for (const p of lista) p.costoRelativo = relativos[p.modelo];
	return lista.sort((a, b) => a.familia.localeCompare(b.familia, "es") || a.modelo.localeCompare(b.modelo, "es"));
}

const miles = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)} M` : n >= 1000 ? `${Math.round(n / 1000)} k` : String(n));
const dinero = (n: number) => `$${n < 1 ? n.toFixed(2) : +n.toFixed(2)}`;
export const NOMBRE_VIA: Readonly<Record<ViaPostulante, string>> = { suscripcion: "suscripción", api: "API", local: "local" };
export const VIA_CORTA: Readonly<Record<ViaPostulante, string>> = { suscripcion: "sub", api: "api", local: "local" };

export function textoFiabilidad(f: Fiabilidad | undefined): string | undefined {
	if (!f) return undefined;
	const total = f.bien + f.cuenta + f.pasajera + f.otra;
	if (!total) return undefined;
	const partes = [`${total} ${total === 1 ? "encargo" : "encargos"}, ${f.bien} bien`];
	if (f.pasajera) partes.push(`${f.pasajera} ${f.pasajera === 1 ? "caída o tiempo agotado" : "caídas o tiempos agotados"}`);
	if (f.cuenta) partes.push(`${f.cuenta} por límite o acceso de la cuenta`);
	if (f.otra) partes.push(`${f.otra} ${f.otra === 1 ? "otra falla" : "otras fallas"}`);
	return partes.join(" · ");
}

export function textoConsumo(c: Consumo | undefined): string {
	if (!c) return "sin lectura de su cuenta";
	if (c.aviso && !c.ventanas?.length && !c.saldo) return c.aviso;
	const partes: string[] = [];
	for (const v of c.ventanas ?? []) partes.push(`${nombreVentana(v.minutos)} al ${Math.round(v.uso)} %`);
	if (c.saldo) partes.push(`saldo ${c.saldo.monto.toFixed(2)} ${c.saldo.moneda}`);
	if (c.encendido !== undefined) partes.push(c.encendido ? "encendido" : "apagado");
	const origen = c.origen === "real" ? "" : ` (${c.origen})`;
	return (partes.join(" · ") || "sin datos") + origen;
}

export function fichaDePostulante(p: Postulante): string {
	const precio = p.via === "local"
		? "sin costo por token (corre en tu equipo)"
		: p.precio
			? `${dinero(p.precio.entrada)} de entrada y ${dinero(p.precio.salida)} de salida por millón de tokens${p.precio.deLista ? " (precio de lista de su API: la suscripción se paga por cupo)" : ""}`
			: p.via === "suscripcion" ? "se paga por cupo; sin precio de lista en el catálogo" : "el catálogo no trae su precio";
	const politica = p.via === "local"
		? "* No salen del equipo: el modelo corre en él."
		: p.politica
			? `* Salen del equipo hacia ${p.politica.cuenta}.\n* ${p.politica.texto}\n* Fuente: [su página](${p.politica.enlace}), verificada el ${p.politica.fecha.split("-").reverse().join("/")}${p.politica.vencida ? ". **Vencida: hay que volver a verificarla.**" : "."}`
			: "* Salen del equipo.\n* La política de este proveedor sobre guardar lo que envías no está verificada: revísala antes de enviarle datos delicados.";
	const estado = [
		`* ${p.pausa ? `En pausa hasta las ${new Date(p.pausa).toTimeString().slice(0, 5)}` : "Conectado"}.`,
		`* Su cuenta: ${textoConsumo(p.consumo)}.`,
		`* Fiabilidad observada: ${textoFiabilidad(p.fiabilidad) ?? "todavía no ocupó ningún puesto"}.`,
	];
	return [
		`# ${p.nombre}`,
		"",
		`**Tubería:** ${p.tuberia} · **Vía:** ${NOMBRE_VIA[p.via]} · **Familia:** ${p.familia} (${p.familiaCorregida ? "corregida por ti" : "deducida del nombre"})${p.nuevo ? " · **nuevo**" : ""}`,
		"",
		"## Datos del catálogo",
		"",
		`* Lee: texto${p.imagenes ? " e imágenes" : ""}.`,
		`* Razonamiento: ${p.razonamiento ? `sí; esfuerzos que admite: ${p.esfuerzos.join(", ")}` : "no"}.`,
		`* Ventana de contexto: ${p.contexto ? `${miles(p.contexto)} tokens` : "sin dato"} · salida máxima: ${p.salida ? `${miles(p.salida)} tokens` : "sin dato"}.`,
		`* Precio: ${precio}.`,
		"",
		"## Tus datos",
		"",
		politica,
		"",
		"## Estado",
		"",
		...estado,
		"",
		"## Cualidades",
		"",
		...(p.medicion
			? cualidadesEnTexto(p.medicion, { precio: p.precio, local: p.via === "local", suscripcion: p.via === "suscripcion", relativo: p.costoRelativo })
			: ["* Sin medir: criterio, obediencia, atajos, herramientas, idioma, velocidad y costo salen de la medición base (▶ Medir en su menú de POSTULANTES)."]),
		"",
		"## Para el desarrollador",
		"",
		`* Modelo: \`${p.modelo}\``,
		"* La familia se corrige con clic en su fila de POSTULANTES (se guarda en `familias` de `reparto.json`).",
		"* La medición base es una tarea fija calificada por código (`lib/medicion.ts`); sus resultados se guardan en `postulantes.json` de la carpeta de Pi.",
	].join("\n");
}
