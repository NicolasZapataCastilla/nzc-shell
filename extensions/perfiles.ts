import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { type ExtensionAPI, type ExtensionCommandContext, type ExtensionContext, getAgentDir, hasTrustRequiringProjectResources, ProjectTrustStore } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { type Conexion, idDeConexion, listarConexiones, lugarDe } from "../lib/conexiones.ts";
import { aPapelera } from "../lib/papelera.ts";
import { abrirPerfil, carpetaDePerfiles, dejarPerfil, desactualizado, guardarPerfil, hookQueNoCarga, instruccionesEnUso, leerPerfil, listarPerfiles, llevarPerfil, loQueLleva, type Perfil, perfilesEnUso, usarPerfil } from "../lib/perfiles.ts";
import { confirmar, elegirConMouse, pedirTexto } from "../lib/selector.ts";
import { type Pieza, piezas, raizDelProyecto } from "../lib/skills-y-hooks.ts";

const VOLVER = "‹ Volver";
const LISTO = "Listo, crear el perfil";
const GUARDAR = "Listo, guardar los cambios";
const TRAER = "Traer";
const NO = "No traer";
const PUNTOS_A_LA_VISTA = 6;

type Ctx = ExtensionCommandContext;
type Fila = [string, string];
type Opcion = { nombre: string; que: string; pieza?: Pieza; conexion?: Conexion };

const enUnRenglon = (t: string, tope = 104) => {
	const limpio = String(t ?? "").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim();
	return limpio.length > tope ? `${limpio.slice(0, tope - 1)}…` : limpio;
};

async function elegir(ctx: Ctx, titulo: string, filas: Fila[], detalle: string[] = [], actual?: number): Promise<number | undefined> {
	const columna = Math.max(...filas.map(([a]) => a.length));
	const opciones = filas.map(([a, b]) => (b ? `${a.padEnd(columna)}  ${b}` : a));
	const ancho = Math.min(112, Math.max(titulo.length + 6, ...detalle.map((d) => d.length + 6), ...opciones.map((o) => o.length + 8)));
	const elegido = await elegirConMouse(ctx, titulo, opciones, actual === undefined ? undefined : opciones[actual], { ancho, visibles: Math.min(16, opciones.length), detalle });
	return elegido === undefined ? undefined : opciones.indexOf(elegido);
}

