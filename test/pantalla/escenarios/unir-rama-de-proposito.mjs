import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const descripcion = "Un proyecto de un solo trabajo con dos ramas de propósito: Semana 3 ya pidió la unión y Semana 4 todavía trabaja. Al abrir, la ventana del pedido; con Esc, el aviso dice dónde retomarlo; en UNIR, Unir a main abre esa misma ventana y Unir y dar por culminado culmina el propósito; en RAMAS, Unir a main de Semana 4 explica que se une cuando su pestaña lo pida, sin unirla.";

const casa = mkdtempSync(join(tmpdir(), "nzc-union-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
mkdirSync(join(casa, "Proyectos"));
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [join(casa, "Proyectos")] }));
const firma = { GIT_AUTHOR_NAME: "Prueba", GIT_AUTHOR_EMAIL: "prueba@local", GIT_COMMITTER_NAME: "Prueba", GIT_COMMITTER_EMAIL: "prueba@local" };

export const entorno = { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "", ...firma };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

const lib = (n) => JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "..", "..", "lib", n)).href);

export function preparar() {
	const dir = join(casa, "Trabajo");
	mkdirSync(dir);
	const guion = `
		const { writeFileSync, mkdirSync } = await import("node:fs");
		const { join } = await import("node:path");
		const E = await import(${lib("alta-en-sitio.ts")});
		const P = await import(${lib("proyectos.ts")});
		const dir = ${JSON.stringify(dir)};
		await E.darDeAltaEnSitio(dir);
		const c = P.listarProyectos()[0];
		for (const [nombre, pide] of [["Semana 3", true], ["Semana 4", false]]) {
			const p = P.crearProposito(c, nombre).proposito;
			const r = await P.abrirRama(dir, p);
			mkdirSync(join(r.carpeta, nombre), { recursive: true });
			writeFileSync(join(r.carpeta, nombre, "plan.md"), "# " + nombre + "\\n\\n1. Despejar la mesa.\\n");
			await P.guardarRama(dir, r.carpeta, r.rama, nombre + ": plan de la semana");
			if (pide) P.ponerUnion(r.proposito, { rama: r.rama, resumen: nombre + "/plan.md con un paso", hora: Date.now(), pid: 999999 });
		}
	`;
	execFileSync(process.execPath, ["--input-type=module", "-e", guion], { env: { ...process.env, ...entorno }, encoding: "utf8" });
	return { dir };
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const propositoDe = (nombre) => {
	const raiz = join(casa, "Trabajo", ".propositos");
	for (const id of readdirSync(raiz)) {
		const p = JSON.parse(readFileSync(join(raiz, id, "proposito.json"), "utf8"));
		if (p.nombre === nombre) return p;
	}
	return {};
};
const git = (...a) => execFileSync("git", a, { cwd: join(casa, "Trabajo"), encoding: "utf8" }).trim();
const clicEnElPanel = async (e, texto) => {
	const limite = e.ubicar("│ARCHIVOS│").columna + 52;
	for (let i = 0; ; i++) {
		const u = e.ubicar(texto, { indice: i });
		if (!u) throw new Error(`No está "${texto}" en el panel`);
		if (u.columna < limite) return e.clic(u.fila, u.columna, 1200);
	}
};

export async function correr(e, { comprobar }) {
	await e.esperarTexto("pide unir:", 20000);
	e.capturar("1-pedido-al-abrir");
	comprobar("Al abrir, la ventana muestra el pedido de unión de Semana 3", e.contiene("Semana 3 pide unir:", "chat"));

	await e.tecla("esc", 1500);
	e.capturar("2-esc");
	comprobar("Con Esc, el aviso dice que se decide desde la pestaña UNIR", e.contiene("queda esperando", "chat") && e.contiene("pestaña UNIR", "chat"), e.zona("chat").split("\n").filter((l) => l.includes("espera") || l.includes("decíde")).join(" | "));

	await e.clicEn("UNIR");
	await pausa(1500);
	await clicEnElPanel(e, "⧉ proposito-semana-3");
	await pausa(1000);
	await clicEnElPanel(e, "[ Unir a main ]");
	await pausa(2000);
	e.capturar("3-unir-desde-pr");
	comprobar("En UNIR, Unir a main de una rama con pedido abre la ventana del pedido (no la unión suelta)", e.contiene("Semana 3 pide unir:", "chat") && !e.contiene("¿Unir", "chat"), e.zona("chat").split("\n").filter((l) => l.trim()).slice(-12).join(" | "));
	if (e.contiene("Sí, unir", "chat")) await e.clicEn("Cancelar");
	else {
		await e.clicEn("Unir y dar por culminado");
		await e.esperarTexto('Unido: "Semana 3" quedó culminado', 15000);
	}
	await pausa(1500);
	e.capturar("4-unida");
	const p3 = propositoDe("Semana 3");
	comprobar("Desde UNIR, Semana 3 queda unida y su propósito culminado, sin el pedido", p3.estado === "culminado" && !p3.union && git("log", "main", "--format=%s").includes("Semana 3: plan de la semana"), `${p3.estado} · ${JSON.stringify(p3.union ?? null)}`);

	await e.clicEn("UNIR");
	await pausa(1500);
	await clicEnElPanel(e, "Semana 4");
	await e.esperarTexto("Unir a main", 8000);
	await e.clicEn("Unir a main");
	await pausa(2000);
	e.capturar("5-ramas-sin-pedido");
	comprobar("En RAMAS, Unir a main de una rama de propósito sin pedido explica que se une cuando su pestaña lo pide", e.contiene("pide la unión", "chat") && !e.contiene("¿Unir", "chat"), e.zona("chat").split("\n").filter((l) => l.trim()).slice(-8).join(" | "));
	if (e.contiene("Sí, unir", "chat")) await e.clicEn("Cancelar");
	await pausa(500);
	const p4 = propositoDe("Semana 4");
	comprobar("Semana 4 sigue en su rama, sin unir", p4.estado !== "culminado" && git("branch", "--format=%(refname:short)").includes("proposito-semana-4") && !git("log", "main", "--format=%s").includes("Semana 4: plan"), git("branch", "--format=%(refname:short)"));
	comprobar("La carpeta de la rama de Semana 3 se borró", !existsSync(join(casa, "Trabajo", "worktrees", "Semana 3")));
}
