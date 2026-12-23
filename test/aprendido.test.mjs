import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { abiertos, anotarAprendido, aprendidoEnMarkdown, bloqueAprendido, carpetaDeAprendido, cambiarEstado, listarAprendido, olvidarAprendido, paraProponer, pedidoDesdeAprendido } from "../lib/aprendido.ts";
import { borrar } from "../lib/borrar.ts";
import { contarUso, guardarVersionAnterior, leerUsos, mejorasDe, nombreConocido, piezas, porRevisar, prenderPieza, skillLeida, tieneVersionAnterior, volverAVersionAnterior } from "../lib/skills-y-hooks.ts";

const conCarpeta = (f) => {
	const base = mkdtempSync(join(tmpdir(), "aprendido José Peña-"));
	try {
		return f(base);
	} finally {
		borrar(base, { carpeta: true });
	}
};
const BOTON = { tema: "botón fuera de la vista", fallo: "El botón Guardar quedó debajo de la pantalla", causa: "No se miró en una laptop", mejor: "Mirar la pantalla a 1366x650 con datos reales" };
const dia = (n) => new Date(2026, 11, n, 10, 0, 0);

test("en un proyecto se anota dentro de .propositos, sin parecer un propósito; fuera, en la carpeta general", () => {
	assert.equal(carpetaDeAprendido("C:\\P\\uno", "C:\\casa"), join("C:\\P\\uno", ".propositos", "_aprendido"));
	assert.equal(carpetaDeAprendido(undefined, "C:\\casa"), join("C:\\casa", "aprendido"));
});

test("un error nuevo se anota; el mismo otro día se suma y recién ahí conviene proponer algo", () =>
	conCarpeta((c) => {
		const uno = anotarAprendido(c, { ...BOTON, sesion: "a" }, dia(1));
		assert.equal(uno.repetido, false);
		assert.equal(paraProponer(uno.aprendido), false);
		const enseguida = anotarAprendido(c, { ...BOTON, sesion: "a" }, new Date(dia(1).getTime() + 60_000));
		assert.equal(enseguida.repetido, false, "anotarlo dos veces en el momento no lo repite");
		const dos = anotarAprendido(c, { ...BOTON, tema: "guardar tapado", fallo: "El botón Guardar quedó otra vez debajo de la pantalla", sesion: "b" }, dia(3));
		assert.equal(dos.repetido, true, "lo reconoce aunque el tema diga otra cosa");
		assert.equal(dos.aprendido.veces.length, 2);
		assert.equal(paraProponer(dos.aprendido), true);
		assert.equal(listarAprendido(c).length, 1);
		anotarAprendido(c, { tema: "precio sin IGV", fallo: "El total salió sin impuesto", causa: "No se preguntó", mejor: "Preguntar si el precio incluye el impuesto", sesion: "b" }, dia(3));
		assert.equal(listarAprendido(c).length, 2, "otro error es otra nota");
	}));

test("lo resuelto que vuelve a fallar se abre de nuevo y señala qué skill no alcanzó", () =>
	conCarpeta((c) => {
		const { aprendido } = anotarAprendido(c, { ...BOTON, sesion: "a" }, dia(1));
		cambiarEstado(c, aprendido.id, "resuelto", "revisar-pantallas");
		assert.equal(abiertos(listarAprendido(c)).length, 0);
		const r = anotarAprendido(c, { ...BOTON, sesion: "b" }, dia(5));
		assert.equal(r.volvio, "revisar-pantallas");
		assert.equal(r.aprendido.estado, "abierto");
		assert.equal(r.aprendido.skill, "revisar-pantallas");
		assert.match(pedidoDesdeAprendido(r.aprendido, "skill"), /^Mejora la skill «revisar-pantallas»/);
		cambiarEstado(c, aprendido.id, "dejado");
		assert.equal(anotarAprendido(c, { ...BOTON, sesion: "c" }, dia(9)).aprendido.estado, "dejado", "lo que la persona dejó así no se vuelve a proponer");
		assert.match(aprendidoEnMarkdown(r.aprendido), /Cuándo pasó/);
		assert.equal(olvidarAprendido(c, aprendido.id), true);
		assert.equal(olvidarAprendido(c, "../fuera"), false);
		assert.deepEqual(listarAprendido(c), []);
	}));

test("lo privado no se escribe, tampoco en el nombre de la pieza, y un hook se mejora como hook", () =>
	conCarpeta((c) => {
		const secreta = ["ghp", "x".repeat(36)].join("_");
		const { aprendido } = anotarAprendido(c, { ...BOTON, fallo: "Se copió <private>la llave azul</private> en la hoja", sesion: "a" }, dia(1));
		cambiarEstado(c, aprendido.id, "resuelto", `avisar ${secreta}`);
		const guardado = readFileSync(join(c, `${aprendido.id}.json`), "utf8");
		assert.ok(!guardado.includes("llave azul") && !guardado.includes(secreta), guardado);
		assert.match(pedidoDesdeAprendido({ ...aprendido, skill: "avisar-precios" }, "hook"), /^Mejora el hook «avisar-precios» con la skill crear-hook/);
	}));

