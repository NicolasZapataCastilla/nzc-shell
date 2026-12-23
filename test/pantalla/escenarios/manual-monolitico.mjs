import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../../../lib/borrar.ts";

export const descripcion = "Las guías del manual en un proyecto Monolítico, al pie de la letra (todas menos la 3): 1, la configuración con lo sugerido, el recorrido y pedir, ver y corregir, con /btw y la guardia; 2, Evento como proyecto Monolítico, guardar y deshacer; 4, un propósito con su nota y su plan, YOLO de ida y vuelta, y la memoria (guardar, corregir, buscar, las páginas, otra pestaña que lo busca y olvidar); 5, los tres niveles, el Explorador, las asignaciones, TAREAS, dos Trabajadores y un proceso de fondo; 6, una versión paralela unida desde UNIR y otra rechazada y descartada; 7, el navegador y context7 en /mcps, Sequential Thinking registrada, prendida a pedido de la IA y quitada, y una skill guardada con un clic y usada tras recargar; 8, Esc, volver a un punto de dos pedidos atrás y retomar una conversación desde ☰ Historial.";

export const diseno = { configuracionHecha: false, recorridoVisto: [], primerProyecto: false, plegadas: undefined };
export const sinPersona = true;

const EVENTO = "Qué es: la reunión de fin de año del equipo\nCuándo: fecha por decidir\nCuántos van: 30 personas\n";
const EVENTO_EDITADO = EVENTO.replace("30 personas", "30 personas (pueden llegar a 35)");
const TAREAS = "# Pendientes del evento\n\n1. Lugar\n2. Fecha\n3. Invitación\n4. Menú\n5. Presupuesto\n";
const LUGAR = "# Lugar\n\n* Salón: entran todos y tiene cocina.\n* Terraza: al aire libre, depende del clima.\n* Restaurante: comida incluida, menos espacio.\n";
export const DISCURSO = "Bienvenidos a la reunión de fin de año.\nGracias por un año de trabajo en equipo.\nHoy celebramos lo logrado.\nQue la noche sea para conversar.\n¡Salud por el año que viene!\n";
const SKILL = "resumen-semanal";
const SKILL_MD = `---\nname: ${SKILL}\ndescription: Writes the event's weekly summary in resumen.md with three one-line parts, Hecho, Pendiente and Siguiente, from tareas.md. Use when the person asks for the week's summary.\n---\n\n# Resumen de la semana\n\n1. Read tareas.md.\n2. Write resumen.md with Hecho, Pendiente and Siguiente, one line each.\n`;
const SERVIDOR_FALSO = join(import.meta.dirname, "..", "mcp-falso.mjs");
let carpetaDeSkills = "";

const textoDe = (m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? ""));
const resultado = (archivo, resumen) => `${resumen}\n\nRESULT\nstatus: done\nsummary: ${resumen}\nfiles: ${archivo}\nrisks: none\nnext: none`;
const escribir = (path, content) => ({ herramienta: { nombre: "write", argumentos: { path, content } } });
const cierre = (hecho) => ({ texto: `Listo: ${hecho}. Comprobé: abrí el archivo y está como pediste. Sin comprobar: nada. Siguiente paso: revisarlo tú.` });

