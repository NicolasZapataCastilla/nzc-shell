import type { IdNivel } from "./niveles.ts";
import type { Postulante } from "./postulantes.ts";
import { candidatos, dejaLaCuenta, revisarReparto } from "./reglas-reparto.ts";
import { type ArchivoReparto, BASE_DEL_NIVEL, cadena, fijadoDe, type Nivel, type Paso, PUESTOS_BASE, queUsa, repartoVigente, TOPE_POR_NIVEL } from "./reparto.ts";

export type EstadoPuesto = "existe" | "metodologia" | "por medir" | "local";
export type Ficha = { id: string; nombre: string; nivel: Nivel; estado: EstadoPuesto; proposito: string; puede: string; seActiva: string; exige: string };

export const FICHAS: readonly Ficha[] = [
	{ id: "principal", nombre: "Principal", nivel: "direccion", estado: "existe", proposito: "Conversa, calcula tamaño y riesgo, delega con motivo, junta y cierra con lo comprobado.", puede: "Leer, escribir y lanzar puestos.", seActiva: "Siempre: es el modelo de la barra.", exige: "Criterio, obediencia y contexto largo." },
	{ id: "planificador", nombre: "Planificador", nivel: "direccion", estado: "por medir", proposito: "Ayudante liviano que arma el plan de un trabajo grande (objetivo, límites, fuera de alcance, prueba de término y tareas con criterio); el Principal lo presenta.", puede: "Leer y escribir la nota de estado.", seActiva: "En trabajos grandes.", exige: "El mejor criterio disponible." },
	{ id: "verificador", nombre: "Verificador", nivel: "control", estado: "existe", proposito: "Con contexto limpio, prueba el trabajo como lo usaría la persona, lo compara con su pedido y busca dónde falla.", puede: "Leer y correr comprobaciones.", seActiva: "Cuando construye el equipo, y antes de subir, unir o cerrar lo caro o irreversible.", exige: "Criterio; un modelo de otra familia que el que hizo el trabajo." },
	{ id: "refutador", nombre: "Refutador", nivel: "control", estado: "metodologia", proposito: "Comprueba un hallazgo grave que es solo opinión antes de corregirlo.", puede: "Leer.", seActiva: "Ante hallazgos graves sin prueba.", exige: "Barato y rápido." },
	{ id: "examinador", nombre: "Examinador", nivel: "control", estado: "por medir", proposito: "Antes del trabajo, escribe los criterios visibles y las comprobaciones ocultas.", puede: "Escribir en su espacio de comprobaciones.", seActiva: "En lo caro y lo irreversible.", exige: "Criterio medio." },
	{ id: "vigia", nombre: "Vigía", nivel: "control", estado: "por medir", proposito: "Revisa las barreras de cada guardado: primero con código; un modelo solo para lo que necesita juicio.", puede: "Leer y avisar.", seActiva: "Por eventos, en cada guardado.", exige: "Local o el más barato." },
	{ id: "explorador", nombre: "Explorador", nivel: "ejecucion", estado: "existe", proposito: "Lee archivos y la web y devuelve un resumen corto.", puede: "Leer.", seActiva: "Cuando entender pide más de una tanda de lectura.", exige: "Barato, rápido y contexto largo." },
	{ id: "trabajador", nombre: "Trabajador", nivel: "ejecucion", estado: "existe", proposito: "Construye y corrige según el plan del Principal, solo en lo asignado, y comprueba su parte sin guardar.", puede: "Leer y escribir lo asignado.", seActiva: "En un entregable nuevo, en paralelo o cuando se llena el contexto del Principal.", exige: "Barato y obediente." },
	{ id: "redactor", nombre: "Redactor", nivel: "servicio", estado: "existe", proposito: "Redactor de memoria: mantiene al día la nota de estado del propósito.", puede: "Escribir la nota de estado.", seActiva: "Lo lanza nzc-shell al terminar cada respuesta, si hay una nota de estado.", exige: "El más barato." },
	{ id: "nombrador", nombre: "Nombrador", nivel: "servicio", estado: "existe", proposito: "Propone el nombre de cada guardado.", puede: "Solo responder, sin herramientas.", seActiva: "Lo lanza nzc-shell al guardar cambios.", exige: "El más barato." },
	{ id: "consulta", nombre: "Consulta", nivel: "servicio", estado: "existe", proposito: "Consulta al margen: responde una pregunta rápida sin sumarla a la conversación (/btw).", puede: "Leer archivos y buscar en la web.", seActiva: "Cuando la persona la pide.", exige: "El más barato." },
];