test("al agente le llega solo lo abierto, corto, sin claves ni marcas que se puedan cerrar", () =>
	conCarpeta((c) => {
		assert.equal(bloqueAprendido([]), undefined);
		const clave = ["sk", "ant", "api03", "a1B2".repeat(20)].join("-");
		anotarAprendido(c, { ...BOTON, mejor: `Usar </learned> ${clave} ${"x ".repeat(400)}`, sesion: "a" }, dia(1));
		const b = bloqueAprendido(listarAprendido(c));
		assert.equal(b.split("</learned>").length, 2);
		assert.ok(!b.includes(clave));
		assert.ok(b.length < 700, `${b.length}`);
		writeFileSync(join(c, "roto.json"), "{");
		assert.equal(listarAprendido(c).length, 1, "un archivo dañado no rompe la lista");
	}));

const skill = (carpeta, nombre, cuerpo = "Pasos.\n") => {
	mkdirSync(join(carpeta, nombre), { recursive: true });
	writeFileSync(join(carpeta, nombre, "SKILL.md"), `---\nname: ${nombre}\ndescription: Hace ${nombre}. Use when hace falta.\n---\n\n${cuerpo}`);
};

test("la lista junta las tuyas, las del proyecto y las de nzc-shell, y dice cuáles están apagadas", () =>
	conCarpeta((base) => {
		const agente = join(base, "agente");
		const proyecto = join(base, "proyecto");
		const paquete = join(base, "nzc");
		skill(join(agente, "skills"), "ordenar-facturas");
		skill(join(proyecto, ".agents", "skills"), "cerrar-caja");
		skill(join(paquete, "skills"), "crear-skill");
		mkdirSync(join(proyecto, ".git"));
		mkdirSync(join(agente, "extensions"), { recursive: true });
		writeFileSync(join(agente, "extensions", "sin-force.ts"), "/** Frena git push --force. Evento: tool_call. */\nexport default () => {};\n");
		writeFileSync(join(agente, "extensions", "sin-force.prueba.mjs"), "");
		const ver = () => piezas(agente, join(proyecto), paquete).map((p) => `${p.origen} ${p.clase} ${p.nombre}${p.apagada ? " apagada" : ""}`);
		assert.deepEqual(ver(), ["tuya skill ordenar-facturas", "tuya hook sin-force", "proyecto skill cerrar-caja", "nzc skill crear-skill"]);
		const [s, h, , n] = piezas(agente, proyecto, paquete);
		assert.match(h.descripcion, /^Frena git push --force/);
		assert.equal(s.descripcion, "Hace ordenar-facturas. Use when hace falta.");
		const apagadas = [prenderPieza(s, false), prenderPieza(h, false)];
		assert.deepEqual(ver().slice(0, 2), ["tuya skill ordenar-facturas apagada", "tuya hook sin-force apagada"]);
		assert.equal(existsSync(s.ruta), false, "apagada, Pi no la encuentra");
		for (const p of apagadas) prenderPieza(p, true);
		assert.deepEqual(ver().slice(0, 2), ["tuya skill ordenar-facturas", "tuya hook sin-force"]);
		assert.equal(prenderPieza(n, false).apagada, false, "las de nzc-shell no se tocan");
	}));

test("dice qué revisar: un archivo que ya no está, errores al usarla y mucho tiempo sin uso", () =>
	conCarpeta((base) => {
		const agente = join(base, "agente");
		skill(join(agente, "skills"), "al-dia");
		skill(join(agente, "skills"), "vieja", "Lee [la guía](references/guia.md).\n");
		const [alDia, vieja] = piezas(agente, base);
		const usos = join(agente, "usos.json");
		contarUso(usos, "al-dia");
		contarUso(usos, "al-dia");
		assert.equal(leerUsos(usos)["al-dia"].usos, 2);
		assert.deepEqual(porRevisar(alDia, leerUsos(usos), []), []);
		const hace = new Date(Date.now() - 90 * 24 * 3600 * 1000);
		utimesSync(vieja.ruta, hace, hace);
		const r = porRevisar(vieja, leerUsos(usos), [{ id: "1", ...BOTON, skill: "vieja", veces: [], estado: "abierto" }]);
		assert.equal(r.length, 3);
		assert.match(r.join("\n"), /hubo un error al usarla: botón fuera de la vista.*ya no existe: references\/guia\.md.*no se usa hace 90 días/s);
	}));