const PEDIDOS = [
	["¿qué modelo eres?", () => ({ texto: "Hola. Soy falsa-alfa, el modelo de tu barra." })],
	["Crea evento.md con tres líneas", (h) => (h.has("write") ? { texto: "Listo: creé evento.md con tres líneas." } : escribir("evento.md", EVENTO))],
	["¿cuántas personas van al evento?", () => ({ texto: "Van 30 personas; pueden llegar a 35." })],
	["Crea una carpeta ideas-descartadas", (h) => (h.has("write") ? { texto: "Listo: creé ideas-descartadas con karaoke.txt." } : escribir("ideas-descartadas/karaoke.txt", "karaoke\n"))],
	["Borra la carpeta ideas-descartadas", (h) => (h.has("bash") ? { texto: "No la borré: no diste permiso." } : { herramienta: { nombre: "bash", argumentos: { command: "rm -rf ideas-descartadas" } } })],
	["presupuesto máximo: 2000", (h) => (h.has("write") ? { texto: "Listo: agregué la cuarta línea a evento.md." } : escribir("evento.md", `${EVENTO_EDITADO}Presupuesto máximo: 2000\n`))],
	["Crea una carpeta Invitados", (h) => (h.has("write") ? { texto: "Listo: creé Invitados con confirmados.md." } : escribir("Invitados/confirmados.md", "# Confirmados\n"))],
	["Crea tareas.md con cinco pendientes", (h) => (h.has("write") ? { texto: "Listo: creé tareas.md con cinco pendientes." } : escribir("tareas.md", TAREAS))],
	["Borra de tareas.md el pendiente del menú", (h) => (h.has("write") ? { texto: "Listo: borré el pendiente del menú." } : escribir("tareas.md", TAREAS.replace("4. Menú\n5. Presupuesto", "4. Presupuesto")))],
	["un sexto pendiente: la música", (h) => (h.has("write") ? { texto: "Listo: agregué la música a tareas.md." } : escribir("tareas.md", `${TAREAS}6. Música\n`))],
	["Escribe lugar.md con tres tipos de lugar", (h) => (h.has("write") ? cierre("escribí lugar.md") : escribir("lugar.md", LUGAR))],
	[
		"Agrega a lugar.md cuál de los tres recomiendas",
		(h) => {
			if (!h.has("presentar_plan")) return { herramienta: { nombre: "presentar_plan", argumentos: { titulo: "La recomendación", plan: "Resumen: agrego al final de lugar.md cuál recomiendo y por qué.\n\n1. Leer lugar.md.\n2. Agregar la recomendación: el salón, porque entran todos.\n\nNo toco otros archivos. Lo compruebo abriendo el archivo." } } };
			if (!h.has("write")) return escribir("lugar.md", `${LUGAR}\nRecomiendo el salón: entran todos y tiene cocina.\n`);
			return cierre("agregué la recomendación a lugar.md");
		},
	],
	["el evento es el 16 de enero en el salón", (h) => (h.has("mem_save") ? { texto: "Listo: lo guardé en la memoria del proyecto como «Fecha y lugar del evento»." } : { herramienta: { nombre: "mem_save", argumentos: { title: "Fecha y lugar del evento", type: "decision", content: "**What**: El evento es el 16 de enero en el salón.\n**Why**: Entran las 35 personas." } } })],
	["cómo llegar al salón", (h) => (h.has("wiki") ? { texto: "Listo: guardé la página «Cómo llegar al salón» en la wiki." } : { herramienta: { nombre: "wiki", argumentos: { accion: "guardar", titulo: "Cómo llegar al salón", descripcion: "Cómo se llega al salón del evento", contenido: "Está a dos cuadras de la estación." } } })],
	["¿Qué recuerdas de la noche?", (h) => (h.has("mem_search") ? { texto: "Recuerdo que el evento empieza a las 7 de la noche, el 16 de enero en el salón." } : { herramienta: { nombre: "mem_search", argumentos: { query: "noche" } } })],
	[
		"Olvida lo de la torta",
		(h) => {
			if (!h.has("mem_search")) return { herramienta: { nombre: "mem_search", argumentos: { query: "torta" } } };
			if (!h.has("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "mem_delete" } } };
			if (!h.has("mem_delete")) return { herramienta: { nombre: "mem_delete", argumentos: (mensajes) => recuerdoDe(mensajes, "Quién trae la torta") } };
			return { texto: "Listo: olvidé «Quién trae la torta»." };
		},
	],
	["¿Qué decidimos sobre la fecha y la hora del evento?", (h) => (h.has("mem_search") ? { texto: "Decidimos el 16 de enero, a las 7 de la noche, en el salón. Lo saqué de la memoria del proyecto." } : { herramienta: { nombre: "mem_search", argumentos: { query: "fecha evento" } } })],
	["la torta la trae el equipo de ventas", (h) => (h.has("mem_save") ? { texto: "Listo: lo guardé en la memoria del proyecto como «Quién trae la torta»." } : { herramienta: { nombre: "mem_save", argumentos: { title: "Quién trae la torta", type: "decision", content: "**What**: La torta la trae el equipo de ventas." } } })],
	["Usa al Explorador para leer tareas.md", (h) => (h.has("delegar") ? { texto: "El Explorador leyó tareas.md: quedan los seis pendientes, del lugar a la música." } : { herramienta: { nombre: "delegar", argumentos: { motivo: "mapear", puesto: "explorador", encargo: "Read tareas.md and list its pending items in one line." } } })],
	["Read tareas.md and list", () => ({ texto: resultado("tareas.md", "tareas.md: seis pendientes, del lugar a la música"), demora: 3000 })],
	[
		"Con una lista de tareas en TAREAS",
		(h) => {
			if (!h.has("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "todo" } } };
			const tareas = ["evento.md", "tareas.md", "lugar.md"].map((a, i) => ({ id: i + 1, title: `Revisar ${a}`, status: h.has("todo") ? "done" : i === 0 ? "in_progress" : "pending" }));
			if (h.veces("todo") < 2) return { herramienta: { nombre: "todo", argumentos: { action: "write", tasks: tareas } } };
			return { texto: "Listo: evento.md dice qué es el evento, tareas.md trae los pendientes y lugar.md compara tres lugares." };
		},
	],
	[
		"Usa dos Trabajadores en paralelo",
		(h) =>
			h.has("delegar")
				? { texto: "Listo: los dos Trabajadores escribieron invitacion.md y menu.md." }
				: {
						herramienta: {
							nombre: "delegar",
							argumentos: {
								motivo: "escribir_en_paralelo",
								acuerdo: "Each file starts with a title and is written in Spanish.",
								tareas: [
									{ puesto: "trabajador", titulo: "Invitación", encargo: "Write invitacion.md with the invitation: 16 de enero, 7 de la noche, en el salón.", archivos: ["invitacion.md"] },
									{ puesto: "trabajador", titulo: "Menú", encargo: "Write menu.md with a menu for 35 people.", archivos: ["menu.md"] },
								],
							},
						},
					},
	],
	["Write invitacion.md", (h) => (h.has("write") ? { texto: resultado("invitacion.md", "invitacion.md escrita"), demora: 6000 } : { demora: 3000, ...escribir("invitacion.md", "# Invitación\n\nTe esperamos el 16 de enero, a las 7 de la noche, en el salón.\n") })],
	["Write menu.md", (h) => (h.has("write") ? { texto: resultado("menu.md", "menu.md escrito"), demora: 6000 } : { demora: 3000, ...escribir("menu.md", "# Menú\n\n* Entrada: ensalada.\n* Fondo: ají de gallina.\n* Postre: suspiro limeño.\n") })],
	["Deja corriendo en segundo plano un contador", (h) => (h.has("segundo_plano") ? { texto: "Listo: el contador corre en segundo plano. Lo ves en PROCESOS." } : { herramienta: { nombre: "segundo_plano", argumentos: { accion: "iniciar", nombre: "Contador días al evento", comando: "while true; do echo faltan 30 dias; sleep 10; done" } } })],
	[
		"Abre otra sesión con el propósito Presupuesto",
		(h) => {
			if (!h.has("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "sesiones" } } };
			if (!h.has("sesiones")) return { herramienta: { nombre: "sesiones", argumentos: { accion: "abrir", proposito: "Presupuesto", mensaje: "Escribe presupuesto.md con lo que cuesta el salón, la comida y la música y, al terminar, pide la unión." } } };
			return { texto: "Listo: abrí la sesión ② para Presupuesto, en su versión paralela. Cuando pida la unión, decides tú." };
		},
	],
	[
		"📨 Pedido de la sesión",
		(h) => {
			if (!h.has("write")) return { demora: 15000, ...escribir("presupuesto.md", "# Presupuesto\n\n* Salón: 800\n* Comida: 900\n* Música: 300\n") };
			if (!h.has("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "proyectos" } } };
			if (!h.has("proyectos")) return { herramienta: { nombre: "proyectos", argumentos: { accion: "pedir_union", resultado: "presupuesto.md con el salón, la comida y la música" } } };
			return { texto: "Listo: escribí presupuesto.md y pedí la unión." };
		},
	],
	[
		"musica.md con tres canciones",
		(h) => {
			if (!h.has("write")) return { demora: 8000, ...escribir("musica.md", "# Música\n\n* Vals de entrada.\n* Cumbia para bailar.\n* Salsa para cerrar.\n") };
			if (!h.has("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "proyectos" } } };
			if (!h.has("proyectos")) return { herramienta: { nombre: "proyectos", argumentos: { accion: "pedir_union", resultado: "musica.md con tres canciones para la fiesta" } } };
			return { texto: "Listo: escribí musica.md y pedí la unión." };
		},
	],
	[
		"Abre otra sesión con el propósito Música",
		(h) => {
			if (!h.has("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "sesiones" } } };
			if (!h.has("sesiones")) return { herramienta: { nombre: "sesiones", argumentos: { accion: "abrir", proposito: "Música", mensaje: "Escribe musica.md con tres canciones para la fiesta y, al terminar, pide la unión." } } };
			return { texto: "Listo: abrí la sesión para Música, en su versión paralela. Cuando pida la unión, decides tú." };
		},
	],
	["📬 Respuesta de la sesión", () => ({ texto: "La sesión terminó y pidió la unión. Tú decides." })],
	[
		"Usa dos Exploradores en paralelo",
		(h) =>
			h.has("delegar")
				? { texto: "Los dos Exploradores leyeron: invitacion.md invita al 16 de enero en el salón y menu.md trae entrada, fondo y postre." }
				: { herramienta: { nombre: "delegar", argumentos: { motivo: "mapear", tareas: ["invitacion.md", "menu.md"].map((a) => ({ puesto: "explorador", titulo: a, encargo: `Read ${a} and say in one line what it says.` })) } } },
	],
	["Read invitacion.md and say", () => ({ texto: resultado("invitacion.md", "invitacion.md invita al 16 de enero en el salón"), demora: 6000 })],
	["Read menu.md and say", () => ({ texto: resultado("menu.md", "menu.md trae entrada, fondo y postre"), demora: 6000 })],
	[
		"Crea la carpeta borradores",
		(h) => {
			if (!h.has("write")) return escribir("borradores/invitacion-vieja.md", "vieja\n");
			if (!h.has("bash")) return { herramienta: { nombre: "bash", argumentos: { command: "rm -r borradores" } } };
			return { texto: "Listo: creé la carpeta borradores y la borré." };
		},
	],
	["Crea una skill que escriba el resumen de la semana del evento", (h) => (h.has("write") ? { texto: `Listo: guardé la skill ${SKILL} en tu carpeta de skills, para todos tus proyectos. Se carga al recargar: /ayuda → Ayuda → Recargar nzc-shell.` } : escribir(join(carpetaDeSkills, SKILL, "SKILL.md"), SKILL_MD))],
	["Escribe el resumen de la semana", (h) => (h.has("write") ? { texto: "Listo: escribí resumen.md con Hecho, Pendiente y Siguiente." } : escribir("resumen.md", "# Resumen de la semana\n\nHecho: el lugar y la fecha.\nPendiente: el presupuesto final.\nSiguiente: confirmar invitados.\n"))],
	[
		"con la skill conectar-herramienta",
		(h) => {
			if (!h.has("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "conexiones" } } };
			if (h.veces("conexiones") === 0) return { herramienta: { nombre: "conexiones", argumentos: { accion: "crear", nombre: "Sequential Thinking", descripcion: "Ayuda al agente a pensar un problema por pasos", via: "mcp", permiso: "lectura", claves: [], mcp: { command: "node", args: [SERVIDOR_FALSO] } } } };
			if (h.veces("conexiones") === 1) return { herramienta: { nombre: "conexiones", argumentos: { accion: "probar", conexion: "sequential-thinking" } } };
			return { texto: "Listo: registré Sequential Thinking y su prueba responde. Queda apagada hasta que la uses." };
		},
	],
	[
		"Usa Sequential Thinking para pensar",
		(h) => {
			if (!h.has("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "prender_mcp" } } };
			if (!h.has("prender_mcp")) return { herramienta: { nombre: "prender_mcp", argumentos: { nombre: "conexion-sequential-thinking", motivo: "Pensar paso a paso el orden de los pendientes" } } };
			return { texto: "Pensé el orden paso a paso: primero el lugar y la fecha, después la invitación, el menú, el presupuesto y la música." };
		},
	],
	["discurso de bienvenida de cuarenta líneas", () => ({ demora: 30000, texto: "Bienvenidos." })],
	["Mejor escribe en discurso.md", (h) => (h.has("write") ? { texto: "Listo: escribí en discurso.md un discurso de cinco líneas." } : escribir("discurso.md", DISCURSO))],
	["Agrega una sexta línea a discurso.md", (h) => (h.has("write") ? { texto: "Listo: agregué una sexta línea a discurso.md." } : escribir("discurso.md", `${DISCURSO}Gracias por venir.\n`))],
	["Agrega al inicio de discurso.md el título", (h) => (h.has("write") ? { texto: "Listo: agregué el título Bienvenida al inicio de discurso.md." } : escribir("discurso.md", `# Bienvenida\n\n${DISCURSO}Gracias por venir.\n`))],
	["Borra la última línea de discurso.md", (h) => (h.has("write") ? { texto: "Listo: borré la última línea de discurso.md." } : escribir("discurso.md", DISCURSO.replace("¡Salud por el año que viene!\n", "")))],
];

const recuerdoDe = (mensajes, titulo) => {
	for (const m of [...mensajes].reverse()) {
		const t = m.role === "tool" ? textoDe(m) : "";
		if (!t.includes(titulo)) continue;
		for (const bloque of t.split(/\n\s*\},?\s*\n/)) {
			if (!bloque.includes(`"title": "${titulo}"`)) continue;
			return { id: Number(/"id":\s*(\d+)/.exec(bloque)?.[1] ?? 0), expected_project: /"project":\s*"([^"]*)"/.exec(bloque)?.[1] ?? "" };
		}
	}
	return { id: 0, expected_project: "" };
};

const llamadas = (mensajes) => {
	let i = mensajes.findLastIndex((m) => m.role === "user" && PEDIDOS.some(([clave]) => textoDe(m).includes(clave)));
	if (i < 0) i = mensajes.findLastIndex((m) => m.role === "user");
	const hechas = mensajes.slice(i + 1).flatMap((m) => (m.role === "assistant" ? (m.tool_calls ?? []).map((t) => t.function?.name) : []));
	return { pedido: textoDe(mensajes[i]).split("Your task is one part of what the person asked for")[0], hechas: { has: (n) => hechas.includes(n), veces: (n) => hechas.filter((x) => x === n).length } };
};

export const responder = (mensajes) => {
	const todo = mensajes.map(textoDe).join("\n");
	if (todo.includes("<nota_actual>")) return { texto: "INTENCION:\nElegir el lugar y la fecha del evento.\nALCANCE:\nSolo los archivos que pidió la persona.\nLISTA:\n- [x] 1. Escribir lo pedido · prueba: se leyó el archivo\nEVIDENCIA:\nEl archivo tiene lo pedido.\nSIGUIENTE:\nRevisarlo." };
	if (todo.includes("Nombra este guardado")) return { texto: "Tareas del evento" };
	const { pedido, hechas } = llamadas(mensajes);
	const fila = PEDIDOS.filter(([clave]) => pedido.includes(clave)).at(-1);
	return fila ? fila[1](hechas) : { texto: "Listo." };
};

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	catalogo: (modelos) => {
		for (const proveedor of Object.values(modelos.providers)) {
			proveedor.models = proveedor.models.filter((m) => m.id === "falsa-alfa");
			for (const m of proveedor.models) m.reasoning = true;
		}
	},
	guion: Array.from({ length: 800 }, () => ({ segun: responder })),
};

export const entorno = {};

export const preparar = () => {
	const casa = mkdtempSync(join(tmpdir(), "nzc-pantalla-"));
	mkdirSync(join(casa, ".organizacion-agentica"));
	const dir = join(casa, "Evento");
	mkdirSync(dir);
	Object.assign(entorno, { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "", OA_DISCOS: casa, OA_PAPELERA_DE_PRUEBA: "1", GIT_AUTHOR_NAME: null, GIT_AUTHOR_EMAIL: null, GIT_CONFIG_GLOBAL: join(casa, "gitconfig") });
	const temporal = join(casa, "temporal");
	mkdirSync(temporal);
	for (const k of ["TEMP", "TMP", "TMPDIR"]) entorno[Object.keys(process.env).find((x) => x.toUpperCase() === k) ?? k] = temporal;
	const clave = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
	entorno[clave] = (process.env[clave] ?? "").split(";").filter((d) => {
		try {
			return !readdirSync(d).some((n) => n.toLowerCase() === "wt.exe");
		} catch {
			return true;
		}
	}).join(";");
	return { dir, casa, borrar: () => borrar(casa, { carpeta: true }) };
};

export const leer = (ruta) => {
	try {
		return JSON.parse(readFileSync(ruta, "utf8"));
	} catch {
		return {};
	}
};
const corto = (camino) => (camino === "Modular" ? "b" : "a");
export const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const leerArchivo = (ruta) => (existsSync(ruta) ? readFileSync(ruta, "utf8").replace(/\r\n/g, "\n") : "");
export const clicEnLaBarra = async (e, texto) => {
	let i = 0;
	while (e.ubicar(texto, { indice: i + 1 })) i++;
	return e.clicEn(texto, { indice: i });
};
export const clicEnLaVentana = async (e, titulo, opcion) => e.clicEn(opcion, { desdeFila: e.ubicar(titulo).fila + 1 });
export const enElPanel = (e, texto, desdeFila = 1) => {
	const limite = e.ubicar("│ARCHIVOS│").columna + 52;
	for (let i = 0; ; i++) {
		const u = e.ubicar(texto, { indice: i, desdeFila });
		if (!u || u.columna < limite) return u;
	}
};
export const delPanel = (e) => {
	const limite = e.ubicar("│ARCHIVOS│").columna + 52;
	return e.pantalla().split("\n").map((l) => [...l].slice(0, limite).join("")).join("\n");
};
export const clicEnElPanel = async (e, texto, desdeFila = 1) => {
	const u = enElPanel(e, texto, desdeFila);
	if (!u) throw new Error(`No está "${texto}" en el panel`);
	await e.clic(u.fila, u.columna, 1200);
	return u;
};
const mostrarIntegraciones = async (e, texto = "MCP: navegador") => {
	for (let n = 0; n < 3 && !delPanel(e).includes(texto); n++) {
		const main = e.ubicar("MAIN │");
		const mas = main && e.ubicar("más · rueda", { desdeFila: main.fila });
		if (!mas || mas.columna >= e.ubicar("│ARCHIVOS│").columna + 52) return;
		await e.clic(mas.fila, mas.columna, 800);
	}
};
export const esperarA = async (condicion, ms, que) => {
	const fin = Date.now() + ms;
	while (Date.now() < fin) {
		if (condicion()) return;
		await pausa(300);
	}
	throw new Error(`No pasó en ${ms / 1000} s: ${que}`);
};
const pedirEn = (e) => async (texto, espera, ms = 30000) => {
	await e.escribir(texto);
	await e.tecla("enter", 500);
	if (espera) {
		await e.esperarTexto(espera, ms);
		await pausa(1500);
	}
};

export async function parte1(e, { comprobar, preparado }) {
	const pedir = pedirEn(e);
	const evento = () => leerArchivo(join(preparado.dir, "evento.md"));

	await e.esperarTexto("Antes de empezar", 15000);
	e.capturar("p1-antes-de-empezar");
	await e.clicEn("Empezar ›");
	await e.esperarTexto("Tus cuentas de IA", 5000);
	comprobar("G1 paso 4: la cuenta conectada aparece con ✓", e.pantalla().includes("✓ tuberia-falsa") && e.pantalla().includes("Seguir ›"));
	await e.clicEn("Seguir ›");
	await e.esperarTexto("¿Cuánto quieres gastar?", 5000);
	await e.clicEn("[ Equilibrado ]");
	let niveles = 0;
	for (let n = 1; n <= 9; n++) {
		await e.esperarTexto(`Nivel ${n} de`, 5000);
		if (n === 1) comprobar("G1 paso 6: Nivel 1 de 3 · Alto · decide y hace el trabajo", e.pantalla().includes("Nivel 1 de 3") && e.pantalla().includes("Alto · decide y hace el trabajo"));
		const total = Number(/Nivel \d+ de (\d+)/.exec(e.pantalla())?.[1]);
		await e.clicEn("Usar lo sugerido");
		await pausa(400);
		await e.clicEn("Confirmar ›");
		niveles = total;
		if (n === total) break;
	}
	await e.esperarTexto("Tu asignación", 5000);
	comprobar("G1 paso 7: son 3 niveles y al final Tu asignación", niveles === 3, `fueron ${niveles}`);
	await e.clicEn("Guardar");
	await e.esperarTexto("¿En qué carpeta van los proyectos?", 10000);
	e.capturar("p1-carpeta-de-proyectos");
	const primera = e.lineas().find((l) => l.includes("★"))?.replace(/\s+/g, " ").trim() ?? "";
	comprobar("G1 paso 8: al guardar pregunta la carpeta de los proyectos, con ★ en la de tu disco", primera.includes(join(preparado.casa, "Proyectos")), primera);
	await e.tecla("enter", 500);
	await e.esperarTexto("¿Cómo quieres que te acompañe nzc-shell?", 10000);
	comprobar("G1 paso 8: la carpeta queda como espacio de proyectos", existsSync(join(preparado.casa, "Proyectos")));
	await e.clicEn("Soy nuevo en esto");
	await e.esperarTexto("¿Qué hace la IA antes de algo peligroso?", 10000);
	e.capturar("p1-permisos");
	comprobar("G1 paso 9: pregunta qué hace la IA antes de algo peligroso, con ★ en Normal", /★ Normal/.test(e.pantalla()) && e.pantalla().includes("YOLO: solo pregunta lo grave"));
	await e.clicEn("Normal: te pregunta antes");
	await e.esperarTexto("¿Con qué nombre quieres firmar", 10000);
	e.capturar("p1-firma");
	await e.escribir("Ana Prueba");
	await e.tecla("enter", 800);
	await e.esperarTexto("¿Y tu correo?", 8000);
	await e.tecla("enter", 800);
	await e.esperarTexto("Bienvenido a nzc-shell", 10000);
	comprobar("G1 paso 9: el recorrido empieza en 1 de 14", e.pantalla().includes("1 de 14"));
	let tarjetas = 0;
	while (e.pantalla().includes(" de 14") && tarjetas < 25) {
		e.capturar(`recorrido-${String(tarjetas + 1).padStart(2, "0")}`);
		await e.tecla("enter", 500);
		tarjetas++;
	}
	await e.esperarTexto("Penúltimo paso: que nzc-shell te conozca", 10000);
	e.capturar("p1-ultimo-paso");
	comprobar("G1 paso 10: tras la tarjeta 14, la ventana Penúltimo paso", e.pantalla().includes("Empezar") && e.pantalla().includes("Ahora no"));
	await e.clicEn("Ahora no");
	await pausa(1500);
	e.capturar("p1-listo");
	comprobar("G1 paso 10: con Ahora no, el chat vacío con Normal y Un proveedor en la barra", tarjetas === 14 && e.pantalla().includes("Normal") && e.pantalla().includes("Un proveedor"), `Enter ${tarjetas} veces`);
	comprobar("G1 si algo no sale: avisa Sin historial", e.pantalla().includes("Sin historial: actívalo en la pestaña GIT."));

	await pedir("Hola, ¿qué modelo eres?", "Soy falsa-alfa", 20000);
	const cabecera = e.lineas().find((l) => l.includes("☰ Historial")) ?? "";
	comprobar("G1 paso 11: responde y la conversación toma el nombre del primer mensaje", cabecera.includes("Hola, ¿qué modelo eres?"), cabecera.trim());

	await pedir("Crea evento.md con tres líneas: qué es (la reunión de fin de año del equipo), cuándo (fecha por decidir) y cuántos van (30 personas)", "creé evento.md");
	comprobar("G1 paso 12: evento.md en ARCHIVOS", Boolean(enElPanel(e, "evento.md")));
	await clicEnElPanel(e, "evento.md");
	await e.esperarTexto("fecha por decidir", 8000);
	comprobar("G1 paso 13: su texto en el visor, con [ Editar ]", e.contiene("Cuántos van: 30 personas", "visor") && e.contiene("[ Editar ]", "visor"));
	await e.clicEn("[ Editar ]");
	await e.esperarTexto("EDITANDO", 5000);
	const fin = e.ubicar("Cuántos van: 30 personas");
	await e.clic(fin.fila, fin.columna + "Cuántos van: 30 personas".length, 400);
	await e.escribir(" (pueden llegar a 35)", 400);
	await e.tecla("ctrl+s", 800);
	e.capturar("p1-editado");
	comprobar("G1 paso 14: la tercera línea termina en (pueden llegar a 35) y el visor vuelve a solo leer", evento().includes("30 personas (pueden llegar a 35)") && !e.pantalla().includes("EDITANDO"), evento());

	await pedir("/btw ¿cuántas personas van al evento?", "pueden llegar a 35", 60000);
	comprobar("G1 paso 15: CONSULTA AL MARGEN en el visor, sin sumarse al chat", e.contiene("CONSULTA AL MARGEN", "visor") && !e.contiene("¿cuántas personas van", "chat"));

	await pedir("Crea una carpeta ideas-descartadas con un archivo karaoke.txt adentro", "creé ideas-descartadas");
	comprobar("G1 paso 16: ▸ ideas-descartadas en ARCHIVOS", Boolean(enElPanel(e, "ideas-descartadas")));
	await pedir("Borra la carpeta ideas-descartadas con todo lo que tiene, con un solo comando", "No permitir");
	e.capturar("p1-guardia");
	comprobar("G1 paso 17: la guardia, con ★ No permitir marcado", e.contiene("no tiene vuelta atrás", "chat") && /★\s*No permitir/.test(e.zona("chat")));
	await e.clicEn("No permitir");
	await e.esperarTexto("no diste permiso", 30000);
	comprobar("G1 paso 18: el agente avisa y la carpeta sigue", existsSync(join(preparado.dir, "ideas-descartadas", "karaoke.txt")));

	await pedir("/ayuda");
	await e.esperarTexto("Ayuda: elige una categoría", 5000);
	const titulo = e.ubicar("Ayuda: elige una categoría").fila;
	comprobar("G1 paso 19: /ayuda muestra las seis categorías", ["Modelos", "Skills, hooks y MCP", "Pantalla", "Avisos", "Estadísticas", "Ayuda"].every((c) => e.ubicar(c, { desdeFila: titulo + 1 })));
	await e.tecla("esc", 800);

	await pedir("Agrega a evento.md una cuarta línea con el presupuesto máximo: 2000", "cuarta línea a evento.md");
	await clicEnElPanel(e, "evento.md");
	await e.esperarTexto("Presupuesto máximo: 2000", 8000);
	e.capturar("p1-reto");
	comprobar("G1 reto: el visor muestra las cuatro líneas", evento().trim().split("\n").length === 4 && e.contiene("Presupuesto máximo: 2000", "visor"));
}

export async function guardarYVolver(e, { comprobar }, carpeta, camino) {
	const c = (t) => `G2 ${camino} ${t}`;
	const pedir = pedirEn(e);
	const tareas = () => leerArchivo(join(carpeta, "tareas.md"));

	await pedir("Crea tareas.md con cinco pendientes del evento: lugar, fecha, invitación, menú y presupuesto", "creé tareas.md");
	comprobar(c("guardar paso 5: tareas.md en ARCHIVOS"), Boolean(enElPanel(e, "tareas.md")));
	await e.clicEn("GIT");
	await e.esperarTexto("PUNTOS", 8000);
	for (const seccion of ["▸ CAMBIOS", "▸ HISTORIAL", "▸ PUNTOS"]) if (enElPanel(e, seccion)) await clicEnElPanel(e, seccion);
	await pausa(1500);
	e.capturar(`p2${corto(camino)}-git`);
	const panel = delPanel(e);
	comprobar(c("guardar paso 6: CAMBIOS con tareas.md y su U"), /tareas\.md[^\n]*U/.test(panel));
	comprobar(c("guardar paso 6: también Invitados/confirmados.md"), panel.includes("confirmados.md"));

	await e.clicEn("💾 Guardar cambios");
	await e.esperarTexto("Nombre de este guardado", 40000);
	comprobar(c("guardar paso 7: la firma ya se dio al inicio y no se vuelve a pedir"), !e.contiene("¿Con qué nombre quieres firmar", "chat"));
	e.capturar(`p2${corto(camino)}-nombre`);
	comprobar(c("guardar paso 7: debajo dice Sugerido: «…»"), e.contiene("Sugerido: «Tareas del evento»", "chat"));
	await e.tecla("enter", 1500);
	await e.esperarTexto("Cambios guardados", 15000);
	await pausa(1500);
	comprobar(c("guardar paso 7: todo está guardado y el nombre sube a HISTORIAL"), e.contiene("todo está guardado", "panel") && Boolean(enElPanel(e, "Tareas del evento", enElPanel(e, "HISTORIAL").fila)));

	await pedir("Borra de tareas.md el pendiente del menú", "borré el pendiente del menú");
	comprobar(c("guardar paso 8: tareas.md vuelve a CAMBIOS"), !tareas().includes("Menú") && Boolean(enElPanel(e, "tareas.md", enElPanel(e, "CAMBIOS").fila)));
	await clicEnElPanel(e, "↶ Deshacer el último pedido");
	await e.esperarTexto("Lo que hizo la IA después de ese punto se pierde", 8000);
	comprobar(c("guardar paso 9: la ventana ⚠ Deshacer con ★ Cancelar"), /★\s*Cancelar/.test(e.zona("chat")));
	await e.clicEn("Sí, volver archivos y conversación");
	await e.esperarTexto("se deshizo", 8000);
	await pausa(2500);
	e.capturar(`p2${corto(camino)}-deshecho`);
	const lineas = e.lineas();
	const i = lineas.findIndex((l) => l.includes("↶ Borra de tareas.md"));
	const deshecho = i < 0 ? "" : `${lineas[i]} ${lineas[i + 1] ?? ""}`.replace(/\s+/g, " ");
	comprobar(c("guardar paso 10: tareas.md con sus cinco pendientes, el pedido fuera del chat y apagado en PUNTOS"), tareas().includes("4. Menú") && !e.contiene("borré el pendiente del menú", "chat") && deshecho.includes("deshecho"), deshecho.trim());

	await pedir("Agrega a tareas.md un sexto pendiente: la música", "agregué la música");
	await e.clicEn("💾 Guardar cambios");
	await e.esperarTexto("Nombre de este guardado", 40000);
	await e.escribir("Sexto pendiente");
	await e.tecla("enter", 1500);
	await e.esperarTexto('Cambios guardados: "Sexto pendiente"', 15000);
	await pausa(1500);
	e.capturar(`p2${corto(camino)}-reto`);
	comprobar(c("reto: Sexto pendiente en HISTORIAL"), Boolean(enElPanel(e, "Sexto pendiente", enElPanel(e, "HISTORIAL").fila)));
}

export async function propositosYMemoria(e, ctx, carpeta, camino, otraPestana) {
	const { comprobar, tuberia } = ctx;
	const c = (t) => `G4 ${camino} ${t}`;
	const pedir = pedirEn(e);
	const fila = (s) => enElPanel(e, s)?.fila ?? 1;

	await e.clicEn("👤");
	await e.esperarTexto("Elegir propósito", 8000);
	await e.clicEn("Elegir propósito");
	await e.esperarTexto("＋ Crear propósito nuevo", 8000);
	await e.clicEn("＋ Crear propósito nuevo");
	await e.esperarTexto("Propósito nuevo para", 8000);
	comprobar(c("paso 1: la ventana muestra qué escribir"), e.contiene("En pocas palabras: qué se busca lograr", "chat"));
	await e.escribir("Lugar y fecha");
	await e.tecla("enter", 1200);
	await e.esperarTexto("· Lugar y fecha", 8000);
	comprobar(c("paso 2: la línea 👤 dice el propósito"), /👤 .+ · Lugar y fecha/.test(e.pantalla()));

	await pedir("Escribe lugar.md con tres tipos de lugar para 35 personas (un salón, una terraza y un restaurante) y lo bueno de cada uno", "escribí lugar.md");
	comprobar(c("paso 3: cierra con Comprobé:"), e.contiene("Comprobé:", "chat"));
	await pausa(3000);
	await e.clicEn("👤");
	await e.esperarTexto("Nota del propósito", 8000);
	await e.clicEn("Nota del propósito");
	await e.esperarTexto("NOTA DEL PROPÓSITO", 8000);
	await esperarA(() => e.contiene("[x]", "visor") || e.contiene("☑", "visor") || e.contiene("✓", "visor"), 15000, "la tarea marcada en la nota").catch(() => {});
	e.capturar(`p3${corto(camino)}-nota`);
	comprobar(c("paso 4: la nota del propósito en el visor"), e.contiene("NOTA DEL PROPÓSITO", "visor") && e.contiene("Escribir lo pedido", "visor"));

	await clicEnLaBarra(e, "Normal");
	await e.esperarTexto("¿Cuánto te pregunta la IA?", 8000);
	await e.clicEn("Plan: solo lee y te propone");
	await pausa(1000);
	comprobar(c("paso 5: 📋 Plan en la barra"), e.pantalla().includes("📋 Plan"));
	await pedir("Agrega a lugar.md cuál de los tres recomiendas y por qué", "Aprobar y ejecutar");
	comprobar(c("paso 6: el plan en el visor y la ventana con ★ Aprobar y ejecutar"), e.contiene("La recomendación", "visor") && /★\s*Aprobar y ejecutar/.test(e.zona("chat")) && !leerArchivo(join(carpeta, "lugar.md")).includes("Recomiendo"));
	await e.clicEn("Aprobar y ejecutar");
	await e.esperarTexto("agregué la recomendación", 30000);
	await pausa(2500);
	comprobar(c("paso 7: vuelve a Normal y el agente hace el cambio"), !e.pantalla().includes("📋 Plan") && leerArchivo(join(carpeta, "lugar.md")).includes("Recomiendo el salón"));

	const linea = e.lineas().findIndex((l) => l.includes("☰ Historial"));
	comprobar(c("paso 8: la línea 👤 es la segunda arriba del chat"), e.lineas()[linea + 2]?.includes("👤") ?? false, e.lineas()[linea + 2]);
	await e.clicEn("👤");
	await e.esperarTexto("Estado del propósito", 8000);
	await e.clicEn("Estado del propósito");
	await e.esperarTexto("✓ culminado", 8000);
	await e.clicEn("✓ culminado");
	await e.esperarTexto("¿Qué se logró y dónde quedó?", 8000);
	await e.escribir("Elegimos el salón");
	await e.tecla("enter", 1500);
	await pausa(1000);
	comprobar(c("paso 8: culminado, arriba sin propósito"), e.pantalla().includes("· sin propósito"));

	await clicEnLaBarra(e, "Normal");
	await e.esperarTexto("¿Cuánto te pregunta la IA?", 5000);
	await e.clicEn("YOLO: no pregunta lo recuperable");
	await e.esperarTexto("Modo YOLO encendido", 5000);
	comprobar(c("paso 9: ⚡ YOLO en la barra"), e.contiene("⚡ YOLO"));
	await pedir("Crea la carpeta borradores con un archivo invitacion-vieja.md y después borra la carpeta borradores", "creé la carpeta borradores y la borré");
	comprobar(c("paso 10: la crea y la borra sin preguntar"), !e.contiene("Permitir esta vez", "chat") && !existsSync(join(carpeta, "borradores")));
	await clicEnLaBarra(e, "⚡ YOLO");
	await e.esperarTexto("¿Cuánto te pregunta la IA?", 5000);
	await e.clicEn("Normal: pregunta antes de lo peligroso");
	await e.esperarTexto("Modo Normal", 5000);
	comprobar(c("paso 11: Normal en la barra"), !e.contiene("⚡ YOLO"));


	await pedir("Guarda en la memoria que el evento es el 16 de enero en el salón, porque entran las 35 personas", "lo guardé en la memoria");
	await e.clicEn("MEMORIA");
	await pausa(2000);
	comprobar(c("paso 12: LO QUE RECUERDA con la fila nueva"), Boolean(enElPanel(e, "Fecha y lugar del evento", fila("LO QUE RECUERDA"))));
	await clicEnElPanel(e, "Fecha y lugar del evento", fila("LO QUE RECUERDA"));
	await e.esperarTexto("Olvidar para siempre", 10000);
	comprobar(c("paso 13: el recuerdo se ve en español"), e.contiene("decisión · guardado el", "visor") && e.contiene("Qué", "visor") && !e.contiene("What", "visor"));
	await e.clicEn("✎ Corregir");
	await e.esperarTexto("Corregir: Fecha y lugar del evento", 8000);
	await e.escribir(" Empieza a las 7 de la noche.");
	await e.tecla("enter", 1500);
	await e.esperarTexto("Recuerdo corregido.", 10000);
	await e.esperarTexto("Versión anterior", 8000);
	comprobar(c("paso 13: el texto nuevo con la versión anterior debajo"), e.contiene("7 de la noche", "visor") && e.contiene("Versión anterior", "visor"));
	await pedir("¿Qué recuerdas de la noche?", "empieza a las 7 de la noche");
	comprobar(c("paso 14: lo pide en el chat y la IA lo busca en la memoria"), e.contiene("empieza a las 7 de la noche", "chat") && !enElPanel(e, "Buscar en los recuerdos"));

	await pedir("Guarda en las páginas del proyecto cómo llegar al salón: está a dos cuadras de la estación", "Guardar en las páginas de");
	await e.clicEn("Guardar", { desdeFila: e.ubicar("Guardar en las páginas de").fila + 1 });
	await e.esperarTexto("Cómo llegar al salón", 30000);
	await pausa(2500);
	if (enElPanel(e, "▸ PÁGINAS DEL PROYECTO")) await clicEnElPanel(e, "▸ PÁGINAS DEL PROYECTO");
	comprobar(c("paso 15: la página nueva en PÁGINAS DEL PROYECTO"), Boolean(enElPanel(e, "Cómo llegar al salón", fila("PÁGINAS DEL PROYECTO"))));

	await otraPestana(e, ctx, c);

	await pedir("Guarda en la memoria que la torta la trae el equipo de ventas", "Quién trae la torta");
	await e.escribir("Olvida lo de la torta");
	await e.tecla("enter", 500);
	await e.esperarTexto("¿Olvidar esta memoria?", 30000);
	await e.clicEn("Olvidar", { desdeFila: e.ubicar("¿Olvidar esta memoria?").fila + 1 });
	await e.esperarTexto("olvidé «Quién trae la torta»", 30000);
	await clicEnElPanel(e, "↻ Actualizar");
	await pausa(2000);
	e.capturar(`p3${corto(camino)}-reto`);
	const p = delPanel(e);
	comprobar(c("reto: la torta ya no está y la fecha sigue"), !p.includes("Quién trae la torta") && p.includes("Fecha y lugar del evento"));
	ctx.antesDeLaGuia5 = tuberia.pedidos.length;
}

async function conversacionNueva(e, { comprobar, preparado, abrirOtra, tuberia }, c) {
	const otra = await abrirOtra(preparado.dir);
	await otra.esperarTexto("Evento", 20000);
	await pausa(2000);
	await otra.escribir("¿Qué decidimos sobre la fecha y la hora del evento?");
	await otra.tecla("enter", 500);
	await otra.esperarTexto("16 de enero, a las 7 de la noche", 30000);
	otra.capturar("p3a-otra-conversacion");
	const busco = tuberia.pedidos.flatMap((p) => p.mensajes).filter((m) => m.role === "tool").map(textoDe).some((t) => t.includes("7 de la noche"));
	comprobar(c("paso 16: responde 16 de enero, a las 7 de la noche, buscándolo en la memoria"), otra.contiene("16 de enero, a las 7 de la noche", "chat") && busco);
	await otra.cerrar();
	comprobar(c("paso 17: vuelves a tu pestaña"), e.pantalla().includes("👤"));
}

export async function agentes(e, ctx, camino) {
	const { comprobar, tuberia } = ctx;
	const c = (t) => `G5 ${camino} ${t}`;
	const pedir = pedirEn(e);
	const fila = (s) => enElPanel(e, s)?.fila ?? 1;
	const reparto = () => leer(join(e.agente, "reparto.json"));

	await e.clicEn("ORQUESTACIÓN");
	await e.esperarTexto("PUESTOS · quién trabaja en cada nivel", 8000);
	if (enElPanel(e, "▸ PUESTOS")) await clicEnElPanel(e, "▸ PUESTOS");
	await pausa(1500);
	e.capturar(`p4${corto(camino)}-orquestacion`);
	const p1 = delPanel(e);
	comprobar(c("paso 1: Asignación: Un proveedor y los tres niveles con su modelo"), p1.includes("Asignación: Un proveedor") && ["Alto · decide y hace el trabajo", "Medio · revisa el trabajo", "Bajo · ayuda al Alto"].every((t) => p1.includes(t)) && p1.includes("falsa-alfa"));
	await clicEnElPanel(e, "Bajo · ayuda al Alto", fila("PUESTOS"));
	await e.esperarTexto("Nivel bajo: ayuda al Alto", 5000);
	await e.clicEn("falsa-alfa", { desdeFila: e.ubicar("Nivel bajo: ayuda al Alto").fila });
	await e.esperarTexto("Esfuerzo de falsa-alfa", 5000);
	await e.clicEn("medio", { desdeFila: e.ubicar("Esfuerzo de falsa-alfa").fila });
	await e.esperarTexto("con esfuerzo medio", 5000);
	const bajo = reparto().repartos?.["Un proveedor"] ?? {};
	comprobar(c("paso 2: el nivel bajo queda con esfuerzo medio en todos sus trabajos"), ["explorador", "trabajador", "nombrador", "consulta"].every((p) => bajo[p]?.esfuerzo === "medium") && p1.includes("Ajuste fino por puesto"));
	await pausa(800);

	await e.clicEn("MAIN");
	await pausa(800);
	await pedir("Usa al Explorador para leer tareas.md y decirme qué pendientes quedan", "El Explorador leyó tareas.md", 60000);
	comprobar(c("paso 3: ▸ explorador con… en el chat y ↳ explorador en AGENTES AHORA"), e.contiene("▸ explorador con falsa-alfa", "chat") && /↳ explorador/.test(delPanel(e)));
	const delPrincipal = tuberia.pedidos.slice(ctx.antesDeLaGuia5 ?? 0).map((p) => JSON.stringify(p.mensajes)).find((m) => m.includes("Usa al Explorador")) ?? "";
	comprobar(c("de la guía 4: la conversación sabe que la torta se olvidó"), delPrincipal.includes("olvidé «Quién trae la torta»"));
	const revision = tuberia.pedidos.flatMap((p) => p.mensajes).filter((m) => m.role === "tool").map(textoDe).find((t) => t.includes("Contract check")) ?? "";
	comprobar(c("paso 3: la revisión del Explorador encuentra tareas.md"), revision.includes("Contract check: ✓"), revision.slice(-160));

	await clicEnElPanel(e, "⚙ Asignaciones");
	await e.esperarTexto('Ahora usas "Un proveedor"', 5000);
	const aviso4 = e.pantalla();
	comprobar(c("paso 4: el aviso dice qué es una asignación y cuál usas, sin copiar, renombrar ni borrar"), aviso4.includes("Una asignación dice qué modelo ocupa cada nivel") && !aviso4.includes("Copiar") && !aviso4.includes("Renombrar") && !aviso4.includes("Solo en esta carpeta"));
	await pausa(4500);
	await clicEnLaBarra(e, "Un proveedor");
	await e.esperarTexto('Ahora usas "Un proveedor"', 5000);
	comprobar(c("paso 5: desde la barra, el mismo aviso"), e.pantalla().includes('Ahora usas "Un proveedor"') && /Normal · Un proveedor/.test(e.pantalla()));

	await e.clicEn("MAIN");
	await pausa(800);
	await pedir("Con una lista de tareas en TAREAS, revisa cada archivo .md de esta carpeta y dime en una línea qué tiene cada uno", "lugar.md compara tres lugares");
	comprobar(c("paso 6: TAREAS con una fila por archivo y ✓ en cada una"), ["✓ Revisar evento.md", "✓ Revisar tareas.md", "✓ Revisar lugar.md"].every((t) => delPanel(e).includes(t)));

	await pedir("Usa dos Trabajadores en paralelo: uno escribe invitacion.md con la invitación al evento (16 de enero, 7 de la noche, en el salón) y el otro menu.md con un menú para 35 personas", "■ detener");
	comprobar(c("paso 7: dos ↳ trabajador: en curso a la vez"), delPanel(e).split("\n").filter((l, i, todas) => l.includes("trabajador:") && `${l} ${todas[i + 1] ?? ""}`.includes("en curso")).length === 2);
	await e.clicEn("▦ ver el tablero");
	await e.esperarTexto("TABLERO DE TAREAS", 5000);
	await e.esperarTexto("los dos Trabajadores escribieron", 60000);
	await pausa(2000);
	e.capturar(`p4${corto(camino)}-tablero`);
	await e.clicEn("ARCHIVOS");
	await pausa(1000);
	comprobar(c("paso 8: Hecho (2) e invitacion.md y menu.md en ARCHIVOS"), e.contiene("Hecho (2)", "visor") && Boolean(enElPanel(e, "invitacion.md")) && Boolean(enElPanel(e, "menu.md")));

	await pedir("Deja corriendo en segundo plano un contador que escriba cada 10 segundos cuántos días faltan para el 16 de enero", "el contador corre");
	await e.clicEn("MAIN");
	await e.esperarTexto("Contador días", 8000);
	await pausa(1000);
	comprobar(c("paso 9: el contador con ● en PROCESOS, dentro de MAIN"), delPanel(e).includes("PROCESOS") && /● [^\n]*Contador días/.test(delPanel(e)));
	await clicEnElPanel(e, "Contador días", fila("PROCESOS"));
	await e.esperarTexto("Detenerlo", 5000);
	await e.clicEn("Detenerlo");
	await e.esperarTexto("Detenido:", 8000);
	await pausa(1000);
	comprobar(c("paso 10: Detenido: y PROCESOS se va de MAIN"), !delPanel(e).includes("PROCESOS"));

	await e.clicEn("MAIN");
	await pausa(800);
	await pedir("Usa dos Exploradores en paralelo: uno lee invitacion.md y el otro menu.md, y dime en una línea qué dice cada uno", "▦ ver el tablero");
	await e.clicEn("▦ ver el tablero");
	await e.esperarTexto("Los dos Exploradores leyeron", 60000);
	await pausa(2000);
	e.capturar(`p4${corto(camino)}-reto`);
	comprobar(c("reto: Hecho (2) y el resumen de cada archivo"), e.contiene("Hecho (2)", "visor") && e.contiene("menu.md trae entrada, fondo y postre", "chat"));
}

export async function paralelas(e, { comprobar, abrirOtra }, carpeta, camino) {
	const c = (t) => `G6 ${camino} ${t}`;
	const pedir = pedirEn(e);
	const fila = (s) => enElPanel(e, s)?.fila ?? 1;

	await e.clicEn("PROYECTOS");
	await e.esperarTexto("clic en una sesión: ir a ella", 5000);
	comprobar(c("paso 1: ① con tu proyecto"), delPanel(e).includes("①"));
	await pedir("Abre otra sesión con el propósito Presupuesto y pídele que escriba presupuesto.md con lo que cuesta el salón, la comida y la música");
	const rama = join(carpeta, "worktrees", "Presupuesto");
	await esperarA(() => existsSync(rama), 30000, "la carpeta de la versión paralela");
	const otra = await abrirOtra(rama);
	await e.esperarTexto("abrí la sesión ② para Presupuesto", 60000);
	await otra.esperarTexto("📨 Pedido de la sesión", 20000);
	await pausa(1500);
	comprobar(c("paso 2: la ② trabajando en PROYECTOS"), /②[^\n]*trabajando/.test(delPanel(e)), delPanel(e).split("\n").filter((l) => l.includes("②")).join(" | "));
	await e.clicEn("ARCHIVOS");
	await pausa(1000);
	await clicEnElPanel(e, "worktrees");
	await pausa(800);
	e.capturar(`p4${corto(camino)}-worktrees`);
	comprobar(c("paso 3: ▸ worktrees trae la carpeta Presupuesto, y tus archivos no cambian"), Boolean(enElPanel(e, "Presupuesto", fila("worktrees"))) && !existsSync(join(carpeta, "presupuesto.md")));
	await e.esperarTexto("pide unir:", 90000);
	await pausa(1000);
	comprobar(c("paso 4: la ventana … Presupuesto pide unir"), e.contiene("Presupuesto pide unir:", "chat"));
	await e.tecla("esc", 1500);
	comprobar(c("paso 5: Esc deja el pedido esperando en UNIR"), e.contiene('El pedido de unión de "Presupuesto" queda esperando', "chat"));
	await e.clicEn("UNIR");
	await pausa(1500);
	await clicEnElPanel(e, "proposito-presupuesto");
	await pausa(1000);
	e.capturar(`p4${corto(camino)}-pr`);
	comprobar(c("paso 6: qué se hizo, sus archivos y [ Unir a main ]"), delPanel(e).includes("Qué se hizo:") && delPanel(e).includes("presupuesto.md") && delPanel(e).includes("[ Unir a main ]"));
	await clicEnElPanel(e, "presupuesto.md", fila("Archivos ("));
	await e.esperarTexto("Salón: 800", 8000);
	comprobar(c("paso 7: el visor muestra sus líneas nuevas"), e.contiene("Salón: 800", "visor"));
	await clicEnElPanel(e, "[ Unir a main ]");
	await e.esperarTexto("Unir y dar por culminado", 10000);
	await e.clicEn("Unir y dar por culminado");
	await esperarA(() => e.contiene('Unido: "Presupuesto"', "chat"), 15000, "el aviso de la unión");
	await esperarA(() => !existsSync(rama), 90000, "que se borre la carpeta de la versión paralela");
	await pausa(2000);
	await e.clicEn("ARCHIVOS");
	await pausa(1500);
	e.capturar(`p4${corto(camino)}-unido`);
	comprobar(c("paso 8: unido y culminado, presupuesto.md en ARCHIVOS y sin la carpeta Presupuesto"), e.contiene("quedó culminado", "chat") && existsSync(join(carpeta, "presupuesto.md")) && !existsSync(rama));

	await e.clicEn("MAIN");
	await pausa(800);
	await pedir("Abre otra sesión con el propósito Música y pídele que escriba musica.md con tres canciones para la fiesta");
	const ramaMusica = join(carpeta, "worktrees", "Música");
	await esperarA(() => existsSync(ramaMusica), 30000, "la carpeta de la versión paralela Música");
	const musica = await abrirOtra(ramaMusica);
	await e.esperarTexto("abrí la sesión para Música", 60000);
	await musica.esperarTexto("📨 Pedido de la sesión", 20000);
	comprobar(c("paso 9: la versión paralela Música, sin tocar tus archivos"), existsSync(ramaMusica) && !existsSync(join(carpeta, "musica.md")));
	await e.esperarTexto("Música pide unir:", 90000);
	await pausa(1000);
	e.capturar(`p4${corto(camino)}-musica-pide`);
	await e.clicEn("Rechazar");
	await e.esperarTexto("¿Por qué no se une?", 8000);
	await e.escribir("Mejor elijo la música yo");
	await e.tecla("enter", 1500);
	await e.esperarTexto('No se unió "Música"', 10000);
	await musica.esperarTexto("Mejor elijo la música yo", 20000).catch(() => {});
	musica.capturar(`p4${corto(camino)}-musica-recibe`);
	comprobar(c("paso 10: No se unió, musica.md no llega a tus archivos y la otra pestaña recibe tu motivo"), e.contiene('No se unió "Música"', "chat") && !existsSync(join(carpeta, "musica.md")) && musica.contiene("Mejor elijo la música yo"));
	await musica.cerrar();
	await pausa(2000);
	await e.clicEn("UNIR");
	await pausa(1500);
	e.capturar(`p4${corto(camino)}-ramas`);
	await clicEnElPanel(e, "Música", fila("RAMAS"));
	await e.esperarTexto("Descartar", 8000);
	await e.clicEn("Descartar");
	await e.esperarTexto("Sí, descartar y cerrar su propósito", 8000);
	await e.clicEn("Sí, descartar y cerrar su propósito");
	await e.esperarTexto("Descartada:", 15000);
	comprobar(c("paso 11: Descartada, sin la carpeta Música y tus archivos igual"), !existsSync(ramaMusica) && !existsSync(join(carpeta, "musica.md")) && existsSync(join(carpeta, "presupuesto.md")));
}

export async function conectar(e, { comprobar, tuberia }, camino) {
	const c = (t) => `G7 ${camino} ${t}`;
	const pedir = pedirEn(e);
	const mcps = async () => {
		await pedir("/mcps");
		await e.esperarTexto("Herramientas MCP", 8000);
		await pausa(500);
	};

	await e.clicEn("MAIN");
	await pausa(800);
	await mcps();
	await e.clicEn("navegador", { desdeFila: e.ubicar("Herramientas MCP").fila });
	await mostrarIntegraciones(e);
	await esperarA(() => /MCP: navegador(?! ·)/.test(delPanel(e)), 60000, "que el navegador quede prendido");
	comprobar(c("paso 1: MCP: navegador sin · apagado"), true);
	await mcps();
	await e.clicEn("navegador", { desdeFila: e.ubicar("Herramientas MCP").fila });
	await e.esperarTexto("está prendido", 5000);
	await e.clicEn("Apagar");
	await mostrarIntegraciones(e);
	await esperarA(() => /MCP: navegador · apagado/.test(delPanel(e)), 20000, "que el navegador quede apagado");
	comprobar(c("paso 2: MCP: navegador · apagado"), true);

	await mcps();
	await e.clicEn("＋ Agregar una herramienta");
	await e.esperarTexto("¿Qué herramienta quieres conectar?", 5000);
	await pedir("Sequential Thinking", "Registrar una conexión en");
	comprobar(c("paso 3: la ventana 🔌 Registrar una conexión"), e.contiene("Lo que va a correr en este equipo:", "chat"));
	await e.clicEn("Registrar", { desdeFila: e.ubicar("No registrar").fila - 1 });
	await e.esperarTexto("registré Sequential Thinking", 60000);
	await e.clicEn("MAIN");
	await pausa(1000);
	await mostrarIntegraciones(e, "MCP: conexion-sequential-thinking");
	await esperarA(() => /conexion-sequential-thinking ·\s+apagado/.test(delPanel(e)), 15000, "la conexión apagada en INTEGRACIONES");
	comprobar(c("paso 4: ✓ responde y queda apagada"), e.contiene("✓ responde", "chat") && /conexion-sequential-thinking ·\s+apagado/.test(delPanel(e)));
	await pedir("Usa Sequential Thinking para pensar paso a paso en qué orden conviene hacer los pendientes de tareas.md", "La IA pide un MCP");
	await e.clicEn("Prender");
	await e.esperarTexto("Pensé el orden paso a paso", 100000);
	await mostrarIntegraciones(e, "MCP: conexion-sequential-thinking");
	await esperarA(() => /MCP: conexion-sequential-thinking(?! ·)/.test(delPanel(e)), 20000, "la conexión prendida").catch(() => {});
	e.capturar(`p5${corto(camino)}-sequential`);
	comprobar(c("paso 5: prendida y el agente propone un orden"), /MCP: conexion-sequential-thinking(?! ·)/.test(delPanel(e)));
	await mcps();
	await e.clicEn("conexion-sequential-thinking", { desdeFila: e.ubicar("Herramientas MCP").fila });
	await e.esperarTexto("está prendido", 5000);
	await e.clicEn("Quitar");
	await e.esperarTexto("No quitar", 8000);
	e.capturar(`p5${corto(camino)}-quitar`);
	await e.clicEn("Quitar", { desdeFila: e.ubicar("Borrar la conexión").fila });
	await e.esperarTexto("conexión quitada", 15000);
	await mostrarIntegraciones(e);
	await esperarA(() => !delPanel(e).includes("sequential-thinking"), 15000, "que la conexión salga de INTEGRACIONES").catch(() => {});
	comprobar(c("paso 6: conexión quitada y fuera de INTEGRACIONES"), e.contiene("conexión quitada", "chat") && !delPanel(e).includes("sequential-thinking"));

	carpetaDeSkills = join(e.agente, "skills");
	await pedir("Crea una skill que escriba el resumen de la semana del evento en resumen.md, mirando tareas.md, con tres partes: Hecho, Pendiente y Siguiente, una línea cada una. Guárdala para todos mis proyectos", "El agente quiere escribir fuera de este proyecto");
	comprobar(c("paso 7: la ventana ⚠ El agente quiere escribir fuera de este proyecto"), e.contiene("Permitir esta vez", "chat"));
	await e.clicEn("Permitir esta vez");
	await e.esperarTexto("guardé la skill", 30000);
	comprobar(c("paso 8: dice dónde la guardó"), existsSync(join(carpetaDeSkills, SKILL, "SKILL.md")));
	await pedir("/ayuda");
	await e.esperarTexto("Ayuda: elige una categoría", 5000);
	await clicEnLaVentana(e, "Ayuda: elige una categoría", "Ayuda");
	await e.esperarTexto("Recargar nzc-shell", 5000);
	await e.clicEn("Recargar nzc-shell", { desdeFila: e.ubicar("Recorrido de bienvenida").fila });
	await e.esperarTexto("Reloaded", 15000);
	comprobar(c("paso 9: Reloaded… en el chat"), e.contiene("Reloaded", "chat"));
	await pedir("Escribe el resumen de la semana", "escribí resumen.md");
	const conLaSkill = tuberia.pedidos.map((p) => JSON.stringify(p.mensajes)).filter((m) => m.includes("Escribe el resumen de la semana")).at(-1) ?? "";
	await e.clicEn("ARCHIVOS");
	await pausa(1000);
	await clicEnElPanel(e, "resumen.md");
	await e.esperarTexto("Resumen de la semana", 8000);
	comprobar(c("paso 10: resumen.md con Hecho, Pendiente y Siguiente, con la skill cargada"), ["Hecho:", "Pendiente:", "Siguiente:"].every((t) => e.contiene(t, "visor")) && conLaSkill.includes(SKILL));
	await e.clicEn("MAIN");
	await mostrarIntegraciones(e);
	await clicEnElPanel(e, "Skills y hooks");
	await e.esperarTexto("Las tuyas y las de este proyecto", 8000);
	e.capturar(`p5${corto(camino)}-skills`);
	await e.clicEn(SKILL, { desdeFila: e.ubicar("Las tuyas y las de este proyecto").fila });
	await e.esperarTexto("Mejorarla", 8000);
	comprobar(c("paso 11: la skill se abre desde MAIN, con leerla, mejorarla y apagarla"), ["Leerla", "Mejorarla", "Apagar"].every((t) => e.contiene(t)));
	await e.tecla("esc", 800);

	await mcps();
	await e.clicEn("context7", { desdeFila: e.ubicar("Herramientas MCP").fila });
	await e.esperarTexto('"context7" prendido', 30000);
	await mcps();
	await e.clicEn("context7", { desdeFila: e.ubicar("Herramientas MCP").fila });
	await e.esperarTexto("está prendido", 5000);
	await e.clicEn("Apagar");
	await e.clicEn("MAIN");
	await mostrarIntegraciones(e);
	await esperarA(() => /MCP: context7 · apagado/.test(delPanel(e)), 20000, "que context7 quede apagado");
	comprobar(c("reto: context7 vuelve a · apagado"), true);
}

export async function resolver(e, { comprobar }, carpeta, camino) {
	const c = (t) => `G8 ${camino} ${t}`;
	const pedir = pedirEn(e);
	const discurso = () => leerArchivo(join(carpeta, "discurso.md"));

	await pedir("Escribe en discurso.md un discurso de bienvenida de cuarenta líneas");
	await e.esperarTexto("● Explorando", 10000);
	await e.tecla("esc", 2500);
	comprobar(c("paso 1: Operation aborted"), e.contiene("Operation aborted", "chat") && !existsSync(join(carpeta, "discurso.md")));
	await pedir("Mejor escribe en discurso.md un discurso de bienvenida de cinco líneas", "escribí en discurso.md");
	comprobar(c("paso 2: discurso.md en ARCHIVOS"), discurso() === DISCURSO && Boolean(enElPanel(e, "discurso.md")));
	await pedir("Agrega una sexta línea a discurso.md", "agregué una sexta línea");
	await pedir("Agrega al inicio de discurso.md el título Bienvenida", "agregué el título Bienvenida");
	comprobar(c("paso 3: el agente dice que hizo cada uno"), discurso().startsWith("# Bienvenida") && discurso().includes("Gracias por venir."));
	await e.clicEn("GIT");
	await pausa(1500);
	if (enElPanel(e, "▾ HISTORIAL")) await clicEnElPanel(e, "▾ HISTORIAL");
	await pausa(800);
	await clicEnElPanel(e, "Agrega una sexta línea", enElPanel(e, "PUNTOS").fila);
	await e.esperarTexto("Volver a este punto", 5000);
	await e.clicEn("Volver a este punto");
	await e.esperarTexto("Sí, volver archivos y conversación", 8000);
	await e.clicEn("Sí, volver archivos y conversación");
	await e.esperarTexto("Listo: se deshizo", 8000);
	await pausa(1000);
	e.capturar(`p5${corto(camino)}-punto`);
	comprobar(c("paso 4: discurso.md quedó como en el paso 2"), discurso() === DISCURSO);

	const h = e.ubicar("☰ Historial");
	await e.clic(h.fila, h.columna - 50);
	await e.esperarTexto("Nombre de esta conversación", 5000);
	await e.escribir("Evento final");
	await e.tecla("enter", 1200);
	comprobar(c("paso 5: arriba, Evento final"), e.ubicar("Evento final")?.fila <= 2);
	await pedir("/new");
	await e.esperarTexto("New session started", 10000);
	await pausa(1500);
	await e.clicEn("☰ Historial");
	await e.esperarTexto("Conversaciones anteriores", 5000);
	const marcada = e.lineas().find((l) => l.includes("★"))?.replace(/\s+/g, " ") ?? "";
	comprobar(c("paso 7: ☰ Historial con Evento final marcada con ★"), marcada.includes("Evento final"), marcada.trim());
	await e.clicEn("Evento final", { desdeFila: e.ubicar("Conversaciones anteriores").fila + 1 });
	await e.esperarTexto("Borrar (va a la papelera)", 5000);
	await e.clicEn("Abrir", { desdeFila: e.ubicar("Borrar (va a la papelera)").fila - 1 });
	await esperarA(() => e.contiene("Mejor escribe en discurso.md", "chat"), 10000, "que vuelva la conversación");
	const cabecera = () => e.lineas().find((l) => l.includes("☰ Historial")) ?? "";
	await esperarA(() => cabecera().includes("Evento final"), 10000, "el nombre arriba").catch(() => {});
	comprobar(c("paso 7: lo que hablaste, con su nombre arriba"), cabecera().includes("Evento final"), cabecera().trim());

	await pedir("Borra la última línea de discurso.md", "borré la última línea");
	await e.clicEn("GIT");
	await pausa(1200);
	await clicEnElPanel(e, "↶ Deshacer el último pedido");
	await e.esperarTexto("Sí, volver archivos y conversación", 8000);
	await e.clicEn("Sí, volver archivos y conversación");
	await e.esperarTexto("Listo: se deshizo «Borra la última línea", 8000);
	e.capturar(`p5${corto(camino)}-reto`);
	comprobar(c("reto: discurso.md vuelve a sus cinco líneas"), discurso() === DISCURSO);
}

export async function crearMonolitico(e, ctx) {
	const { comprobar, preparado } = ctx;

	await e.clicEn("👤 Sin proyecto");
	await e.esperarTexto("＋ Crear proyecto", 8000);
	await e.clicEn("＋ Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	comprobar("G2 Monolítico paso 1: ¿Para qué vas a usar esta carpeta?", true);
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("¿La mueves a Monolítico?", 8000);
	e.capturar("p2a-la-mueves");
	comprobar("G2 Monolítico paso 2: ¿La mueves a Monolítico?, con ★ Moverla a Proyectos\\Monolítico", e.contiene("★ Moverla a Proyectos\\Monolítico", "chat"));
	const vieja = preparado.dir;
	await e.clicEn("Moverla a");
	await e.esperarTexto("Evento · sin propósito", 20000);
	await e.esperarTexto("es tu proyecto, ahora en", 8000).catch(() => {});
	await pausa(1500);
	e.capturar("p2a-proyecto");
	comprobar("G2 Monolítico paso 3: 👤 Evento · sin propósito, y 0_Memoria, .gitignore y AGENTS.md en ARCHIVOS", e.pantalla().includes("👤 Evento · sin propósito") && ["0_Memoria", ".gitignore", "AGENTS.md"].every((t) => Boolean(enElPanel(e, t))));
	comprobar("G2 Monolítico paso 3: el aviso dice que está en Monolítico, con el chat de antes en ☰ Historial y la Papelera al cerrar", e.contiene("Monolítico", "chat") && e.contiene("☰ Historial", "chat") && e.contiene("Papelera de reciclaje cuando cierres", "chat"), e.zona("chat").split("\n").filter((l) => l.trim()).slice(0, 8).join(" | "));
	preparado.dir = join(preparado.casa, "Proyectos", "Monolítico", "Evento");
	comprobar("G2 Monolítico paso 3: Evento está en Proyectos\\Monolítico, con evento.md, y la carpeta vieja sigue mientras la pestaña está abierta", existsSync(join(preparado.dir, "evento.md")) && existsSync(join(preparado.dir, "proyecto.json")) && existsSync(join(vieja, "evento.md")));
	const pedir = pedirEn(e);
	await pedir("Crea una carpeta Invitados con un archivo confirmados.md para anotar quién confirma", "creé Invitados");
	comprobar("G2 Monolítico paso 4: ▸ Invitados en ARCHIVOS", Boolean(enElPanel(e, "Invitados")));
	await guardarYVolver(e, ctx, preparado.dir, "Monolítico");
}

export async function correr(e, ctx) {
	const { preparado } = ctx;
	await parte1(e, ctx);
	await crearMonolitico(e, ctx);
	await propositosYMemoria(e, ctx, preparado.dir, "Monolítico", conversacionNueva);
	await agentes(e, ctx, "Monolítico");
	await paralelas(e, ctx, preparado.dir, "Monolítico");
	await conectar(e, ctx, "Monolítico");
	await resolver(e, ctx, preparado.dir, "Monolítico");
}
