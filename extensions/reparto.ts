import { modelosRecientes, textoDePostulantesNuevos } from "../lib/modelos-recientes.ts";
import { type ExtensionAPI, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { acciones } from "../lib/acciones.ts";
import { conSesionDeClaude, hayCuentaDeClaude } from "../lib/cuentas/claude.ts";
import { consumoDe } from "../lib/cuentas/consumo.ts";
import { esSuscripcion } from "../lib/cuentas/lectores.ts";
import { PRECIO_DE_LISTA } from "../lib/costo.ts";
import { preciosAlDia } from "../lib/modelos-adelantados.ts";
import { estadoDelCupo, leerCupo } from "../lib/cupo.ts";
import { activar, cambiarArchivoReparto, corregirFamilia, NOMBRE_INICIAL, ponerPaso, ponerTope, quitarFila, quitarPaso, subirPaso } from "../lib/editar-reparto.ts";
import { type Lecturas, modeloCorto, topeCorto, TOPES, vistaDelReparto, type VistaReparto } from "../lib/orquestacion.ts";
import { CORRIDAS_MEDIDO, estimacion, segundosEnTexto } from "../lib/medicion.ts";
import { anotarVistos, fichaDePostulante, leerDatosDeProveedores, leerObservado, type ModeloDelCatalogo, type Postulante, postulantes, ultimaMedicion } from "../lib/postulantes.ts";
import { altoDe, conAlto, conNombreDeFabrica, ESFUERZO_SIMPLE, etiquetaDe, type IdNivel, NIVELES_SIMPLES, ponerNivel, respaldosPara, vistaDeNiveles } from "../lib/niveles.ts";
import { leerPuestos } from "../lib/puestos.ts";
import { ESFUERZO_EN_PALABRAS } from "../lib/configuracion.ts";
import { esfuerzoCercano, vigentes } from "../lib/sugerencia.ts";
import { anotarAutor, autoresDeLaConversacion, candidatos, enPausa, esfuerzosAdmitidos, modelosQueEscribieron, olvidarAutores } from "../lib/reglas-reparto.ts";
import { type ArchivoReparto, archivoReparto, cadena, escribirArchivoReparto, esLocal, esSensible, familiaDe, fijadoDe, filaDelPuesto, leerArchivoReparto, PUESTOS_BASE, repartoInicialClaude, repartoVigente, TOPE_POR_NIVEL } from "../lib/reparto.ts";
import { confirmar, elegir, pedirTexto } from "../lib/selector.ts";
import { unaVez } from "../lib/una-vez.ts";

const SENAL = Symbol.for("organizacion-agentica.reparto");
export type SenalReparto = { modeloDe: (puesto: string, cwd: string) => string | null | undefined; respaldosDe: (puesto: string, cwd: string) => string[] };

const proveedor = (m: string) => m.slice(0, m.indexOf("/"));
const idModelo = (m: string) => m.slice(m.indexOf("/") + 1);
const CONVERSACION = "El de la conversación";
const VALE_DESDE = "Vale desde el siguiente encargo.";
const ESPERA_TRAS_RECARGAR = 2000;

export default function reparto(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	let ctxActual: ExtensionContext | undefined;
	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});
	const carpetaPi = () => getAgentDir();

	const buscar = (m: string) => ctxActual?.modelRegistry?.find(proveedor(m), idModelo(m));
	const cupoDe = (m: string) => {
		const c = consumoDe(proveedor(m));
		return c ? estadoDelCupo(c, leerCupo()).nivel : undefined;
	};
	const lecturas = (cwd: string): Lecturas => ({
		pausa: (m) => enPausa(carpetaPi(), m),
		cupo: cupoDe,
		esLocal: (m) => esLocal(buscar(m)),
		sensible: esSensible(cwd),
		conectados: (ctxActual?.modelRegistry?.getAvailable?.() ?? []).map((m) => `${m.provider}/${m.id}`),
		autores: autoresDeLaConversacion(),
		escribieron: new Set([...modelosQueEscribieron(), ...(ctxActual?.model ? [`${ctxActual.model.provider}/${ctxActual.model.id}`] : [])]),
	});

	const libresDe = (puesto: string, cwd: string): string[] | undefined => {
		const nivel = PUESTOS_BASE[puesto.toLowerCase()];
		const fila = filaDelPuesto(repartoVigente(leerArchivoReparto(carpetaPi()), cwd)?.reparto, puesto, nivel);
		if (!fila) return undefined;
		const l = lecturas(cwd);
		return candidatos(cadena(fila), { nivel, pausa: l.pausa, cupo: l.cupo, sensible: l.sensible, esLocal: l.esLocal }).filter((c) => !c.salto).map((c) => c.ocupa);
	};
	(globalThis as { [SENAL]?: SenalReparto })[SENAL] = {
		modeloDe: (puesto, cwd) => {
			const libres = libresDe(puesto, cwd);
			return libres ? (libres[0] ?? null) : undefined;
		},
		respaldosDe: (puesto, cwd) => (libresDe(puesto, cwd) ?? []).slice(1),
	};

	let guardada: { hora: number; cwd: string; vista: VistaReparto } | undefined;
	const vista = (cwd: string): VistaReparto => {
		const ahora = Date.now();
		if (guardada && guardada.cwd === cwd && ahora - guardada.hora < 1000) return guardada.vista;
		const archivo = leerArchivoReparto(carpetaPi());
		const base = vistaDelReparto(archivo, cwd, leerPuestos(), lecturas(cwd));
		const enLaBarra = ctxActual?.model ? { ocupa: `${ctxActual.model.provider}/${ctxActual.model.id}`, esfuerzo: pi.getThinkingLevel() } : undefined;
		const niveles = vistaDeNiveles(repartoVigente(archivo, cwd)?.reparto ?? {}, enLaBarra, base.filas, (m) => buscar(m)?.name ?? modeloCorto(m));
		const v: VistaReparto = { ...base, postulantes: listaDePostulantes(archivo?.familias), niveles };
		guardada = { hora: ahora, cwd, vista: v };
		return v;
	};
	const nuevos = new Set<string>();
	const listaDePostulantes = (familias: Record<string, string> | undefined) => {
		const registro = ctxActual?.modelRegistry;
		if (!registro?.getAvailable) return [];
		const conectados = conSesionDeClaude(registro.getAvailable() as ModeloDelCatalogo[]);
		const porCuenta = new Map<string, ModeloDelCatalogo[]>();
		for (const m of conectados) porCuenta.set(m.provider, [...(porCuenta.get(m.provider) ?? []), m]);
		const enUso = ctxActual?.model;
		const cortos = [...porCuenta.values()].flatMap((lista) => modelosRecientes(lista, lista[0]?.provider === enUso?.provider ? enUso?.id : undefined).visibles);
		const precio = preciosAlDia((proveedor, modelo) => registro.find(proveedor, modelo)?.cost, carpetaPi());
		return postulantes(cortos, {
			esSuscripcion: (m) => esSuscripcion(m, (x) => registro.isUsingOAuth(x)),
			esLocal: (m) => esLocal(m),
			precioDeLista: (m) => (PRECIO_DE_LISTA[m.provider] ? precio(PRECIO_DE_LISTA[m.provider]!, m.id) : undefined),
			consumo: consumoDe,
			pausa: (m) => enPausa(carpetaPi(), m),
			familias,
			datos: leerDatosDeProveedores(),
			observado: leerObservado(carpetaPi()),
			nuevos,
		});
	};
	const menuPostulante = async (ctx: ExtensionContext, modelo: string) => {
		const p = vista(ctx.cwd).postulantes?.find((x) => x.modelo === modelo);
		if (!p) return;
		const VER = "Ver la ficha";
		const UNA = "▶ Medir: indicativo (1 corrida)";
		const TRES = `▶ Medir: medido (${CORRIDAS_MEDIDO} corridas)`;
		const CANCELAR = "■ Cancelar la medición en curso";
		const CORREGIR = `Corregir la familia (hoy: ${p.familia})`;
		const DEDUCIDA = "Volver a la familia deducida del nombre";
		const medir = midiendo.has(modelo) ? [CANCELAR] : [UNA, TRES];
		const elegido = await elegir(ctx, `${p.nombre} · ${p.tuberia}`, [VER, ...medir, CORREGIR, ...(p.familiaCorregida ? [DEDUCIDA] : [])]);
		if (elegido === UNA || elegido === TRES) await empezarMedicion(ctx, p, elegido === UNA ? 1 : CORRIDAS_MEDIDO);
		else if (elegido === CANCELAR) {
			midiendo.get(modelo)?.abort();
			ctx.ui.notify(`Medición de ${p.nombre} cancelada: se guarda lo que alcanzó a correr.`, "info");
		} else if (elegido === VER) {
			if (!acciones().abrirTexto?.({ id: `postulante:${modelo}`, titulo: `POSTULANTE · ${p.nombre.toUpperCase()}`, subtitulo: `${p.tuberia} · catálogo, estado y medición base`, markdown: fichaDePostulante(p) })) ctx.ui.notify("La ficha se ve en el visor del medio: agranda la ventana.", "warning");
		} else if (elegido === CORREGIR) {
			const OTRA = "Otra (escribirla)";
			const conocidas = [...new Set((vista(ctx.cwd).postulantes ?? []).map((x) => x.familia))].filter((f) => f !== p.familia);
			let familia = await elegir(ctx, `Familia de ${p.nombre}
Quien revisa usa otra familia que quien hizo el trabajo: dos modelos de la misma familia piensan parecido.`, [...conocidas, OTRA]);
			if (familia === OTRA) familia = (await pedirTexto(ctx, "Nombre de la familia", "Por ejemplo: qwen"))?.trim();
			if (familia) cambiar(ctx, (a) => corregirFamilia(a, modelo, familia), `Familia de ${p.nombre}: ${familia.toLowerCase()}.`);
		} else if (elegido === DEDUCIDA) cambiar(ctx, (a) => corregirFamilia(a, modelo, undefined), "");
	};

	const midiendo = new Map<string, AbortController>();
	const usoDeCincoHoras = (p: Postulante) => (p.via === "suscripcion" ? consumoDe(p.tuberia)?.ventanas?.find((v) => v.minutos === 300)?.uso : undefined);
	const empezarMedicion = async (ctx: ExtensionContext, p: Postulante, veces: number) => {
		const correrMedicion = acciones().medir;
		if (!correrMedicion) return ctx.ui.notify("La medición no está disponible: falta la extensión delegar.", "warning");
		if (p.pausa) return ctx.ui.notify(`${p.nombre} está en pausa hasta las ${new Date(p.pausa).toTimeString().slice(0, 5)}: mídelo después.`, "warning");
		let esfuerzo: string | undefined;
		if (p.razonamiento) {
			const e = await elegirEsfuerzo(ctx, p.modelo);
			if (e === undefined) return;
			esfuerzo = e ?? pi.getThinkingLevel();
		}
		const opciones = { precio: p.precio, local: p.via === "local", suscripcion: p.via === "suscripcion", usoAhora: usoDeCincoHoras(p) };
		const costo = estimacion(ultimaMedicion(leerObservado(carpetaPi()), p.modelo), veces, opciones);
		const que = veces === 1 ? "una corrida (indicativo)" : `${veces} corridas (medido)`;
		if (!(await confirmar(ctx, `¿Medir ${p.nombre}?`, `La tarea fija: corregir un informe contra sus datos en una carpeta de práctica, ${que}, ${esfuerzo ? `con esfuerzo ${esfuerzo}` : "sin razonamiento"}. Califica el código, sin otro modelo. ${costo}`, { si: "Medir", no: "Cancelar" }))) return;
		const control = new AbortController();
		midiendo.set(p.modelo, control);
		ctx.ui.notify(`Midiendo ${p.nombre} en segundo plano. Se ve en AGENTES AHORA; para cancelarla, su menú en POSTULANTES.`, "info");
		void correrMedicion(p.modelo, { esfuerzo, veces, catalogo: buscar(p.modelo), senal: control.signal, usoDeLaCuenta: () => usoDeCincoHoras(p) })
			.then((m) => {
				if (!m.corridas.length) return;
				const bien = m.corridas.reduce((a, c) => a + c.criterio.bien, 0) / m.corridas.length;
				const segundos = m.corridas.reduce((a, c) => a + c.segundos, 0) / m.corridas.length;
				const falladas = m.corridas.filter((c) => !c.ok).length;
				ctx.ui.notify(`Medición de ${p.nombre}${m.cancelada ? " (cancelada)" : ""}: ${+bien.toFixed(1)} de ${m.corridas[0]!.criterio.de} errores corregidos, ${segundosEnTexto(segundos)} por corrida${falladas ? `, ${falladas} sin terminar` : ""}. El detalle está en su ficha.`, falladas ? "warning" : "info");
			})
			.catch((e: unknown) => ctx.ui.notify(`No se pudo medir ${p.nombre}: ${e instanceof Error ? e.message : String(e)}`, "error"))
			.finally(() => {
				midiendo.delete(p.modelo);
				redibujar();
			});
	};

	const redibujar = () => {
		guardada = undefined;
		acciones().redibujarPanel?.();
	};
	const firma = () => {
		const hora = (n: string) => {
			try {
				return statSync(join(carpetaPi(), n)).mtimeMs;
			} catch {
				return 0;
			}
		};
		return `${hora("reparto.json")}|${hora("pausas.json")}|${Math.floor(Date.now() / 30_000)}`;
	};
	let ultimaFirma = "";
	const reloj = setInterval(() => {
		const f = firma();
		if (f !== ultimaFirma) {
			ultimaFirma = f;
			redibujar();
		}
	}, 2000);
	reloj.unref();
	pi.on("session_shutdown", () => clearInterval(reloj));

	const cambiar = (ctx: ExtensionContext, cambio: (a: ArchivoReparto | undefined, nombre: string) => ArchivoReparto, aviso = VALE_DESDE) => {
		try {
			cambiarArchivoReparto(carpetaPi(), (a) => cambio(a, repartoVigente(a, ctx.cwd)?.nombre ?? NOMBRE_INICIAL));
			if (aviso) ctx.ui.notify(aviso, "info");
		} catch (e) {
			ctx.ui.notify(`No se pudo guardar la asignación: ${(e as Error).message}`, "error");
		}
		redibujar();
	};

	const elegirModelo = async (ctx: ExtensionContext, titulo: string, excluir: string[], actual?: string): Promise<string | undefined> => {
		const opciones = (ctx.modelRegistry.getAvailable() ?? []).map((m) => `${m.provider}/${m.id}`).filter((m) => m === actual || !excluir.includes(m));
		if (!opciones.length) {
			ctx.ui.notify("No hay otro modelo conectado para elegir.", "warning");
			return undefined;
		}
		return elegir(ctx, titulo, opciones, actual);
	};
	const elegirEsfuerzo = async (ctx: ExtensionContext, modelo: string, actual?: string): Promise<string | null | undefined> => {
		const opciones = [CONVERSACION, ...esfuerzosAdmitidos(buscar(modelo))];
		const e = await elegir(ctx, `Esfuerzo de ${modeloCorto(modelo)}\nSolo los que este modelo admite.`, opciones, actual ?? CONVERSACION);
		return e === undefined ? undefined : e === CONVERSACION ? null : e;
	};

	const filaVista = (ctx: ExtensionContext, puesto: string) => vista(ctx.cwd).filas.find((f) => f.id === puesto);

	const asignar = async (ctx: ExtensionContext, puesto: string, i: number) => {
		const f = filaVista(ctx, puesto);
		if (!f) return;
		const propios = f.modo === "propia" ? f.pasos.map((p) => p.ocupa) : [];
		const actual = f.modo === "propia" ? f.pasos[i]?.ocupa : undefined;
		const que = i === 0 ? "quién ocupa el puesto" : `respaldo ${i}`;
		const modelo = await elegirModelo(ctx, `${f.nombre}: ${que}`, propios, actual);
		if (!modelo) return;
		let esfuerzo: string | undefined;
		if (!f.soloModelo) {
			const e = await elegirEsfuerzo(ctx, modelo, f.modo === "propia" ? f.pasos[i]?.esfuerzo : undefined);
			if (e === undefined) return;
			esfuerzo = e ?? undefined;
		}
		cambiar(ctx, (a, nombre) => ponerPaso(a, nombre, puesto, f.modo === "propia" ? i : 0, { ocupa: modelo, esfuerzo }));
	};

	const menuPaso = async (ctx: ExtensionContext, puesto: string, i: number) => {
		const f = filaVista(ctx, puesto);
		if (!f) return;
		if (f.modo !== "propia" || !f.pasos[i]) return asignar(ctx, puesto, 0);
		const p = f.pasos[i]!;
		const CAMBIAR = "Cambiar el modelo";
		const ESFUERZO = "Cambiar el esfuerzo";
		const SUBIR = i === 1 ? "Subirlo a ocupar el puesto" : "Subirlo un lugar";
		const QUITAR = i === 0 && f.pasos.length > 1 ? "Quitarlo (sube el primero del respaldo)" : "Quitarlo";
		const opciones = [CAMBIAR, ...(f.soloModelo ? [] : [ESFUERZO]), ...(i > 0 ? [SUBIR] : []), QUITAR];
		const que = i === 0 ? "ocupa el puesto" : `respaldo ${i}`;
		const elegido = await elegir(ctx, `${f.nombre} · ${que}: ${modeloCorto(p.ocupa)}${p.esfuerzo ? ` · ${p.esfuerzo}` : ""}`, opciones);
		if (elegido === CAMBIAR) return asignar(ctx, puesto, i);
		if (elegido === ESFUERZO) {
			const e = await elegirEsfuerzo(ctx, p.ocupa, p.esfuerzo);
			if (e !== undefined) cambiar(ctx, (a, nombre) => ponerPaso(a, nombre, puesto, i, { ocupa: p.ocupa, esfuerzo: e ?? undefined }));
		} else if (elegido === SUBIR) cambiar(ctx, (a, nombre) => subirPaso(a!, nombre, puesto, i));
		else if (elegido === QUITAR) cambiar(ctx, (a, nombre) => quitarPaso(a!, nombre, puesto, i));
	};

	const menuTope = async (ctx: ExtensionContext, puesto: string) => {
		const f = filaVista(ctx, puesto);
		if (f?.modo !== "propia") return;
		const delNivel = `El de su nivel (${topeCorto(TOPE_POR_NIVEL[f.nivel])})`;
		const opciones = [...TOPES.map(topeCorto), delNivel];
		const elegido = await elegir(ctx, `${f.nombre}: tope de tokens por encargo\nAl pasarlo, el puesto se detiene y avisa.`, opciones, f.topePropio ? topeCorto(f.tope) : delNivel);
		if (!elegido) return;
		const tope = elegido === delNivel ? undefined : TOPES[opciones.indexOf(elegido)];
		cambiar(ctx, (a, nombre) => ponerTope(a!, nombre, puesto, tope));
	};

	const sinFila = async (ctx: ExtensionContext, puesto: string) => {
		const f = filaVista(ctx, puesto);
		if (f?.modo !== "propia") return;
		const local = !PUESTOS_BASE[puesto];
		const queda = local ? "Hereda lo del puesto base de su nivel." : f.sinFila ? `Usa ${f.sinFila}.` : "Lo ocupa el modelo de la conversación.";
		if (!(await confirmar(ctx, `¿Dejar ${f.nombre} sin fila?`, `${queda} Cambia quién hace este trabajo desde el siguiente encargo.`, { si: "Dejarlo sin fila", no: "Cancelar", marcarNo: true }))) return;
		cambiar(ctx, (a, nombre) => quitarFila(a!, nombre, puesto));
	};

	const ponerEnLaBarra = async (ctx: ExtensionContext, modelo: string, esfuerzo: string | undefined): Promise<boolean> => {
		const m = buscar(modelo);
		if (!m || !(await pi.setModel(m))) {
			ctx.ui.notify(`No pude poner ${modelo} en la barra: elígelo con clic en el modelo de la barra.`, "warning");
			return false;
		}
		if (esfuerzo) pi.setThinkingLevel(esfuerzo as Parameters<typeof pi.setThinkingLevel>[0]);
		return true;
	};

	const elegirNivel = async (ctx: ExtensionContext, id: IdNivel) => {
		const n = NIVELES_SIMPLES.find((x) => x.id === id)!;
		const v = vista(ctx.cwd);
		const conectados = v.postulantes ?? [];
		const lista = vigentes(conectados.filter((p) => !p.pausa));
		if (!lista.length) return ctx.ui.notify("Ningún modelo disponible: /ayuda → Modelos → Conectar una cuenta.", "warning");
		const etiquetas = lista.map((p) => etiquetaDe(p, lista));
		const actual = v.niveles?.find((x) => x.id === id);
		const i = lista.findIndex((p) => p.modelo === actual?.ocupa);
		const elegido = await elegir(ctx, `Nivel ${n.titulo.toLowerCase()}: ${n.hace}\n¿Qué modelo?`, etiquetas, i >= 0 ? etiquetas[i] : undefined);
		const p = elegido ? lista[etiquetas.indexOf(elegido)] : undefined;
		if (!p) return;
		let esfuerzo: string | undefined;
		if (p.razonamiento) {
			const palabras = Object.keys(ESFUERZO_SIMPLE);
			const antes = p.modelo === actual?.ocupa && actual?.esfuerzo ? ESFUERZO_EN_PALABRAS[actual.esfuerzo] : undefined;
			const consejo = id === "bajo" ? "\nEn este nivel conviene alto: un modelo barato que piensa más se equivoca menos y ahorra correcciones." : "";
			const e = await elegir(ctx, `Esfuerzo de ${p.nombre}\nBajo es rápido y barato; alto piensa más y gasta más.${consejo}`, palabras, palabras.includes(antes ?? "") ? antes : id === "bajo" ? "alto" : "medio");
			if (!e) return;
			esfuerzo = esfuerzoCercano(ESFUERZO_SIMPLE[e]!, p.esfuerzos);
		}
		const alto = id === "alto" ? p.modelo : v.niveles?.find((x) => x.id === "alto")?.ocupa;
		const respaldos = respaldosPara(id, p.modelo, conectados, alto);
		const nombreDe = (m: string) => conectados.find((x) => x.modelo === m)?.nombre ?? modeloCorto(m);
		const conEsfuerzo = esfuerzo ? ` con esfuerzo ${ESFUERZO_EN_PALABRAS[esfuerzo] ?? esfuerzo}` : "";
		const siFalta = respaldos.length ? ` Si se queda sin cupo, pasa solo a ${respaldos.map((x) => nombreDe(x.ocupa)).join(" y después a ")}.` : "";
		cambiar(ctx, (a, nombre) => conNombreDeFabrica(ponerNivel(a, nombre, id, { ocupa: p.modelo, esfuerzo }, respaldos), nombre), `Nivel ${n.titulo.toLowerCase()}: ${p.nombre}${conEsfuerzo}.${siFalta} ${id === "alto" ? "Ya está en la barra." : VALE_DESDE}`);
		if (id === "alto") await ponerEnLaBarra(ctx, p.modelo, esfuerzo);
		redibujar();
	};

	const menuRepartos = async (ctx: ExtensionContext) => {
		const a = leerArchivoReparto(carpetaPi());
		const vigente = repartoVigente(a, ctx.cwd)?.nombre;
		const fijado = fijadoDe(a, ctx.cwd);
		const otros = Object.keys(a?.repartos ?? {}).filter((n) => n !== vigente);
		const queEs = "Una asignación dice qué modelo ocupa cada nivel; cada nivel se cambia con un clic en PUESTOS.";
		const ahora = !vigente ? " Todavía no hay ninguna: los puestos usan el modelo de la conversación." : fijado ? ` En esta carpeta manda "${fijado.nombre}"; en las demás, "${a?.activo ?? vigente}".` : ` Ahora usas "${vigente}".`;
		if (!otros.length) return ctx.ui.notify(`${queEs}${ahora}`, "info");
		const usar = (n: string) => `Usar "${n}"`;
		const elegido = await elegir(ctx, `Asignaciones\n${queEs}${ahora}`, otros.map(usar));
		const cual = otros.find((n) => usar(n) === elegido);
		if (!cual) return;
		cambiar(ctx, (x) => activar(x!, cual), fijado && fijado.nombre !== cual ? `"${cual}" queda activa, pero en esta carpeta sigue mandando "${fijado.nombre}", que está fijada a ella.` : VALE_DESDE);
		const alto = a?.repartos[cual]?.principal;
		if (alto && !(fijado && fijado.nombre !== cual)) await ponerEnLaBarra(ctx, alto.ocupa, alto.esfuerzo);
	};

	let nombreGuardado: { cwd: string; hora: number; nombre: string | undefined } | undefined;
	const conCtx = (fn: (ctx: ExtensionContext) => Promise<unknown>) => async () => {
		if (ctxActual) await fn(ctxActual);
	};
	acciones().reparto = {
		vista: (cwd) => (ctxActual ? vista(cwd) : undefined),
		paso: (puesto, i) => conCtx((ctx) => menuPaso(ctx, puesto, i))(),
		agregar: (puesto) => conCtx((ctx) => asignar(ctx, puesto, (filaVista(ctx, puesto)?.pasos.length ?? 0)))(),
		tope: (puesto) => conCtx((ctx) => menuTope(ctx, puesto))(),
		sinFila: (puesto) => conCtx((ctx) => sinFila(ctx, puesto))(),
		menu: conCtx(menuRepartos),
		postulante: (modelo) => conCtx((ctx) => menuPostulante(ctx, modelo))(),
		nombre: (cwd) => {
			let hora = 0;
			try {
				hora = statSync(archivoReparto(carpetaPi())).mtimeMs;
			} catch {
				return undefined;
			}
			if (!nombreGuardado || nombreGuardado.cwd !== cwd || nombreGuardado.hora !== hora) nombreGuardado = { cwd, hora, nombre: repartoVigente(leerArchivoReparto(carpetaPi()), cwd)?.nombre };
			return nombreGuardado.nombre;
		},
		nivel: (id) => conCtx((ctx) => elegirNivel(ctx, id))(),
		principal: async () => {
			if (ctxActual) await acciones().modelo?.(ctxActual as never);
		},
	};
	pi.registerCommand("asignar", {
		description: "Ver qué asignación usas y elegir otra",
		handler: unaVez(async (_a, ctx) => {
			ctxActual = ctx;
			await menuRepartos(ctx);
		}),
	});

	pi.on("tool_call", (evento, ctx) => {
		if ((evento.toolName === "edit" || evento.toolName === "write") && ctx.model) anotarAutor(familiaDe(`${ctx.model.provider}/${ctx.model.id}`, leerArchivoReparto(carpetaPi())?.familias), `${ctx.model.provider}/${ctx.model.id}`);
		return undefined;
	});

	pi.on("input", (_evento, ctx) => {
		if (!esSensible(ctx.cwd) || esLocal(ctx.model)) return { action: "continue" as const };
		if (ctx.hasUI) ctx.ui.notify(`Esta carpeta está marcada como trabajo sensible: sus datos no salen del equipo, y ${ctx.model ? ctx.model.id : "el modelo de la barra"} no es local. Elige un modelo local en la barra para enviar el pedido.`, "warning");
		return { action: "handled" as const };
	});

	const deLaPersona = (ctx: ExtensionContext) => ctx.hasUI && process.env.GENTLE_PI_AGENTS_CHILD !== "1";

	const ponerElAlto = async (ctx: ExtensionContext) => {
		const alto = altoDe(leerArchivoReparto(carpetaPi()), ctx.cwd);
		if (!alto) return;
		if (ctx.model ? `${ctx.model.provider}/${ctx.model.id}` !== alto.ocupa : true) {
			const m = buscar(alto.ocupa);
			if (!m || !(await pi.setModel(m))) return;
		}
		if (alto.esfuerzo && pi.getThinkingLevel() !== alto.esfuerzo) pi.setThinkingLevel(alto.esfuerzo as Parameters<typeof pi.setThinkingLevel>[0]);
	};

	const guardarAlto = (ctx: ExtensionContext, paso: { ocupa: string; esfuerzo?: string }) => {
		try {
			const nuevo = conAlto(leerArchivoReparto(carpetaPi()), ctx.cwd, paso);
			if (!nuevo) return;
			escribirArchivoReparto(carpetaPi(), nuevo);
			redibujar();
		} catch {
		}
	};

	pi.on("model_select", (evento, ctx) => {
		if (deLaPersona(ctx)) guardarAlto(ctx, { ocupa: `${evento.model.provider}/${evento.model.id}` });
	});

	pi.on("thinking_level_select", (evento, ctx) => {
		if (deLaPersona(ctx) && ctx.model) guardarAlto(ctx, { ocupa: `${ctx.model.provider}/${ctx.model.id}`, esfuerzo: evento.level });
	});

	pi.on("session_start", (evento, ctx) => {
		ctxActual = ctx;
		if ((evento as { reason?: string }).reason !== "reload" && deLaPersona(ctx)) void ponerElAlto(ctx);
		guardada = undefined;
		if ((evento as { reason?: string }).reason !== "reload") olvidarAutores();
		const vistosAhora = anotarVistos(carpetaPi(), (ctx.modelRegistry.getAvailable?.() ?? []).map((m) => `${m.provider}/${m.id}`));
		for (const m of vistosAhora) nuevos.add(m);
		if (vistosAhora.length && ctx.hasUI) {
			const avisar = () => {
				try {
					ctx.ui.notify(textoDePostulantesNuevos(vistosAhora), "info");
				} catch {
				}
			};
			if ((evento as { reason?: string }).reason === "reload") setTimeout(avisar, ESPERA_TRAS_RECARGAR).unref?.();
			else avisar();
		}
		if (existsSync(archivoReparto(carpetaPi()))) return;
		const modelos = ctx.modelRegistry.getAll();
		if (!hayCuentaDeClaude(modelos)) return;
		const hay = (id: string) => modelos.some((m) => m.provider === "claude-bridge" && m.id === id);
		if (!hay("claude-opus-5-6") || !hay("claude-sonnet-5-6")) return;
		try {
			escribirArchivoReparto(carpetaPi(), repartoInicialClaude());
		} catch {
		}
	});
}
