import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { claveDeConversaciones } from "../lib/mudanza.ts";
import { cambioDespuesDe, copiarCarpeta, copiarConversaciones, destinoEnMonolitico, diferenciaDeCopia, enMonolitico, enLaPapeleraAlCerrar, guionDePapelera, motivoParaNoMover, preguntarAPowerShell } from "../lib/mover-a-monolitico.ts";

function armar() {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-mover-"));
	const espacio = join(raiz, "Proyectos");
	mkdirSync(join(espacio, "Monolítico"), { recursive: true });
	const origen = join(raiz, "Escritorio", "Evento de fin de año");
	mkdirSync(join(origen, "Invitados", "Confirmación"), { recursive: true });
	writeFileSync(join(origen, "evento.md"), "Qué es: la reunión\nCuántos: 30 personas\n");
	writeFileSync(join(origen, "Invitados", "Confirmación", "lista ñandú.md"), "Ana\nLuis\n");
	writeFileSync(join(origen, "vacío.txt"), "");
	mkdirSync(join(origen, "carpeta vacía"));
	return { raiz, espacio, origen, destino: join(espacio, "Monolítico", "Evento de fin de año") };
}

const arbol = (carpeta) => {
	const lista = [];
	const recorrer = (rel) => {
		for (const n of readdirSync(join(carpeta, rel), { withFileTypes: true })) {
			const r = join(rel, n.name);
			lista.push(n.isDirectory() ? `${r}/` : `${r}=${readFileSync(join(carpeta, r), "utf8")}`);
			if (n.isDirectory()) recorrer(r);
		}
	};
	recorrer("");
	return lista.sort();
};