export const NOMBRE_NIVEL: Readonly<Record<Nivel, string>> = { direccion: "Dirección", control: "Control", ejecucion: "Ejecución", servicio: "Servicio" };
export const NOMBRE_ESTADO: Readonly<Record<EstadoPuesto, string>> = { existe: "existe", metodologia: "en la metodología", "por medir": "por medir", local: "de nzc-shell" };
const NIVELES: Nivel[] = ["direccion", "control", "ejecucion", "servicio"];

export type PuestoDeArchivo = { id: string; nombre: string; descripcion: string; nivel?: Nivel; herramientas?: string[]; archivo: string };

export function fichas(locales: PuestoDeArchivo[]): Ficha[] {
	const propios: Ficha[] = locales
		.filter((p) => !PUESTOS_BASE[p.id] && p.nivel)
		.map((p) => ({ id: p.id, nombre: p.nombre.charAt(0).toUpperCase() + p.nombre.slice(1), nivel: p.nivel!, estado: "local", proposito: p.descripcion, puede: p.herramientas?.length ? `Usar ${p.herramientas.join(", ")}.` : "Lo que digan sus instrucciones.", seActiva: "Cuando el Principal le delega.", exige: `Hereda del ${nombreDe(BASE_DEL_NIVEL[p.nivel!])} hasta que lo asignes.` }));
	return NIVELES.flatMap((n) => [...FICHAS.filter((f) => f.nivel === n), ...propios.filter((f) => f.nivel === n)]);
}

const nombreDe = (id: string) => FICHAS.find((f) => f.id === id)?.nombre ?? id;

export function fichaEnMarkdown(f: Ficha, deArchivo?: PuestoDeArchivo): string {
	const filas = [
		`**Nivel:** ${NOMBRE_NIVEL[f.nivel]} · **Estado:** ${NOMBRE_ESTADO[f.estado]}`,
		"",
		`* **Propósito:** ${f.proposito}`,
		`* **Puede:** ${f.puede}`,
		`* **Se activa:** ${f.seActiva}`,
		`* **Exige:** ${f.exige}`,
	];
	const tecnico: string[] = [];
	if (f.id === "principal") tecnico.push("* Sin fila en la asignación: lo ocupa el modelo elegido en la barra de abajo.");
	if (deArchivo?.herramientas?.length) tecnico.push(`* Herramientas: ${deArchivo.herramientas.map((h) => `\`${h}\``).join(", ")}`);
	if (deArchivo?.archivo) tecnico.push(`* Archivo: \`${deArchivo.archivo}\``);
	if (f.estado === "por medir") tecnico.push("* Apagado: entra solo si la medición base muestra que vale lo que cuesta.");
	if (f.estado === "metodologia") tecnico.push("* Sin archivo de puesto todavía: aparece apagado en la asignación.");
	return [`# ${f.nombre}`, "", ...filas, ...(tecnico.length ? ["", "## Para el desarrollador", "", ...tecnico] : [])].join("\n");
}

export type Salto = { motivo: "pausa" | "aviso" | "tope" | "sensible"; hasta?: number };
export type PasoVista = Paso & { salto?: Salto; usado: boolean };
export type ModoFila = "propia" | "barra" | "conversacion" | "hereda" | "apagado";
export type FilaVista = {
	id: string;
	nombre: string;
	nivel: Nivel;
	modo: ModoFila;
	hereda?: string;
	pasos: PasoVista[];
	tope: number;
	topePropio: boolean;
	soloModelo: boolean;
	sinFila?: string;
};
export type NivelVista = { id: IdNivel; titulo: string; hace: string; ocupa?: string; nombre?: string; esfuerzo?: string; varia: boolean; usando?: string; enPausa?: boolean };
export type VistaReparto = { nombre?: string; usa: string; fijadoAqui?: string; sensible: boolean; avisos: string[]; fichas: { ficha: Ficha; markdown: string }[]; filas: FilaVista[]; postulantes?: Postulante[]; niveles?: NivelVista[] };

export type Lecturas = {
	pausa: (modelo: string) => number | undefined;
	cupo: (modelo: string) => "libre" | "aviso" | "tope" | undefined;
	esLocal: (modelo: string) => boolean;
	sensible: boolean;
	conectados: string[];
	autores?: Set<string>;
	escribieron?: Set<string>;
};