export default function perfiles(pi: ExtensionAPI): void {
	let instrucciones = "";
	pi.on("session_start", (_evento, ctx) => {
		instrucciones = "";
		try {
			if (ctx.isProjectTrusted()) instrucciones = instruccionesEnUso(raizDelProyecto(ctx.cwd));
		} catch {
		}
	});
	pi.on("before_agent_start", (evento) => {
		if (!instrucciones) return undefined;
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		if (!(opciones.appendSystemPrompt ?? "").includes(instrucciones)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${instrucciones}` : instrucciones;
		return undefined;
	});
	if (process.env.OA_SUBAGENTE === "1") return;

	const ofrecerRecarga = async (ctx: Ctx, hecho: string, detalle: string[] = []) => {
		const i = await elegir(ctx, hecho, [["Recargar ahora", "la conversación sigue abierta"], ["Después", "vale desde la próxima vez que abras nzc-shell"]], detalle);
		if (i === 0) await acciones().recargar?.(ctx);
	};

	async function marcar(ctx: Ctx, titulo: string, opciones: Opcion[], puestas: Set<Opcion>, listo: string): Promise<boolean> {
		let actual = 1;
		for (;;) {
			const filas: Fila[] = [[VOLVER, ""], ...opciones.map((o): Fila => [`${puestas.has(o) ? "☑" : "☐"} ${o.nombre}`, o.que]), [listo, puestas.size === 1 ? "lleva 1 cosa" : `lleva ${puestas.size} cosas`]];
			const i = await elegir(ctx, titulo, filas, ["Clic en cada una para ponerla o sacarla."], actual);
			if (i === undefined || i === 0) return false;
			if (i === filas.length - 1) return true;
			const o = opciones[i - 1]!;
			if (puestas.has(o)) puestas.delete(o);
			else puestas.add(o);
			actual = i;
		}
	}

	function opcionesDe(ctx: Ctx, perfil?: Perfil): Opcion[] {
		const tuyas = piezas(getAgentDir(), ctx.cwd).filter((p) => !p.apagada);
		const todas: Opcion[] = [
			...tuyas.map((p): Opcion => ({ nombre: p.nombre, que: `${p.clase}${p.origen === "proyecto" ? " · de este proyecto" : ""}`, pieza: p })),
			...[...(perfil?.skills ?? []), ...(perfil?.hooks ?? [])].map((p): Opcion => ({ nombre: p.nombre, que: `${p.clase} · solo en el perfil`, pieza: p })),
			...listarConexiones(lugarDe(ctx.cwd).carpeta).map((c): Opcion => ({ nombre: c.nombre, que: "conexión · sin tus claves", conexion: c })),
			...(perfil?.conexiones ?? []).map((c): Opcion => ({ nombre: c.nombre, que: "conexión · solo en el perfil", conexion: c })),
		];
		const vistas = new Set<string>();
		const claveDe = (o: Opcion) => (o.pieza ? `${o.pieza.clase}:${o.pieza.nombre}` : `conexion:${o.conexion!.id}`);
		return todas.filter((o) => !vistas.has(claveDe(o)) && vistas.add(claveDe(o)));
	}

	const comoTrabaja = (ctx: Ctx, ahora = "") =>
		pedirTexto(ctx, "¿Cómo quieres que trabaje la IA con este perfil?", ahora ? `Vacío: sigue como está. Ahora: ${enUnRenglon(ahora, 90)}` : "Por ejemplo: escribe corto, con ejemplos y sin jerga. Vacío: sin instrucciones");

	async function crear(ctx: Ctx): Promise<"volver" | undefined> {
		const nombre = (await pedirTexto(ctx, "¿Cómo se llama el perfil?", "El oficio: Redacción, Diseño, Análisis de datos"))?.trim();
		if (!nombre) return "volver";
		const id = idDeConexion(nombre);
		if (!id || existsSync(join(carpetaDePerfiles(getAgentDir()), id))) {
			ctx.ui.notify(id ? `Ya tienes un perfil ${nombre}.` : "El nombre necesita letras o números.", "warning");
			return "volver";
		}
		const descripcion = await pedirTexto(ctx, "¿Para qué sirve?", "Una línea, para reconocerlo después");
		if (descripcion === undefined) return "volver";
		const opciones = opcionesDe(ctx);
		const puestas = new Set<Opcion>();
		if (opciones.length && !(await marcar(ctx, `Qué lleva ${nombre}`, opciones, puestas, LISTO))) return "volver";
		const instruye = await comoTrabaja(ctx);
		if (instruye === undefined) return "volver";
		if (!puestas.size && !instruye.trim()) {
			ctx.ui.notify("El perfil quedaría vacío: elige una skill, un hook o una conexión, o escribe cómo debe trabajar la IA.", "warning");
			return "volver";
		}
		const p = guardarPerfil(getAgentDir(), { nombre, descripcion, instrucciones: instruye, piezas: [...puestas].flatMap((o) => o.pieza ?? []), conexiones: [...puestas].flatMap((o) => o.conexion ?? []) });
		ctx.ui.notify(`Perfil ${p.nombre} creado: ${loQueLleva(p)}.`, "info");
		return deUno(ctx, p);
	}

	async function cambiar(ctx: Ctx, p: Perfil): Promise<Perfil> {
		const opciones = opcionesDe(ctx, p);
		const suyas = new Set([...p.skills, ...p.hooks].map((x) => `${x.clase}:${x.nombre}`));
		const conexiones = new Set(p.conexiones.map((c) => c.id));
		const puestas = new Set(opciones.filter((o) => (o.pieza ? suyas.has(`${o.pieza.clase}:${o.pieza.nombre}`) : conexiones.has(o.conexion!.id))));
		if (!(await marcar(ctx, `Qué lleva ${p.nombre}`, opciones, puestas, GUARDAR))) return p;
		const instruye = await comoTrabaja(ctx, p.instrucciones);
		if (instruye === undefined) return p;
		const nuevo = guardarPerfil(getAgentDir(), { nombre: p.nombre, descripcion: p.descripcion, instrucciones: instruye.trim() || p.instrucciones, piezas: [...puestas].flatMap((o) => o.pieza ?? []), conexiones: [...puestas].flatMap((o) => o.conexion ?? []) }, p.id);
		ctx.ui.notify(`${nuevo.nombre} quedó con: ${loQueLleva(nuevo)}.`, "info");
		return nuevo;
	}

	async function prender(ctx: Ctx, p: Perfil): Promise<void> {
		const raiz = raizDelProyecto(ctx.cwd);
		const lugar = lugarDe(ctx.cwd);
		if (lugar.tipo !== "proyecto") {
			ctx.ui.notify("Un perfil se usa en un proyecto. Crea uno, o suma esta carpeta, desde la línea 👤.", "warning");
			return;
		}
		const confianza = new ProjectTrustStore(getAgentDir());
		const negada = confianza.get(raiz) === false;
		if (negada && !(await confirmar(ctx, "Antes dijiste que no confías en esta carpeta", `Un perfil solo funciona si confías en ella. Si dices que sí, también valen las skills, los hooks y los ajustes que la carpeta ya traiga.`, { si: "Confiar y usar el perfil", no: "No, dejarlo", marcarNo: true }))) return;
		const pedia = hasTrustRequiringProjectResources(raiz);
		const { conexiones } = usarPerfil(raiz, p, lugar, !pedia && !negada);
		if (!pedia || negada) confianza.set(raiz, true);
		await ofrecerRecarga(ctx, `${p.nombre} vale en este proyecto.`, ["Los demás proyectos siguen igual.", ...(conexiones.length ? [`Conexiones sumadas, apagadas: ${enUnRenglon(conexiones.join(", "))}.`] : [])]);
	}

	async function apagar(ctx: Ctx, p: Perfil): Promise<boolean> {
		const raiz = raizDelProyecto(ctx.cwd);
		const lugar = lugarDe(ctx.cwd);
		const detalle = p.conexiones.length ? "Se van también las conexiones que trajo, con las claves que les hayas puesto en este proyecto." : "Tu perfil sigue guardado y los otros proyectos no cambian.";
		if (!(await confirmar(ctx, `Dejar de usar ${p.nombre} en este proyecto`, detalle, { si: "Dejar de usarlo", no: "No, seguir", marcarNo: true }))) return false;
		const { confiada } = await dejarPerfil(raiz, p.id, lugar);
		if (confiada && !hasTrustRequiringProjectResources(raiz)) new ProjectTrustStore(getAgentDir()).set(raiz, null);
		await ofrecerRecarga(ctx, `${p.nombre} ya no vale en este proyecto.`);
		return true;
	}

	async function deUno(ctx: Ctx, inicial: Perfil): Promise<"volver" | undefined> {
		let p = inicial;
		for (;;) {
			const raiz = raizDelProyecto(ctx.cwd);
			const enUso = perfilesEnUso(raiz).some((x) => x.id === p.id);
			const guardado = existsSync(join(carpetaDePerfiles(getAgentDir()), p.id));
			const viejo = enUso && guardado && desactualizado(raiz, p);
			const filas: [string, string, () => Promise<"seguir" | "volver" | undefined>][] = [
				[VOLVER, "", async () => "volver"],
				...(viejo ? [["Ponerlo al día aquí", "cambió desde que lo pusiste en este proyecto", async () => void (await prender(ctx, p))] as [string, string, () => Promise<undefined>]] : []),
				enUso ? ["Dejar de usarlo aquí", "tu perfil sigue guardado", async () => ((await apagar(ctx, p)) ? undefined : "seguir")] : ["Usarlo en este proyecto", "los demás siguen igual", async () => void (await prender(ctx, p))],
				...(guardado ? ([
					["Cambiar lo que lleva", "skills, hooks, conexiones e instrucciones", async () => {
						p = await cambiar(ctx, p);
						return "seguir";
					}],
					["Llevarlo a otro equipo", "un .zip en tus Descargas, sin claves", async () => {
						const archivo = await llevarPerfil(p);
						ctx.ui.notify(`Quedó en ${archivo}. En el otro equipo: 🧩 Skills y hooks → ＋ Traer de fuera → Un perfil.`, "info");
						return "seguir";
					}],
					["Abrir su carpeta", "", async () => {
						execFile("explorer.exe", [p.carpeta], () => undefined);
						return undefined;
					}],
					["Quitar", "a la Papelera de Windows", async () => {
						if (!(await confirmar(ctx, `Quitar el perfil ${p.nombre}`, "Va a la Papelera. Los proyectos que ya lo usan conservan su copia.", { si: "Quitar", no: "No, dejarlo", marcarNo: true }))) return "seguir";
						const bien = await aPapelera(p.carpeta);
						ctx.ui.notify(bien ? `${p.nombre} está en la Papelera.` : `No se pudo mover ${p.nombre} a la Papelera: sigue en su lugar.`, bien ? "info" : "error");
						return "volver";
					}],
				] as [string, string, () => Promise<"seguir" | "volver" | undefined>][]) : []),
			];
			const detalle = [...(p.descripcion ? [enUnRenglon(p.descripcion)] : []), ...lineasDe(p)];
			const i = await elegir(ctx, p.nombre, filas.map(([a, b]): Fila => [a, b]), detalle);
			if (i === undefined) return undefined;
			try {
				const sigue = await filas[i]![2]();
				if (sigue !== "seguir") return sigue;
			} catch (e) {
				ctx.ui.notify(`No se pudo: ${(e as Error).message}.`, "error");
			}
		}
	}

	const lineasDe = (p: Perfil): string[] => [
		...(p.skills.length ? [`Skills: ${enUnRenglon(p.skills.map((x) => x.nombre).join(", "))}`] : []),
		...(p.hooks.length ? [`Hooks: ${enUnRenglon(p.hooks.map((x) => x.nombre).join(", "))}`] : []),
		...(p.conexiones.length ? [`Conexiones: ${enUnRenglon(p.conexiones.map((x) => x.nombre).join(", "))}`] : []),
		...(p.instrucciones ? [`Cómo trabaja: ${enUnRenglon(p.instrucciones)}`] : []),
	];

	async function menu(ctx: Ctx): Promise<"volver" | undefined> {
		for (;;) {
			const enUso = perfilesEnUso(raizDelProyecto(ctx.cwd));
			const tuyos = listarPerfiles(getAgentDir());
			const deAqui = enUso.filter((p) => !tuyos.some((t) => t.id === p.id));
			const todos = [...tuyos, ...deAqui];
			const filas: Fila[] = [[VOLVER, ""], ...todos.map((p): Fila => [p.nombre, `${loQueLleva(p)}${enUso.some((x) => x.id === p.id) ? " · en uso aquí" : ""}`]), ["＋ Crear un perfil", "con lo que ya tienes"]];
			const i = await elegir(ctx, "Perfiles", filas, ["Tu propio arnés: skills, hooks, conexiones y forma de trabajar para un oficio.", "Lo prendes solo en los proyectos donde sirve y lo puedes llevar a otro equipo."]);
			if (i === undefined) return undefined;
			if (i === 0) return "volver";
			const p = todos[i - 1];
			if ((await (p ? deUno(ctx, p) : crear(ctx))) !== "volver") return undefined;
		}
	}

	async function traer(ctx: ExtensionContext, ruta: string, origen: string, instalarRevisor: (ctx: ExtensionContext) => Promise<string | undefined>, soloRevisar = false): Promise<{ bien: boolean; motivo: string; perfil?: Perfil }> {
		const mirar = async () => {
			ctx.ui.setStatus("revisor", "🔎 Revisando el perfil, sin ejecutarlo…");
			try {
				return await abrirPerfil(ruta);
			} finally {
				ctx.ui.setStatus("revisor", undefined);
			}
		};
		let r = await mirar();
		if (!("error" in r) && r.faltaRevisor) {
			r.borrar();
			const motivo = await instalarRevisor(ctx);
			if (motivo) return { bien: false, motivo };
			r = await mirar();
		}
		if ("error" in r) return { bien: false, motivo: r.error };
		try {
			const { perfil, veredicto, puntos } = r;
			if (veredicto === "no-entra" || veredicto === "incompleta") return { bien: false, motivo: `${perfil.nombre} no entra: ${enUnRenglon(puntos.join("; ") || "la revisión no se completó", 400)}` };
			if (soloRevisar) return { bien: true, motivo: [`${veredicto}`, ...(perfil.descripcion ? [enUnRenglon(perfil.descripcion)] : []), ...lineasDe(perfil), ...r.corre.map((x) => enUnRenglon(x)), ...puntos.map((x) => enUnRenglon(x, 300))].join("\n- ") };
			if (existsSync(join(carpetaDePerfiles(getAgentDir()), perfil.id))) return { bien: false, motivo: `ya tienes un perfil ${perfil.nombre}: quita el tuyo si quieres este` };
			const detalle = [
				...(perfil.descripcion ? [enUnRenglon(perfil.descripcion)] : []), `Viene de: ${enUnRenglon(origen)}`, ...lineasDe(perfil),
				...(r.corre.length ? ["Sus conexiones correrían, cuando las prendas:", ...r.corre.slice(0, 4).map((x) => `• ${enUnRenglon(x)}`)] : []),
				"", veredicto === "entra" ? "✓ La revisión no encontró nada raro" : "⚠ La revisión pide mirar esto",
				...puntos.slice(0, PUNTOS_A_LA_VISTA).map((x) => `• ${enUnRenglon(x)}`), ...(puntos.length > PUNTOS_A_LA_VISTA ? [`• y ${puntos.length - PUNTOS_A_LA_VISTA} más`] : []),
				...(perfil.hooks.length ? ["", "Un hook corre con todos los permisos: tráelo solo si confías en su autor."] : []),
			];
			const elegido = await elegirConMouse(ctx, `Traer el perfil ${perfil.nombre}`, [TRAER, NO], veredicto === "entra" ? TRAER : NO, { ancho: Math.min(118, Math.max(64, ...detalle.map((d) => d.length + 6))), detalle });
			if (elegido !== TRAER) return { bien: false, motivo: "decidiste no traerlo" };
			const propio = leerPerfil(perfil.carpeta)!;
			const roto = await hookQueNoCarga(propio);
			if (roto) return { bien: false, motivo: `su hook ${enUnRenglon(roto, 60)} no carga, y uno que no carga no deja abrir nzc-shell` };
			return { bien: true, motivo: "", perfil: guardarPerfil(getAgentDir(), { ...propio, piezas: [...propio.skills, ...propio.hooks] }, propio.id) };
		} finally {
			r.borrar();
		}
	}

	acciones().perfiles = {
		menu,
		traer,
		ver: deUno,
	};
}

