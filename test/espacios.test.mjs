import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { etiquetaDelProyecto, MODULAR, MONOLITICO, opcionesDeEspacio, parteValida, siguienteCodigo } from "../lib/espacios-lista.ts";

const ESPACIOS = pathToFileURL(join(import.meta.dirname, "..", "lib", "espacios-lista.ts")).href;
const CONEXIONES = pathToFileURL(join(import.meta.dirname, "..", "lib", "conexiones.ts")).href;

function conCasa(casa, codigo) {
	const guion = `const E = await import(${JSON.stringify(ESPACIOS)}); const K = await import(${JSON.stringify(CONEXIONES)}); ${codigo}`;
	return execFileSync(process.execPath, ["--input-type=module", "-e", guion], { env: { ...process.env, USERPROFILE: casa, HOME: casa }, encoding: "utf8" }).trim();
}

test("el código del mes no se repite entre espacios", () => {
	const base = mkdtempSync(join(tmpdir(), "codigo-"));
	try {
		const a = join(base, "A");
		const b = join(base, "B");
		mkdirSync(join(a, "26_03_N01 Uno"), { recursive: true });
		mkdirSync(join(b, "26_03_N04 Dos"), { recursive: true });
		mkdirSync(join(b, "26_02_N09 Otro mes"), { recursive: true });
		assert.equal(siguienteCodigo([a, b], new Date(2026, 2, 10)), "26_03_N05");
		assert.equal(siguienteCodigo([join(base, "no-existe")], new Date(2026, 2, 10)), "26_03_N01");
	} finally {
		borrar(base, { carpeta: true });
	}
});

test("el nombre de la primera parte: cualquiera que sirva como carpeta, salvo la carpeta común", () => {
	assert.equal(parteValida("1 Principal"), true);
	assert.equal(parteValida("2 Marco teórico"), true);
	assert.equal(parteValida(""), false);
	assert.equal(parteValida("a/b"), false);
	assert.equal(parteValida("¿Qué?"), false);
	assert.equal(parteValida("0_Memoria"), false);
});

