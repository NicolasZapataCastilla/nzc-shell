import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type ExtensionAPI, type ExtensionCommandContext, getAgentDir, parseFrontmatter } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { abiertos, paraProponer } from "../lib/aprendido.ts";
import { archivoDeTraidas, traidaDe } from "../lib/de-fuera.ts";
import { aPapelera } from "../lib/papelera.ts";
import { confirmar, elegirConMouse, pedirTexto } from "../lib/selector.ts";
import { archivoDeUsos, carpetaDe, fallaDeCabecera, leerUsos, type Pieza, piezas, porRevisar, prenderPieza, pruebaDe, textoDePieza, tieneVersionAnterior, volverAVersionAnterior } from "../lib/skills-y-hooks.ts";
import { unaVez } from "../lib/una-vez.ts";

const PAQUETE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PROBAR_CARGA = join(PAQUETE, "skills", "crear-hook", "scripts", "probar-carga.mjs");
const VOLVER = "‹ Volver";
const LEER = "Leerla";
const MEJORAR = "Mejorarla";
const PROBAR = "Probarlo";
const APAGAR = "Apagar";
const PRENDER = "Prender";
const ANTERIOR = "Volver a la versión anterior";
const QUITAR = "Quitar";
const TOPE_PRUEBA_MS = 60_000;

type Ctx = ExtensionCommandContext;
type Fila = [string, string];

async function elegir(ctx: Ctx, titulo: string, filas: Fila[], detalle: string[] = []): Promise<number | undefined> {
	const columna = Math.max(...filas.map(([a]) => a.length));
	const opciones = filas.map(([a, b]) => (b ? `${a.padEnd(columna)}  ${b}` : a));
	const ancho = Math.min(100, Math.max(titulo.length + 6, ...detalle.map((d) => d.length + 6), ...opciones.map((o) => o.length + 8)));
	const elegido = await elegirConMouse(ctx, titulo, opciones, undefined, { ancho, visibles: Math.min(16, opciones.length), detalle });
	return elegido === undefined ? undefined : opciones.indexOf(elegido);
}

const corre = (archivo: string, args: string[]) =>
	new Promise<{ bien: boolean; salida: string }>((listo) => {
		execFile(process.execPath, [...args, archivo], { cwd: dirname(archivo), timeout: TOPE_PRUEBA_MS, windowsHide: true }, (error, salida, fallo) => listo({ bien: !error, salida: `${salida}${fallo}`.trim() }));
	});