test("el destino es la carpeta Monolítico del espacio, con el mismo nombre, y se sabe si una carpeta ya está ahí", () => {
	const { raiz, espacio, origen, destino } = armar();
	try {
		assert.equal(destinoEnMonolitico(origen, espacio), destino);
		assert.equal(destinoEnMonolitico(origen, espacio, "Otro nombre"), join(espacio, "Monolítico", "Otro nombre"));
		assert.equal(enMonolitico(origen, [espacio]), false);
		assert.equal(enMonolitico(destino, [espacio]), true);
		assert.equal(enMonolitico(join(destino, "sub"), [espacio]), true, "más adentro también cuenta");
		assert.equal(enMonolitico(join(espacio, "Monolítico"), [espacio]), false, "la carpeta Monolítico misma no");
		assert.equal(enMonolitico(join(espacio.toUpperCase(), "MONOLÍTICO", "Evento"), [espacio]), true, "sin distinguir mayúsculas");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("copiar deja una copia idéntica, con tildes, carpetas vacías y archivos de solo lectura, y el origen no cambia", () => {
	const { raiz, origen, destino } = armar();
	try {
		mkdirSync(join(origen, ".git", "objects", "ab"), { recursive: true });
		const objeto = join(origen, ".git", "objects", "ab", "cdef");
		writeFileSync(objeto, "contenido de git");
		chmodSync(objeto, 0o444);
		const antes = arbol(origen);
		const r = copiarCarpeta(origen, destino);
		assert.equal(r.archivos, 4);
		assert.deepEqual(arbol(destino), antes, "la copia es igual");
		assert.deepEqual(arbol(origen), antes, "el origen no cambia");
		assert.equal(diferenciaDeCopia(origen, destino), undefined);
		writeFileSync(join(destino, "evento.md"), "otra cosa");
		assert.match(diferenciaDeCopia(origen, destino) ?? "", /evento\.md/, "una diferencia se nombra");
		assert.throws(() => copiarCarpeta(origen, destino), /Ya existe/, "nunca escribe sobre una carpeta que existe");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("no se ofrece mover: con versiones paralelas, con enlaces adentro, si el nombre ya está en Monolítico o si es demasiado grande", async () => {
	const { raiz, espacio, origen, destino } = armar();
	try {
		assert.equal(await motivoParaNoMover(origen, espacio), undefined, "una carpeta común se puede mover");
		mkdirSync(destino);
		assert.match((await motivoParaNoMover(origen, espacio)) ?? "", /ya hay una carpeta/);
		borrar(destino, { carpeta: true });
		assert.match((await motivoParaNoMover(origen, espacio, { tope: 2 })) ?? "", /muy grande/);
		assert.match((await motivoParaNoMover(origen, espacio, { topeBytes: 10 })) ?? "", /muy grande/, "también por tamaño");
		symlinkSync(join(raiz, "Escritorio"), join(origen, "atajo"), "junction");
		assert.match((await motivoParaNoMover(origen, espacio)) ?? "", /enlace/);
		borrar(join(origen, "atajo"));
		mkdirSync(join(origen, "worktrees", "Presupuesto"), { recursive: true });
		writeFileSync(join(origen, "worktrees", "Presupuesto", ".git"), "gitdir: x");
		assert.match((await motivoParaNoMover(origen, espacio)) ?? "", /versiones paralelas/);
		borrar(join(origen, "worktrees"), { carpeta: true });
		const conRama = join(raiz, "Con rama");
		mkdirSync(conRama);
		const git = (...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd: conRama, stdio: "ignore" });
		git("init", "-q", "-b", "main");
		writeFileSync(join(conRama, "a.md"), "a");
		git("add", "-A");
		git("commit", "-q", "-m", "a");
		git("worktree", "add", "-q", join(raiz, "rama-afuera"), "-b", "otra");
		assert.match((await motivoParaNoMover(conRama, espacio)) ?? "", /versiones paralelas/, "también una rama de Git puesta en otra carpeta");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("las conversaciones de la carpeta y de sus subcarpetas se copian al lugar nuevo y las de antes no se tocan", () => {
	const { raiz, origen, destino } = armar();
	try {
		const carpetaPi = join(raiz, "agente");
		const escribir = (cwd, id) => {
			const dir = join(carpetaPi, "sessions", claveDeConversaciones(cwd));
			mkdirSync(dir, { recursive: true });
			const archivo = join(dir, `2026-12-21T10-00-00-000Z_${id}.jsonl`);
			writeFileSync(archivo, `${JSON.stringify({ type: "session", version: 3, id, timestamp: "2026-12-21T10:00:00.000Z", cwd })}\n{"type":"message","id":"a1"}\n`);
			return archivo;
		};
		const vieja = escribir(origen, "uno");
		escribir(join(origen, "Invitados"), "dos");
		escribir(join(raiz, "Escritorio", "Evento de fin de año 2"), "ajena");
		mkdirSync(destino, { recursive: true });
		assert.equal(copiarConversaciones(carpetaPi, origen, destino), 2, "la ajena, con un nombre que empieza igual, no");
		const nueva = join(carpetaPi, "sessions", claveDeConversaciones(destino));
		const archivo = readdirSync(nueva)[0];
		assert.equal(JSON.parse(readFileSync(join(nueva, archivo), "utf8").split("\n")[0]).cwd, destino);
		assert.ok(existsSync(join(carpetaPi, "sessions", claveDeConversaciones(join(destino, "Invitados")))));
		assert.ok(existsSync(vieja), "la de antes sigue en su lugar");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("la carpeta vieja no va a la Papelera si su copia no existe", () => {
	const { raiz, origen } = armar();
	try {
		assert.equal(enLaPapeleraAlCerrar(origen, join(raiz, "no-existe"), new Date()), "se-queda");
		assert.ok(existsSync(join(origen, "evento.md")));
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("la carpeta vieja se queda si algo cambió en ella después de copiarla", { skip: process.platform !== "win32" && "solo en Windows" }, () => {
	const { raiz, origen, destino } = armar();
	const cambioSegunWindows = (copiada) => preguntarAPowerShell(`${guionDePapelera(origen, destino, copiada)}\nif (Cambio) { 'si' } else { 'no' }`, 60000);
	try {
		const copiada = new Date(Date.now() + 60_000);
		copiarCarpeta(origen, destino);
		const luego = new Date(copiada.getTime() + 5000);
		const cambiar = (rel) => {
			mkdirSync(dirname(join(origen, rel)), { recursive: true });
			writeFileSync(join(origen, rel), "nuevo");
			utimesSync(join(origen, rel), luego, luego);
		};
		assert.equal(cambioDespuesDe(origen, copiada), undefined);
		for (const solo of ["0_Memoria/.memoria/engram.db", ".propositos/uno/proposito.json", ".git/index"]) cambiar(solo);
		assert.equal(cambioDespuesDe(origen, copiada), undefined, "lo que nzc-shell reescribe solo no cuenta");
		assert.equal(cambioSegunWindows(copiada), "no");
		cambiar(".git/logs/HEAD");
		assert.equal(cambioDespuesDe(origen, copiada), ".git/logs/HEAD", "un guardado nuevo sí cuenta");
		assert.equal(cambioSegunWindows(copiada), "si");
		utimesSync(join(origen, ".git/logs/HEAD"), copiada, copiada);
		cambiar("Invitados/confirmados.md");
		assert.equal(cambioDespuesDe(origen, copiada), join("Invitados", "confirmados.md"));
		assert.equal(cambioSegunWindows(copiada), "si");
		assert.equal(enLaPapeleraAlCerrar(origen, destino, copiada), "se-queda");
		assert.ok(existsSync(join(origen, "Invitados", "confirmados.md")));
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("la carpeta vieja va a la Papelera cuando nada la usa (solo con NZC_PROBAR_PAPELERA=1: deja una carpeta de prueba en la Papelera)", { skip: process.env.NZC_PROBAR_PAPELERA !== "1" && "pon NZC_PROBAR_PAPELERA=1 para probarla" }, () => {
	const { raiz, origen, destino } = armar();
	try {
		copiarCarpeta(origen, destino);
		assert.equal(enLaPapeleraAlCerrar(origen, destino, new Date()), "papelera");
		assert.ok(!existsSync(origen), "ya no está en su lugar");
		assert.ok(existsSync(join(destino, "evento.md")), "la copia sigue");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});