test("los espacios: una lista que suma espacios sin repetir", () => {
	const casa = mkdtempSync(join(tmpdir(), "casa-"));
	try {
		const archivo = join(casa, ".organizacion-agentica", "espacios.json");
		mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
		const a = join(casa, "Proyectos");
		const b = join(casa, "Otros");
		conCasa(casa, `(await import("node:fs")).writeFileSync(${JSON.stringify(archivo)}, JSON.stringify({ proyectos: [${JSON.stringify(a)}] }))`);
		assert.deepEqual(JSON.parse(conCasa(casa, "console.log(JSON.stringify(E.espaciosDeProyectos()))")), [a]);
		conCasa(casa, `E.agregarEspacio(${JSON.stringify(b)}); E.agregarEspacio(${JSON.stringify(b)})`);
		assert.deepEqual(JSON.parse(conCasa(casa, "console.log(JSON.stringify(E.espaciosDeProyectos()))")), [a, b]);
		const guardado = JSON.parse(readFileSync(archivo, "utf8"));
		assert.deepEqual(guardado.proyectos, [a, b]);
		assert.deepEqual(Object.keys(guardado), ["proyectos"], "solo se escribe la lista");
		assert.ok(existsSync(b), "el espacio nuevo se crea");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("fuera de los proyectos, las conexiones son las generales del equipo", () => {
	const casa = mkdtempSync(join(tmpdir(), "casa-"));
	try {
		const otra = join(casa, "otra");
		mkdirSync(otra, { recursive: true });
		const l = JSON.parse(conCasa(casa, `console.log(JSON.stringify(K.lugarDe(${JSON.stringify(otra)})))`));
		assert.equal(l.tipo, "general");
		assert.equal(l.carpeta, join(casa, ".organizacion-agentica", "general", "0_Memoria", "conexiones"));
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("la primera conexión general crea el nivel general con su Git y la guarda", () => {
	const casa = mkdtempSync(join(tmpdir(), "casa-"));
	try {
		const otra = join(casa, "otra");
		mkdirSync(otra, { recursive: true });
		const datos = { nombre: "Herramienta general", descripcion: "Prueba.", via: "api", permiso: "lectura", claves: ["PRUEBA_API_KEY"], prueba: { tipo: "http", url: "https://ejemplo.invalid/", clave: "PRUEBA_API_KEY", esquema: "Bearer" } };
		const guardado = conCasa(casa, `const r = await K.crearConexion(K.lugarDe(${JSON.stringify(otra)}), ${JSON.stringify(datos)}); console.log(r.guardado)`);
		assert.equal(guardado, "guardado");
		const comun = join(casa, ".organizacion-agentica", "general", "0_Memoria");
		assert.ok(existsSync(join(comun, ".git")), "el nivel general tiene su Git");
		assert.ok(existsSync(join(comun, "conexiones", "herramienta-general", "conexion.json")));
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("arriba de ARCHIVOS va el nombre del proyecto solo cuando se trabaja en una de sus partes", () => {
	const proyecto = join("E:", "Proyectos", "26_11_N01 Ejemplo");
	const destino = { tipo: "proyecto", carpeta: proyecto, proyecto: "26_11_N01 Ejemplo" };
	assert.equal(etiquetaDelProyecto(join(proyecto, "1 Principal"), destino), "26_11_N01 Ejemplo");
	assert.equal(etiquetaDelProyecto(join(proyecto, "0_Memoria"), destino), "26_11_N01 Ejemplo");
	assert.equal(etiquetaDelProyecto(proyecto, destino), undefined);
	assert.equal(etiquetaDelProyecto(join("E:", "otra"), { tipo: "general" }), undefined);
});

test("la variable OA_DISCOS fija los discos que se ofrecen para los proyectos (el ensayo no ofrece los reales)", () => {
	const casa = mkdtempSync(join(tmpdir(), "discos-"));
	try {
		const ESPACIOS_TS = ESPACIOS;
		const guion = `const E = await import(${JSON.stringify(ESPACIOS_TS)}); console.log(JSON.stringify(E.discosDelEquipo()));`;
		const env = { ...process.env, USERPROFILE: casa, HOME: casa, OA_DISCOS: casa };
		const discos = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "--no-warnings", "-e", guion], { env, encoding: "utf8" }).trim());
		assert.deepEqual(discos, [`${casa}\\`]);
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("ocultar un proyecto solo lo anota en espacios.json: su carpeta no se toca y se puede volver a mostrar", () => {
	const casa = mkdtempSync(join(tmpdir(), "ocultos-"));
	try {
		const carpeta = join(casa, "Proyectos", "26_12_N01 Tesis");
		mkdirSync(carpeta, { recursive: true });
		const salida = conCasa(casa, `
			E.agregarEspacio(${JSON.stringify(join(casa, "Proyectos"))});
			E.ocultarProyecto(${JSON.stringify(carpeta)}, true);
			E.ocultarProyecto(${JSON.stringify(carpeta)}, true);
			const antes = [E.estaOculto(${JSON.stringify(carpeta.toUpperCase())}), E.vistaDeProyectos().ocultos.length, E.espaciosDeProyectos().length];
			E.ocultarProyecto(${JSON.stringify(carpeta)}, false);
			console.log(JSON.stringify([...antes, E.estaOculto(${JSON.stringify(carpeta)})]));`);
		assert.deepEqual(JSON.parse(salida), [true, 1, 1, false]);
		assert.ok(existsSync(carpeta), "la carpeta sigue");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("un proyecto fuera de la carpeta elegida no va en PROYECTOS hasta que la persona lo muestra; sin carpeta elegida, van todos", () => {
	const casa = mkdtempSync(join(tmpdir(), "fuera-"));
	try {
		const fuera = JSON.stringify(join(casa, "Suelto"));
		const parecida = JSON.stringify(join(casa, "Proyectos viejos", "Uno"));
		const adentro = JSON.stringify(join(casa, "Proyectos", "Monolítico", "Evento"));
		const salida = conCasa(casa, `
			const r = [E.estaOculto(${fuera})];
			E.agregarEspacio(${JSON.stringify(join(casa, "Proyectos"))});
			r.push(E.estaOculto(${fuera}), E.estaOculto(${parecida}), E.estaOculto(${adentro}));
			E.ocultarProyecto(${fuera}, false);
			r.push(E.estaOculto(${fuera}));
			E.ocultarProyecto(${fuera}, true);
			r.push(E.estaOculto(${fuera}), Object.keys(E.leerEspacios()).join());
			console.log(JSON.stringify(r));`);
		assert.deepEqual(JSON.parse(salida), [false, true, true, false, false, true, "proyectos,ocultos"]);
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("a una carpeta de proyectos elegida antes le crea Monolítico y Modular, sin tocar lo que tiene; una que no está, no la crea", () => {
	const casa = mkdtempSync(join(tmpdir(), "divisiones-"));
	try {
		const espacio = join(casa, "Proyectos");
		const ausente = join(casa, "Disco desconectado");
		mkdirSync(join(espacio, "Práctica"), { recursive: true });
		mkdirSync(join(casa, ".organizacion-agentica"));
		writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [ausente, espacio] }));
		conCasa(casa, "E.asegurarDivisiones(); E.asegurarDivisiones();");
		assert.deepEqual(readdirSync(espacio).sort(), [MODULAR, MONOLITICO, "Práctica"].sort());
		assert.equal(existsSync(ausente), false);
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("la carpeta de proyectos sugiere primero la carpeta Proyectos donde ya está la carpeta abierta", () => {
	assert.deepEqual(opcionesDeEspacio("C:\\Users\\ana\\Proyectos\\Evento", ["C:\\", "D:\\"]), ["C:\\Users\\ana\\Proyectos", "C:\\Proyectos", "D:\\Proyectos"]);
	assert.deepEqual(opcionesDeEspacio("D:\\proyectos\\Evento", ["C:\\", "D:\\"]), ["D:\\proyectos", "C:\\Proyectos"], "sin repetir la del disco");
	assert.deepEqual(opcionesDeEspacio("C:\\Users\\ana\\Evento", ["C:\\"]), ["C:\\Proyectos"], "si no está dentro de una carpeta Proyectos, solo las de cada disco");
	assert.deepEqual(opcionesDeEspacio("C:\\Users\\ana\\Proyectos\\Monolítico\\Evento", ["C:\\"]), ["C:\\Users\\ana\\Proyectos", "C:\\Proyectos"], "desde Monolítico, la carpeta Proyectos que la contiene");
	assert.deepEqual(opcionesDeEspacio("C:\\Users\\ana\\Proyectos\\Modular\\26_12_N01 Evento\\Logística", ["C:\\"]), ["C:\\Users\\ana\\Proyectos", "C:\\Proyectos"], "desde una parte de un modular, también");
});

test("cada espacio de proyectos se divide en Monolítico y Modular, que se crean al sumarlo y no son proyectos", () => {
	const casa = mkdtempSync(join(tmpdir(), "subcarpetas-"));
	try {
		const espacio = join(casa, "Mis Proyectos de diseño");
		const salida = conCasa(casa, `
			const fs = await import("node:fs");
			E.agregarEspacio(${JSON.stringify(espacio)});
			fs.writeFileSync(${JSON.stringify(join(espacio, "Modular", "nota.txt"))}, "se queda");
			E.agregarEspacio(${JSON.stringify(espacio)});
			console.log(JSON.stringify([
				E.esCarpetaProtegida(${JSON.stringify(join(espacio, "Monolítico"))}),
				E.esCarpetaProtegida(${JSON.stringify(join(espacio, "Modular"))}),
				E.esCarpetaProtegida(${JSON.stringify(join(espacio, "Monolítico", "Evento"))}),
				E.espaciosDeProyectos().length,
			]));`);
		assert.ok(existsSync(join(espacio, "Monolítico")), "Monolítico existe, con su tilde");
		assert.ok(existsSync(join(espacio, "Modular")), "Modular existe");
		assert.equal(readFileSync(join(espacio, "Modular", "nota.txt"), "utf8"), "se queda", "sumarlo otra vez no toca lo que ya tiene");
		assert.deepEqual(JSON.parse(salida), [true, true, false, 1], "las dos subcarpetas no pueden ser proyectos; lo de adentro sí; el espacio no se repite");
		assert.equal(MONOLITICO, "Monolítico");
		assert.equal(MODULAR, "Modular");
	} finally {
		borrar(casa, { carpeta: true });
	}
});