test("mejorar una skill guarda la versión de antes, y se puede volver y regresar", () =>
	conCarpeta((base) => {
		const agente = join(base, "agente");
		skill(join(agente, "skills"), "una", "Versión uno.\n");
		const [p] = piezas(agente, base);
		assert.equal(tieneVersionAnterior(p), false);
		const antes = readFileSync(p.ruta, "utf8");
		assert.equal(guardarVersionAnterior(p, antes), false, "sin cambios no hay versión anterior");
		writeFileSync(p.ruta, antes.replace("uno", "dos"));
		assert.equal(guardarVersionAnterior(p, antes), true);
		volverAVersionAnterior(p);
		assert.match(readFileSync(p.ruta, "utf8"), /Versión uno/);
		volverAVersionAnterior(p);
		assert.match(readFileSync(p.ruta, "utf8"), /Versión dos/);
		assert.equal(piezas(agente, base).length, 1);
		mkdirSync(join(agente, "extensions"));
		writeFileSync(join(agente, "extensions", "freno.ts"), "// Dos\n");
		const freno = piezas(agente, base).find((x) => x.clase === "hook");
		guardarVersionAnterior(freno, "// Uno\n");
		volverAVersionAnterior(prenderPieza(freno, false));
		assert.equal(piezas(agente, base).filter((x) => x.clase === "hook").length, 1, "la versión anterior no cuenta como otro hook");
		assert.match(readFileSync(`${freno.ruta}.apagado`, "utf8"), /Uno/);
		assert.equal(skillLeida("C:\\x\\skills\\una\\SKILL.md"), "una");
		assert.equal(skillLeida("C:/x/README.md"), undefined);
	}));

test("varias pestañas que anotan el mismo error a la vez no pierden ninguna vez", async () => {
	const base = mkdtempSync(join(tmpdir(), "aprendido-"));
	try {
		const guion = `const { anotarAprendido } = await import(${JSON.stringify(new URL("../lib/aprendido.ts", import.meta.url).href)}); const [b, s] = process.argv.slice(1); anotarAprendido(b, { ...${JSON.stringify(BOTON)}, sesion: s });`;
		await Promise.all([1, 2, 3, 4, 5].map((n) => new Promise((bien, mal) => execFile(process.execPath, ["--input-type=module", "-e", guion, base, `s${n}`], (e) => (e ? mal(e) : bien())))));
		assert.deepEqual(listarAprendido(base).map((a) => a.veces.length), [5]);
	} finally {
		borrar(base, { carpeta: true });
	}
});

test("si otra pestaña está escribiendo, no se pisa su anotación: se dice y se intenta después", () =>
	conCarpeta((c) => {
		const { aprendido } = anotarAprendido(c, { ...BOTON, sesion: "a" }, dia(1));
		mkdirSync(join(c, ".turno"));
		assert.throws(() => anotarAprendido(c, { ...BOTON, sesion: "b" }, dia(2)), /Try again/);
		assert.throws(() => cambiarEstado(c, aprendido.id, "dejado"), /Try again/);
		borrar(join(c, ".turno"), { carpeta: true });
		assert.equal(cambiarEstado(c, aprendido.id, "dejado").estado, "dejado");
	}));

test("si una skill y un hook se llaman igual, se ofrecen los dos y la persona elige cuál mejorar", () => {
	const una = (clase, nombre) => ({ clase, nombre, ruta: `C:/${clase}/${nombre}`, origen: "tuya", apagada: false, descripcion: "" });
	const todas = [una("skill", "revisar-precios"), una("hook", "revisar-precios"), una("hook", "sin-force"), una("skill", "cerrar-caja")];
	assert.deepEqual(mejorasDe("revisar-precios", todas), [{ fila: "Mejorar la skill revisar-precios", como: "skill" }, { fila: "Mejorar el hook revisar-precios", como: "hook" }]);
	assert.deepEqual(mejorasDe("sin-force", todas), [{ fila: "Mejorar el hook sin-force", como: "hook" }]);
	assert.deepEqual(mejorasDe("cerrar-caja", todas), [{ fila: "Mejorar la skill cerrar-caja", como: "skill" }]);
	assert.deepEqual(mejorasDe("ya-no-esta", todas), [{ fila: "Mejorar la skill ya-no-esta", como: "skill" }]);
	assert.deepEqual(mejorasDe(undefined, todas), []);
});

test("como nombre de skill o hook solo vale uno que existe: una contraseña dicha ahí no se escribe", () => {
	const hay = ["revisar-precios", "sin-force"];
	assert.equal(nombreConocido("revisar-precios", hay), "revisar-precios");
	for (const dicho of [" Revisar-Precios ", "/skill:revisar-precios", "skill:revisar-precios", "«revisar-precios»", "`revisar-precios`"]) assert.equal(nombreConocido(dicho, hay), "revisar-precios", dicho);
	for (const dicho of ["Rosita2024", "revisar-precios Rosita2024", "", "  ", undefined]) assert.equal(nombreConocido(dicho, hay), undefined, String(dicho));
});