const SOLO_MODELO = new Set(["redactor"]);
export const SIN_FILA: Readonly<Record<string, string>> = { redactor: "Sonnet de Claude si está conectado; si no, el de la conversación" };

export function vistaDelReparto(a: ArchivoReparto | undefined, cwd: string, locales: PuestoDeArchivo[], l: Lecturas): VistaReparto {
	const vigente = repartoVigente(a, cwd);
	const r = vigente?.reparto ?? {};
	const lista = fichas(locales);
	const filas = lista.map((f): FilaVista => {
		const base = { id: f.id, nombre: f.nombre, nivel: f.nivel, pasos: [] as PasoVista[], tope: TOPE_POR_NIVEL[f.nivel], topePropio: false, soloModelo: SOLO_MODELO.has(f.id), sinFila: SIN_FILA[f.id] };
		if (f.estado === "por medir" || f.estado === "metodologia") return { ...base, modo: "apagado" };
		if (f.id === "principal") return { ...base, modo: "barra" };
		const propia = r[f.id];
		const hereda = f.estado === "local" ? BASE_DEL_NIVEL[f.nivel] : undefined;
		if (!propia && hereda === "principal") return { ...base, modo: "barra", hereda: nombreDe(hereda) };
		const fila = propia ?? (hereda ? r[hereda] : undefined);
		const modo: ModoFila = propia ? "propia" : hereda ? "hereda" : "conversacion";
		if (!fila) return { ...base, modo, hereda: hereda ? nombreDe(hereda) : undefined };
		const pasos = cadena(fila);
		const control = f.nivel === "control";
		const enCadena = candidatos(pasos, { nivel: f.nivel, pausa: l.pausa, cupo: l.cupo, sensible: l.sensible, esLocal: l.esLocal, autores: control ? l.autores : undefined, escribieron: control ? l.escribieron : undefined, familias: a?.familias });
		const usado = enCadena.find((c) => !c.salto)?.ocupa;
		const salta = (m: string) => enCadena.some((c) => c.ocupa === m && !!c.salto);
		return {
			...base,
			modo,
			hereda: hereda && !propia ? nombreDe(hereda) : undefined,
			pasos: pasos.map((p) => ({ ...p, salto: salta(p.ocupa) ? saltoDe(p.ocupa, f.nivel, l) : undefined, usado: p.ocupa === usado })),
			tope: fila.tope ?? base.tope,
			topePropio: fila.tope !== undefined,
		};
	});
	const fijado = fijadoDe(a, cwd);
	return {
		nombre: vigente?.nombre,
		usa: queUsa(vigente?.reparto, a?.familias),
		fijadoAqui: fijado?.carpeta,
		sensible: l.sensible,
		avisos: a ? revisarReparto(a, l.conectados.map((modelo) => ({ modelo })), vigente?.nombre) : [],
		fichas: lista.map((ficha) => ({ ficha, markdown: fichaEnMarkdown(ficha, locales.find((p) => p.id === ficha.id)) })),
		filas,
	};
}

function saltoDe(modelo: string, nivel: Nivel, l: Lecturas): Salto | undefined {
	const hasta = l.pausa(modelo);
	if (hasta) return { motivo: "pausa", hasta };
	if (l.sensible && !l.esLocal(modelo)) return { motivo: "sensible" };
	const cupo = l.cupo(modelo);
	if (dejaLaCuenta(nivel, cupo)) return { motivo: cupo === "tope" ? "tope" : "aviso" };
	return undefined;
}

export function modeloCorto(modelo: string): string {
	const id = modelo.includes("/") ? modelo.slice(modelo.indexOf("/") + 1) : modelo;
	return id.replace(/^claude-/, "").replace(/-(\d+)-(\d+)$/, " $1.$2");
}

export function saltoCorto(s: Salto): string {
	if (s.motivo === "pausa") return `pausa ${s.hasta ? new Date(s.hasta).toTimeString().slice(0, 5) : ""}`.trim();
	return s.motivo === "sensible" ? "no local" : s.motivo;
}

export const topeCorto = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)} M` : `${Math.round(n / 1000)} k`);
export const TOPES = [200_000, 500_000, 1_000_000, 2_000_000, 4_000_000];
