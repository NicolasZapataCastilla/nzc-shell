import { execFileSync } from "node:child_process";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Estadísticas en la parte 1 Principal de un proyecto con dos partes y una rama: Este proyecto suma las tres carpetas y no la de fuera, muestra PARTES con 1 Principal (con su rama) y 2 Presentaciones, el tiempo del agente y de la conversación sin la pausa larga, y por pedido el tiempo y las vueltas de este período y de los 30 días anteriores; Todos suma también la carpeta de fuera.";

const espacio = mkdtempSync(join(tmpdir(), "nzc-estadisticas-"));
const proyecto = join(espacio, "26_11_N01 Prueba");
const principal = join(proyecto, "1 Principal");

export const entorno = { USERPROFILE: join(espacio, "casa"), OA_PROYECTOS: espacio };

export function preparar() {
	mkdirSync(principal, { recursive: true });
	writeFileSync(join(proyecto, "proyecto.json"), JSON.stringify({ nombre: "Prueba", creado: Date.now() }));
	const git = (...a) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@local", "-c", "core.hooksPath=", ...a], { cwd: principal, encoding: "utf8" });
	git("init", "-q", "-b", "main");
	writeFileSync(join(principal, "notas.md"), "notas\n");
	git("add", "-A");
	git("commit", "-q", "-m", "Inicio");
	return { dir: principal, borrar: () => borrarCarpeta(espacio, { reintentos: 5, espera: 300 }) };
}

const MIN = 60_000;

function conversacion(agente, id, cwd, pasos, dias = 0) {
	const base = Date.now() - 3 * 60 * MIN - dias * 24 * 60 * MIN;
	const ts = (m) => new Date(base + m * MIN).toISOString();
	const lineas = [{ type: "session", id, timestamp: ts(pasos[0][0]), cwd }];
	for (const [m, quien, tokens] of pasos) {
		lineas.push(quien === "tu"
			? { type: "message", timestamp: ts(m), message: { role: "user", content: tokens ?? "pedido" } }
			: { type: "message", timestamp: ts(m), message: { role: "assistant", model: "modelo-prueba", provider: "prueba", usage: { input: tokens, output: 0 } } });
	}
	const carpeta = join(agente, "sessions", `--${id}--`);
	mkdirSync(carpeta, { recursive: true });
	writeFileSync(join(carpeta, `${id}.jsonl`), lineas.map((l) => JSON.stringify(l)).join("\n") + "\n");
}

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Prueba", 15000);
	conversacion(e.agente, "p1", principal, [[0, "tu"], [4, "resp", 3000], [10, "resp", 1000], [12, "tu", "no, cambia el título"], [13, "resp", 0]]);
	conversacion(e.agente, "rama", join(principal, "worktrees", "un-proposito"), [[20, "tu"], [22, "resp", 2000], [23, "tu", "está mal la cuenta"], [24, "resp", 0]]);
	conversacion(e.agente, "p2", join(proyecto, "2 Presentaciones"), [[30, "tu"], [31, "resp", 500], [100, "tu"], [101, "resp", 500]]);
	conversacion(e.agente, "fuera", join(espacio, "otra carpeta"), [[40, "tu"], [70, "resp", 9000]]);
	conversacion(e.agente, "antes", principal, [[0, "tu"], [6, "resp", 100], [8, "tu", "te equivocaste de archivo"], [10, "resp", 100]], 40);

	await e.escribir("/ayuda");
	await e.tecla("enter", 1500);
	await e.clicEn("Estadísticas");
	await e.esperarTexto("Uso de tokens", 8000);
	await e.clicEn("Uso de tokens");
	await e.esperarTexto("RESUMEN", 10000);
	await e.esperarQueSeVaya("Leyendo las conversaciones", 10000);
	e.capturar("1-este-proyecto");
	const p1 = e.pantalla();
	comprobar("Dice que suma el proyecto entero", p1.includes("proyecto Prueba, todas sus partes"));
	comprobar("Los tokens son los de las tres carpetas del proyecto, sin la de fuera (7 mil)", /Tokens\s+7,0 mil/.test(p1));
	comprobar("Cuenta 3 conversaciones", /Conversaciones\s+3\b/.test(p1));
	comprobar("El tiempo del agente suma 16 min", /Tiempo\s+agente 16 min/.test(p1));
	comprobar("La conversación no cuenta la pausa de más de 30 minutos", p1.includes("conversación 19 min"));
	comprobar("Por pedido: 4 min de agente y 0,5 vueltas, en 4 pedidos", /Por pedido\s+agente 4 min · 0,5 vueltas hasta tu aprobación\s+4 pedidos/.test(p1));
	comprobar("Los 30 días anteriores: 8 min de agente y 1,0 vueltas", /los 30 días anteriores\s+agente 8 min · 1,0 vueltas/.test(p1));
	comprobar("PARTES muestra 1 Principal con su rama y 2 Presentaciones", p1.includes("PARTES") && /1 Principal\s+6,0 mil/.test(p1) && /2 Presentaciones\s+1,0 mil/.test(p1));

	await e.tecla("p", 1000);
	await e.esperarTexto("todas las carpetas", 5000);
	e.capturar("2-todos");
	const p2 = e.pantalla();
	comprobar("Todos suma también la carpeta de fuera (16 mil) y no muestra PARTES", /Tokens\s+16,0 mil/.test(p2) && !p2.includes("PARTES"));
	comprobar("Todos suma el tiempo del agente de fuera (46 min)", /Tiempo\s+agente 46 min/.test(p2));
	comprobar("Todos: 5 pedidos, 9 min de agente y 0,4 vueltas por pedido", /Por pedido\s+agente 9 min · 0,4 vueltas hasta tu aprobación\s+5 pedidos/.test(p2));
	await e.tecla("esc", 800);
}