export default function skillsYHooks(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;

	const lista = (cwd: string) => piezas(getAgentDir(), cwd, PAQUETE);
	const errores = () => acciones().aprendido?.lista() ?? [];
	const pedir = (ctx: Ctx, texto: string) => pi.sendUserMessage(texto, ctx.isIdle() ? undefined : { deliverAs: "followUp" });

	pi.on("tool_result", (evento, ctx) => {
		if (evento.isError || (evento.toolName !== "write" && evento.toolName !== "edit")) return undefined;
		const ruta = (evento.input as { path?: unknown }).path;
		const falla = typeof ruta === "string" ? fallaDeCabecera(resolve(ctx.cwd, ruta.replace(/^@/, "").replace(/^~(?=[\\/])/, () => homedir())), parseFrontmatter) : undefined;
		return falla ? { content: [...evento.content, { type: "text" as const, text: falla }] } : undefined;
	});

	acciones().skillsYHooks = {
		resumen: (cwd) => {
			const propias = lista(cwd).filter((p) => p.origen !== "nzc");
			const usos = leerUsos(archivoDeUsos(getAgentDir()));
			const revisar = propias.filter((p) => porRevisar(p, usos, errores()).length).length + errores().filter((a) => paraProponer(a) && !a.skill).length;
			return { skills: propias.filter((p) => p.clase === "skill").length, hooks: propias.filter((p) => p.clase === "hook").length, revisar };
		},
	};

	const ofrecerRecarga = async (ctx: Ctx, hecho: string) => {
		const i = await elegir(ctx, hecho, [["Recargar ahora", "la conversación sigue abierta"], ["Después", "vale desde la próxima vez que abras nzc-shell"]]);
		if (i === 0) await acciones().recargar?.(ctx);
	};

	const estado = (p: Pieza, usos: ReturnType<typeof leerUsos>): string => {
		const donde = p.origen === "proyecto" ? " · de este proyecto" : "";
		if (p.apagada) return `${p.clase} apagad${p.clase === "skill" ? "a" : "o"}${donde}`;
		if (porRevisar(p, usos, errores()).length) return `${p.clase} · ⚠ conviene revisarl${p.clase === "skill" ? "a" : "o"}${donde}`;
		const veces = usos[p.nombre]?.usos ?? 0;
		return `${p.clase}${p.clase === "skill" ? (veces ? ` · usada ${veces === 1 ? "una vez" : `${veces} veces`}` : " · sin usar todavía") : " · se cumple siempre"}${donde}`;
	};

	const leer = (ctx: Ctx, p: Pieza) => {
		const markdown = p.clase === "hook" ? `\`\`\`ts\n${textoDePieza(p)}\n\`\`\`` : textoDePieza(p);
		if (!acciones().abrirTexto?.({ id: `pieza:${p.ruta}`, titulo: p.clase === "skill" ? "SKILL" : "HOOK", subtitulo: p.nombre, markdown })) ctx.ui.notify("Se lee en el visor del medio: agranda la ventana.", "warning");
	};

	const probar = async (ctx: Ctx, p: Pieza) => {
		ctx.ui.notify(`Probando ${p.nombre}…`, "info");
		const carga = await corre(p.ruta, [PROBAR_CARGA]);
		const prueba = carga.bien ? pruebaDe(p) : undefined;
		const r = prueba ? await corre(prueba, ["--test"]) : undefined;
		if (!carga.bien || (r && !r.bien)) {
			acciones().abrirTexto?.({ id: `prueba:${p.ruta}`, titulo: "PRUEBA DEL HOOK", subtitulo: p.nombre, markdown: `\`\`\`\n${(r ?? carga).salida.slice(0, 6000)}\n\`\`\`` });
			ctx.ui.notify(`${p.nombre} ${carga.bien ? "carga, pero su prueba falla" : "no carga: apágalo antes de reabrir nzc-shell"}. Con «Mejorarlo» la IA lo corrige.`, "error");
		} else ctx.ui.notify(r ? `${p.nombre} funciona: carga y pasa su prueba.` : `${p.nombre} carga bien. No tiene una prueba al lado: pídele a la IA que la escriba.`, "info");
	};

	async function deUna(ctx: Ctx, p: Pieza): Promise<"volver" | undefined> {
		const revisar = porRevisar(p, leerUsos(archivoDeUsos(getAgentDir())), errores());
		const o = p.clase === "skill" ? "a" : "o";
		const nombre = (t: string) => (o === "a" ? t : t.replace(/la$/, "lo"));
		const filas: Fila[] = [
			[VOLVER, ""],
			[nombre(LEER), "en el visor"],
			...(p.origen === "nzc" ? [] : ([
				[nombre(MEJORAR), "la IA propone cada cambio y tú apruebas"],
				...(p.clase === "hook" && !p.apagada && (p.origen !== "proyecto" || ctx.isProjectTrusted()) ? [[PROBAR, "que cargue y que pase su prueba"]] : []),
				p.apagada ? [PRENDER, ""] : [APAGAR, "queda guardad" + o + ", sin usarse"],
				...(tieneVersionAnterior(p) ? [[ANTERIOR, "y puedes regresar a esta"]] : []),
				[QUITAR, "a la Papelera de Windows"],
			] as Fila[])),
		];
		const traida = p.origen === "nzc" ? undefined : traidaDe(archivoDeTraidas(getAgentDir()), p.ruta);
		const detalle = [...(traida ? [`Vino de fuera el ${new Date(traida.fecha).toLocaleDateString("es")}: ${traida.origen.length > 80 ? `${traida.origen.slice(0, 79)}…` : traida.origen}`] : []), ...(p.descripcion ? [p.descripcion.length > 220 ? `${p.descripcion.slice(0, 219)}…` : p.descripcion] : []), ...revisar.map((r) => `⚠ ${r}`)];
		const i = await elegir(ctx, p.nombre, filas, detalle);
		if (i === undefined) return undefined;
		const accion = filas[i]![0];
		if (accion === VOLVER) return "volver";
		if (accion === nombre(LEER)) leer(ctx, p);
		else if (accion === nombre(MEJORAR)) {
			const que = await pedirTexto(ctx, `¿Qué quieres mejorar de ${p.nombre}?`, "Vacío: la IA la revisa entera y te propone los cambios");
			if (que === undefined) return "volver";
			pedir(ctx, `Mejora ${p.clase === "skill" ? "la skill" : "el hook"} «${p.nombre}» con la skill ${p.clase === "skill" ? "crear-skill" : "crear-hook"}. Está en ${p.ruta}.${que.trim() ? `\nLo que quiero: ${que.trim()}` : "\nRevisa si quedó desfasad" + o + " y proponme los cambios antes de hacerlos."}${revisar.length ? `\nAdemás:\n${revisar.map((r) => `* ${r}`).join("\n")}` : ""}`);
		} else if (accion === PROBAR) await probar(ctx, p);
		else if (accion === APAGAR || accion === PRENDER) {
			prenderPieza(p, accion === PRENDER);
			await ofrecerRecarga(ctx, `${p.nombre} quedó ${accion === PRENDER ? "prendid" : "apagad"}${o}.`);
		} else if (accion === ANTERIOR) {
			volverAVersionAnterior(p);
			await ofrecerRecarga(ctx, `${p.nombre} volvió a su versión anterior.`);
		} else if (accion === QUITAR) {
			if (!(await confirmar(ctx, `Quitar ${p.nombre}`, "Va a la Papelera de Windows: desde ahí la puedes recuperar.", { si: "Quitar", no: "No, dejarla", marcarNo: true }))) return "volver";
			if (await aPapelera(carpetaDe(p))) await ofrecerRecarga(ctx, `${p.nombre} está en la Papelera.`);
			else ctx.ui.notify(`No se pudo mover ${p.nombre} a la Papelera: sigue en su lugar.`, "error");
		}
		return undefined;
	}

	async function menuErrores(ctx: Ctx): Promise<"volver" | undefined> {
		const todos = errores();
		const filas: Fila[] = [[VOLVER, ""], ...todos.map((a): Fila => [a.tema, a.estado === "resuelto" ? `resuelto${a.pasoA ? ` · ${a.pasoA}` : ""}` : a.estado === "dejado" ? "sin proponer" : a.veces.length === 1 ? "una vez" : `${a.veces.length} veces`])];
		const i = await elegir(ctx, "Errores aprendidos", filas, [todos.length ? "La IA los tiene en cuenta; los que se repiten se vuelven una skill o un hook." : "Todavía no hay: la IA los anota cuando la corriges."]);
		if (i === undefined) return undefined;
		if (i === 0) return "volver";
		await acciones().aprendido?.ver(todos[i - 1]!.id);
		return undefined;
	}

	async function crear(ctx: Ctx, clase: "skill" | "hook"): Promise<void> {
		const que = (await pedirTexto(ctx, clase === "skill" ? "¿Qué quieres enseñarle a la IA?" : "¿Qué regla se debe cumplir siempre?", clase === "skill" ? "Por ejemplo: escribir el resumen de la semana con mi formato" : "Por ejemplo: avisar antes de cambiar un archivo de precios"))?.trim();
		if (que) pedir(ctx, `Crea ${clase === "skill" ? "una skill con la skill crear-skill" : "un hook con la skill crear-hook"}: ${que}`);
	}

	async function traer(ctx: Ctx): Promise<"volver" | undefined> {
		const clases: Fila[] = [[VOLVER, ""], ["Una skill", "la IA aprende a hacer algo"], ["Un hook", "una regla que se cumple siempre"], ["Una conexión (MCP)", "para usar otro programa o servicio"], ["Un perfil", "varias cosas juntas, para un oficio"]];
		const i = await elegir(ctx, "Traer de fuera", clases, ["Se revisa antes de entrar. Lo que trae una trampa no entra; lo demás te lo muestra y decides."]);
		if (i === undefined) return undefined;
		if (i === 0) return "volver";
		const donde = (await pedirTexto(ctx, "¿Dónde está?", i === 4 ? "La ruta de su archivo .zip o de su carpeta, o un enlace de GitHub" : "Un enlace de GitHub, o la carpeta de tu equipo donde la tienes"))?.trim().replace(/^"(.*)"$/, "$1");
		if (!donde) return "volver";
		if (i === 4 && existsSync(donde)) {
			const r = await acciones().perfiles!.traer(ctx, donde, donde, acciones().instalarRevisor!);
			if (!r.bien) {
				ctx.ui.notify(`No se trajo el perfil: ${r.motivo}.`, "warning");
				return "volver";
			}
			return acciones().perfiles!.ver(ctx, r.perfil!);
		}
		if (i === 4) {
			pedir(ctx, `Trae este perfil de fuera con traer_de_fuera (clase perfil): bájalo a una carpeta temporal sin ejecutar nada y guárdalo: ${donde}`);
			return undefined;
		}
		pedir(ctx, i === 3 ? `Conecta este servidor MCP con la skill conectar-herramienta, revisándolo antes: ${donde}` : `Trae ${i === 1 ? "esta skill" : "este hook"} de fuera con traer_de_fuera, revisándol${i === 1 ? "a" : "o"} antes de guardar: ${donde}`);
		return undefined;
	}

	async function menu(ctx: Ctx): Promise<void> {
		let deNzc = false;
		for (;;) {
			const usos = leerUsos(archivoDeUsos(getAgentDir()));
			const todas = lista(ctx.cwd);
			const vistas = todas.filter((p) => (p.origen === "nzc") === deNzc);
			const filas: Fila[] = vistas.map((p) => [p.nombre, deNzc ? "" : estado(p, usos)]);
			const n = abiertos(errores()).length;
			const extra: Fila[] = deNzc
				? [[VOLVER, ""]]
				: [["＋ Crear una skill", "la IA aprende a hacer algo a tu manera"], ["＋ Crear un hook", "una regla que se cumple siempre"], ["＋ Traer de fuera", "de internet o de otra persona, revisado antes"], ["Perfiles", "tu propio arnés para un oficio"], ["Errores aprendidos", n ? `${n} por tener en cuenta` : "ninguno abierto"], ["Las que trae nzc-shell", String(todas.filter((p) => p.origen === "nzc").length)]];
			const i = await elegir(ctx, deNzc ? "Skills que trae nzc-shell" : "Skills y hooks", [...filas, ...extra], [deNzc ? "Se leen; no se cambian." : vistas.length ? "Las tuyas y las de este proyecto." : "Todavía no tienes: créalas aquí o deja que salgan de los errores que se repiten."]);
			if (i === undefined) return;
			if (i < vistas.length) {
				if ((await deUna(ctx, vistas[i]!)) !== "volver") return;
				continue;
			}
			const cual = i - vistas.length;
			if (deNzc) deNzc = false;
			else if (cual < 2) return crear(ctx, cual === 0 ? "skill" : "hook");
			else if (cual === 2) {
				if ((await traer(ctx)) !== "volver") return;
			} else if (cual === 3) {
				if ((await acciones().perfiles?.menu(ctx)) !== "volver") return;
			} else if (cual === 5) deNzc = true;
			else if ((await menuErrores(ctx)) !== "volver") return;
		}
	}

	pi.registerCommand("skills", {
		description: "Tus skills, tus hooks y los errores aprendidos",
		handler: unaVez(async (_a, ctx) => {
			if (!existsSync(getAgentDir())) return;
			await menu(ctx);
		}),
	});
}
