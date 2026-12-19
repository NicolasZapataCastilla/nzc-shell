import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compararFotos, describirDiferencias, tomarFoto } from "../config/instalacion/foto.mjs";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const PLAN = join(RAIZ, "config", "instalacion", "plan.ps1");
const INSTALAR = join(RAIZ, "instalar.ps1");
const SISTEMA = join(process.env.SystemRoot ?? "C:\\Windows", "System32");
const POWERSHELL = join(SISTEMA, "WindowsPowerShell", "v1.0", "powershell.exe");
const enWindows = process.platform === "win32";
const BAJADAS = JSON.parse(readFileSync(join(RAIZ, "config", "instalacion", "bajadas.json"), "utf8")).bajadas;

function carpetaDePrueba(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-plan-"));
	t.after(() => borrarCarpeta(c, { reintentos: 5 }));
	return c;
}

function conPath(path) {
	const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== "path"));
	return { ...env, Path: path };
}

function conPlan(codigo, env = process.env) {
	const r = spawnSync(POWERSHELL, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); . '${PLAN.replaceAll("'", "''")}'; ${codigo}`], { encoding: "utf8", env });
	assert.equal(r.status, 0, r.stderr);
	return r.stdout;
}

const EXTRAS = JSON.parse(readFileSync(join(RAIZ, "config", "instalacion", "bajadas.json"), "utf8")).extras;

function textoDelPlan({ extras = [], instalados = [], navegador = "", terminal = true, revisar = false, libre } = {}) {
	const lista = (ids) => (ids.length ? `@(${ids.map((i) => `'${i}'`).join(", ")})` : "@()");
	const conLibre = libre === undefined ? "" : ` -Libre ([pscustomobject]@{ Disco = 'C:\\'; Megas = ${libre} })`;
	return conPlan(`Armar-Plan -Version '9.9.9' -Carpeta 'C:\\Prueba\\nzc-shell' -Git @{ Version = '2.47.1'; Bash = 'C:\\Git\\bin\\bash.exe' } -Extras ${lista(extras)} -Instalados ${lista(instalados)} -Navegador '${navegador}' -ConTerminal:${terminal ? "$true" : "$false"}${conLibre}${revisar ? " -Revisar" : ""}`);
}

function necesarios(piezas) {
	return Math.ceil(piezas.reduce((s, b) => s + b.disco, 0) + Math.max(...piezas.map((b) => b.megas)));
}

const nombreDe = (id) => new RegExp(BAJADAS.find((b) => b.id === id).nombre.replaceAll(".", "\\.").replaceAll("(", "\\("));

function megas(casos) {
	return Math.round(BAJADAS.filter((b) => casos.includes(b.cuando)).reduce((s, b) => s + b.megas, 0));
}

function lineaDe(plan, b) {
	const linea = plan.split(/\r?\n/).find((l) => l.startsWith(`  ${b.nombre}  `));
	assert.ok(linea, `falta ${b.nombre}`);
	assert.ok(linea.includes(b.para), `${b.nombre}: para qué`);
	assert.ok(linea.includes(`${Math.max(1, Math.round(b.megas))} MB`), `${b.nombre}: tamaño`);
	assert.ok(linea.includes(b.lugar ?? `${b.destino.replace("{version}", "9.9.9")}\\`), `${b.nombre}: dónde queda`);
	return linea;
}

test("cada bajada tiene su para qué en una línea corta, su tamaño y su lugar, sin repetirse; cada extra tiene su pregunta y sus piezas", () => {
	assert.equal(new Set(BAJADAS.map((b) => b.id)).size, BAJADAS.length);
	const extras = EXTRAS.map((e) => e.id);
	assert.deepEqual(extras, ["claude", "navegador", "revision", "dictado"]);
	for (const b of BAJADAS) {
		assert.ok(b.nombre && (b.destino || b.lugar), b.id);
		assert.ok(b.para && !b.para.includes("\n") && b.para.length <= 80, `${b.id}: para qué en una línea de hasta 80 letras`);
		assert.ok(b.megas > 0, b.id);
		assert.ok(b.disco > 0, `${b.id}: lo que ocupa instalada`);
		assert.ok(["siempre", "instalar-chrome", "sin-chrome", "sin-terminal", ...extras].includes(b.cuando), b.id);
	}
	for (const e of EXTRAS) {
		assert.ok(e.nombre && e.pregunta && !e.pregunta.includes("\n"), e.id);
		assert.ok(BAJADAS.some((b) => b.cuando === e.id && b.destino), `${e.id}: alguna pieza con carpeta`);
	}
	assert.deepEqual(BAJADAS.filter((b) => b.cuando === "siempre").map((b) => b.id), ["node", "pi", "web", "busqueda", "memoriam"], "el núcleo");
});

test("el plan del núcleo solo lista lo que baja, para qué, cuánto pesa, dónde queda y qué cambia fuera, sin Chrome", { skip: !enWindows }, () => {
	const plan = textoDelPlan();
	assert.match(plan, /nzc-shell 9\.9\.9/);
	assert.match(plan, new RegExp(`El núcleo, unos ${megas(["siempre"])} MB, todo dentro de C:\\\\Prueba\\\\nzc-shell:`));
	for (const b of BAJADAS.filter((x) => x.cuando === "siempre")) lineaDe(plan, b);
	for (const b of BAJADAS.filter((x) => x.cuando !== "siempre")) assert.ok(!plan.includes(`  ${b.nombre} `), `sin ${b.nombre}`);
	assert.match(plan, /Extras: ninguno elegido; se suman cuando quieras volviendo a correr el instalador/);
	assert.match(plan, new RegExp(`En total baja unos ${megas(["siempre"])} MB\\. Cada bajada se comprueba con su huella antes de usarla\\.`));
	assert.match(plan, /Git 2\.47\.1, con su bash: está/);
	assert.doesNotMatch(plan, /Google Chrome/, "sin el navegador, Chrome no se nombra");
	assert.match(plan, /PATH de tu usuario/);
	assert.match(plan, /perfil aparte de nzc-shell en Windows Terminal/);
	assert.match(plan, /tus programas y sus versiones \(Git, Node\.js y Claude Code\)/);
	assert.match(plan, /Sin telemetría/);
});

test("el plan con todos los extras y Chrome los lista aparte, con su peso, y suma lo que cambia fuera", { skip: !enWindows }, () => {
	const plan = textoDelPlan({ extras: ["claude", "navegador", "revision", "dictado"], navegador: "equipo" });
	const extras = ["claude", "navegador", "revision", "dictado"];
	assert.match(plan, new RegExp(`Extras elegidos, unos ${megas(extras)} MB:`));
	for (const b of BAJADAS.filter((x) => extras.includes(x.cuando))) lineaDe(plan, b);
	assert.match(plan, new RegExp(`En total baja unos ${megas(["siempre", ...extras])} MB`));
	assert.match(plan, /Google Chrome: está/);
	assert.doesNotMatch(plan, nombreDe("chrome"));
	assert.match(plan, /Handy 0\.10\.0 y su modelo.*722 MB/);
	assert.match(plan, /\* una regla del cortafuegos/);
	assert.match(plan, /tus programas y sus versiones \(Git, Node\.js, Claude Code y Chrome\)/);
});

test("el plan sin Chrome ni Windows Terminal suma Chrome for Testing al navegador, y el Windows Terminal portátil y su letra al núcleo", { skip: !enWindows }, () => {
	const plan = textoDelPlan({ extras: ["navegador"], navegador: "pruebas", terminal: false });
	for (const id of ["chrome", "terminal", "letra", "navegador"]) lineaDe(plan, BAJADAS.find((b) => b.id === id));
	assert.match(plan, new RegExp(`El núcleo, unos ${megas(["siempre", "sin-terminal"])} MB`));
	assert.match(plan, new RegExp(`Extras elegidos, unos ${megas(["navegador", "sin-chrome"])} MB:`));
	assert.match(plan, /Google Chrome: no está; en su lugar baja Chrome for Testing/);
	assert.match(plan, /Windows Terminal: no está/);
	assert.doesNotMatch(plan, /perfil aparte/, "sin Windows Terminal del equipo no se le suma un perfil");
	assert.doesNotMatch(plan, /instalado en el equipo/);
});

test("el plan que instala Google Chrome lo lista en el equipo y lo dice entre lo que cambia fuera", { skip: !enWindows }, () => {
	const plan = textoDelPlan({ extras: ["navegador"], navegador: "instalar" });
	const linea = plan.split(/\r?\n/).find((l) => l.startsWith("  Google Chrome  "));
	assert.ok(linea, "Google Chrome entre lo que baja");
	assert.match(linea, /169 MB\s+el equipo/);
	assert.match(plan, /Google Chrome: no está; se instala con el instalador oficial de Google/);
	assert.match(plan, /dentro de esa carpeta salvo Google Chrome/);
	assert.match(plan, /huella antes de usarla; Google Chrome, con la firma de Google LLC\./);
	assert.match(plan, /\* Google Chrome, instalado en el equipo como un programa más/);
	assert.doesNotMatch(plan, nombreDe("chrome"));
	assert.match(plan, new RegExp(`En total baja unos ${megas(["siempre", "navegador", "instalar-chrome"])} MB`));
	assert.match(plan, /tus programas y sus versiones \(Git, Node\.js y Claude Code\)/);
});

test("lo ya instalado se nombra, se mantiene y no suma a lo que baja", { skip: !enWindows }, () => {
	const plan = textoDelPlan({ extras: ["revision"], instalados: ["claude", "dictado"] });
	assert.match(plan, /Ya instalados, se mantienen: la suscripción de Claude y el dictado\./);
	assert.doesNotMatch(plan, nombreDe("claude"));
	assert.doesNotMatch(plan, /Handy/);
	assert.match(plan, new RegExp(`En total baja unos ${megas(["siempre", "revision"])} MB`));
});

test("el modo que solo revisa muestra los extras con lo que cambiaría fuera si se eligen, sin total", { skip: !enWindows }, () => {
	const plan = textoDelPlan({ revisar: true, navegador: "instalar" });
	assert.match(plan, /Extras, cada uno con su pregunta al instalar \(s o n\):/);
	for (const b of BAJADAS.filter((x) => ["claude", "navegador", "revision", "dictado", "instalar-chrome"].includes(x.cuando))) lineaDe(plan, b);
	assert.match(plan, /Google Chrome: no está; si eliges el navegador del agente, se ofrece instalarlo/);
	assert.match(plan, /\* si eliges el navegador del agente: Google Chrome, instalado en el equipo/);
	assert.match(plan, /\* si eliges el dictado: una regla del cortafuegos/);
	assert.doesNotMatch(plan, /En total baja/);
	assert.doesNotMatch(plan, /Extras: ninguno elegido/);
});

test("el plan dice el espacio que necesita (lo que ocupa cada pieza más la bajada más grande) y cuánto hay; si no alcanza, cuánto falta", { skip: !enWindows }, () => {
	const nucleo = BAJADAS.filter((b) => b.cuando === "siempre");
	const n = necesarios(nucleo);
	assert.match(textoDelPlan({ libre: 50000 }), new RegExp(`Espacio: necesita unos ${n} MB libres en C:\\\\ \\(hay 50000 MB\\)\\.`));
	assert.match(textoDelPlan({ libre: 100 }), new RegExp(`Espacio: necesita unos ${n} MB libres en C:\\\\ y hay 100 MB: faltan ${n - 100} MB\\.`));
	assert.match(textoDelPlan(), new RegExp(`Espacio: necesita unos ${n} MB libres \\(no se pudo leer cuánto hay en ese disco\\)\\.`));
	const conDictado = necesarios([...nucleo, ...BAJADAS.filter((b) => b.cuando === "dictado")]);
	assert.match(textoDelPlan({ extras: ["dictado"], libre: 50000 }), new RegExp(`necesita unos ${conDictado} MB libres`));
	const todos = necesarios(BAJADAS.filter((b) => ["siempre", "claude", "navegador", "revision", "dictado", "instalar-chrome"].includes(b.cuando)));
	assert.match(textoDelPlan({ revisar: true, navegador: "instalar", libre: 50000 }), new RegExp(`Espacio: el núcleo necesita unos ${n} MB libres en C:\\\\ \\(hay 50000 MB\\); con todos los extras, unos ${todos} MB\\.`));
});

test("Git: sin Git, con uno más viejo que 2.31 o sin su bash, falta; con 2.31 o más nuevo y su bash, está", { skip: !enWindows }, (t) => {
	const c = carpetaDePrueba(t);
	const sistema = [SISTEMA, join(SISTEMA, "WindowsPowerShell", "v1.0")].join(delimiter);
	const probar = (dir) => JSON.parse(conPlan("Probar-Git | ConvertTo-Json -Compress", conPath(dir ? `${dir}${delimiter}${sistema}` : sistema)));
	const gitFalso = (nombre, version, conBash) => {
		const dir = join(c, nombre);
		mkdirSync(join(dir, "cmd"), { recursive: true });
		const execPath = `${dir.replaceAll("\\", "/")}/mingw64/libexec/git-core`;
		writeFileSync(join(dir, "cmd", "git.cmd"), `@echo off\r\nif "%1"=="--version" echo git version ${version}.windows.1\r\nif "%1"=="--exec-path" echo ${execPath}\r\n`);
		if (conBash) {
			mkdirSync(join(dir, "bin"), { recursive: true });
			writeFileSync(join(dir, "bin", "bash.exe"), "");
		}
		return join(dir, "cmd");
	};

	const sinGit = probar(null);
	assert.equal(sinGit.Ok, false);
	assert.match(sinGit.Falta, /git-scm\.com/);

	const viejo = probar(gitFalso("viejo", "2.30.9", true));
	assert.equal(viejo.Ok, false);
	assert.match(viejo.Falta, /2\.31/);
	assert.match(viejo.Falta, /2\.30\.9/);

	const sinBash = probar(gitFalso("sin-bash", "2.47.1", false));
	assert.equal(sinBash.Ok, false);
	assert.match(sinBash.Falta, /bash/);

	const bien = probar(gitFalso("bien", "2.31.0", true));
	assert.equal(bien.Ok, true);
	assert.equal(bien.Version, "2.31.0");
	assert.equal(bien.Bash, join(c, "bien", "bin", "bash.exe"));
});

test("Chrome: se encuentra en las rutas dadas, y si no está en ninguna, falta", { skip: !enWindows }, (t) => {
	const c = carpetaDePrueba(t);
	const chrome = join(c, "chrome.exe");
	writeFileSync(chrome, "");
	assert.equal(conPlan(`Buscar-Chrome @('${join(c, "no.exe")}', '${chrome}')`).trim(), chrome);
	assert.equal(conPlan(`Buscar-Chrome @('${join(c, "no.exe")}')`).trim(), "");
});

const CORTE = ". (Join-Path $Raiz 'config\\instalacion\\programas.ps1')";
const INSTALADO = 99;

function copiaHastaElPlan(t) {
	const original = readFileSync(INSTALAR, "utf8");
	assert.equal(original.split(CORTE).length, 2, "el paso 1 del instalador se encuentra una sola vez");
	const c = carpetaDePrueba(t);
	mkdirSync(join(c, "config", "instalacion"), { recursive: true });
	writeFileSync(join(c, "instalar.ps1"), `${original.split(CORTE)[0]}Write-Host 'Aquí empezaría la instalación.'\r\nexit ${INSTALADO}\r\n`);
	for (const archivo of ["package.json", join("config", "instalacion", "plan.ps1"), join("config", "instalacion", "requisitos.ps1"), join("config", "instalacion", "bajadas.json")]) copyFileSync(join(RAIZ, archivo), join(c, archivo));
	return join(c, "instalar.ps1");
}

async function instalarConFoto(t, argumentos, { env = process.env, entrada = "" } = {}) {
	const copia = copiaHastaElPlan(t);
	const aparte = env.LOCALAPPDATA && env.LOCALAPPDATA !== process.env.LOCALAPPDATA ? env : { ...env, LOCALAPPDATA: carpetaDePrueba(t) };
	const antes = await tomarFoto();
	const r = spawnSync(POWERSHELL, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", copia, ...argumentos], { encoding: "utf8", env: aparte, input: entrada, timeout: 120000 });
	const diferencias = compararFotos(antes, await tomarFoto());
	return { ...r, diferencias };
}

function carpetaConExtras(t, ids) {
	const local = carpetaDePrueba(t);
	const version = JSON.parse(readFileSync(join(RAIZ, "package.json"), "utf8")).version;
	for (const b of BAJADAS.filter((x) => ids.includes(x.cuando) && x.destino)) {
		const carpeta = join(local, "nzc-shell", b.destino.replace("{version}", version));
		mkdirSync(carpeta, { recursive: true });
		writeFileSync(join(carpeta, b.marca ?? ".nzc-pieza"), "");
	}
	return local;
}

const responder = (...r) => r.map((x) => `${x}\n`).join("");

test("el modo que solo revisa muestra el plan con los extras, sin preguntar, y no cambia nada fuera de la carpeta", { skip: !enWindows }, async (t) => {
	const r = await instalarConFoto(t, ["-SoloRevisar"]);
	assert.equal(r.status, 0, r.stdout + r.stderr);
	assert.match(r.stdout, /Plan de instalación de nzc-shell/);
	assert.match(r.stdout, /Extras, cada uno con su pregunta al instalar/);
	assert.doesNotMatch(r.stdout, /¿/);
	assert.match(r.stdout, /Modo revisión: no se bajó ni se cambió nada/);
	assert.deepEqual(r.diferencias, [], describirDiferencias(r.diferencias));
});

test("sin Git, el instalador dice qué falta y no cambia nada", { skip: !enWindows }, async (t) => {
	const sinGit = (process.env.Path ?? process.env.PATH ?? "").split(delimiter).filter((d) => d && !existsSync(join(d, "git.exe")) && !existsSync(join(d, "git.cmd"))).join(delimiter);
	const r = await instalarConFoto(t, ["-SoloRevisar"], { env: conPath(sinGit) });
	assert.equal(r.status, 1, r.stdout + r.stderr);
	assert.match(r.stdout, /Falta Git/);
	assert.match(r.stdout, /No se instaló nada/);
	assert.deepEqual(r.diferencias, [], describirDiferencias(r.diferencias));
});

test("sin el espacio que dice el plan, no pregunta si instalar y no cambia nada; con él, sigue", { skip: !enWindows }, async (t) => {
	const poco = await instalarConFoto(t, ["-MegasLibres", "10"], { entrada: responder("n", "n", "n", "n", "s") });
	assert.equal(poco.status, 1, poco.stdout + poco.stderr);
	assert.match(poco.stdout, /faltan \d+ MB/);
	assert.match(poco.stdout, /Falta espacio en .+: libera unos \d+ MB y vuelve a correr este instalador/);
	assert.match(poco.stdout, /No se instaló nada/);
	assert.deepEqual(poco.diferencias, [], describirDiferencias(poco.diferencias));
	const bastante = await instalarConFoto(t, ["-MegasLibres", "999999"], { entrada: responder("n", "n", "n", "n", "s") });
	assert.equal(bastante.status, INSTALADO, bastante.stdout + bastante.stderr);
	assert.match(bastante.stdout, /\(hay 999999 MB\)/);
});

test("al instalar, cada paso dice cuánto tardó y al final se muestran todos con el total", { skip: !enWindows }, (t) => {
	const original = readFileSync(INSTALAR, "utf8");
	const listo = "\nCerrar-Paso";
	assert.equal(original.split(listo).length, 2, "el final del instalador se encuentra una sola vez");
	const c = carpetaDePrueba(t);
	mkdirSync(join(c, "config", "instalacion"), { recursive: true });
	for (const archivo of ["package.json", join("config", "instalacion", "plan.ps1"), join("config", "instalacion", "requisitos.ps1"), join("config", "instalacion", "bajadas.json")]) copyFileSync(join(RAIZ, archivo), join(c, archivo));
	const pasos = "Paso '1. Uno'\r\nStart-Sleep -Milliseconds 400\r\nPaso '2. Dos'\r\n";
	writeFileSync(join(c, "instalar.ps1"), `${original.split(CORTE)[0]}${pasos}${listo}${original.split(listo)[1]}`);
	const r = spawnSync(POWERSHELL, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(c, "instalar.ps1"), "-MegasLibres", "999999"], { encoding: "utf8", env: { ...process.env, LOCALAPPDATA: carpetaDePrueba(t) }, input: responder("n", "n", "n", "n", "s"), timeout: 120000 });
	assert.equal(r.status, 0, r.stdout + r.stderr);
	assert.equal(r.stdout.match(/Tardó \d+[.,]\d s/g)?.length, 2, r.stdout);
	const tabla = r.stdout.slice(r.stdout.indexOf("Lo que tardó cada paso:"));
	const uno = /(\d+)[.,](\d) s {2}1\. Uno/.exec(tabla);
	assert.ok(uno && Number(`${uno[1]}.${uno[2]}`) >= 0.4, tabla);
	assert.match(tabla, /s {2}2\. Dos/);
	assert.match(tabla, /s {2}en total/);
	assert.match(r.stdout, /nzc-shell quedó instalado/);
});

test("pregunta cada extra antes del plan; sin respuesta es no, y sin un sí al plan no cambia nada", { skip: !enWindows }, async (t) => {
	for (const entrada of [responder("n", "n", "n", "n", "n"), "\n\n\n\n\n", "", "quizás\n"]) {
		const r = await instalarConFoto(t, [], { entrada });
		assert.equal(r.status, 0, `${JSON.stringify(entrada)}: ${r.stdout}${r.stderr}`);
		for (const e of EXTRAS) assert.ok(r.stdout.includes(`Extra: ${e.pregunta}`), e.id);
		assert.match(r.stdout, /Plan de instalación de nzc-shell/);
		assert.match(r.stdout, /Extras: ninguno elegido/);
		assert.match(r.stdout, /No se instaló nada/);
		assert.deepEqual(r.diferencias, [], describirDiferencias(r.diferencias));
	}
});

test("con un sí sigue a la instalación: el núcleo solo, o con los extras elegidos", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const chrome = join(c, "chrome.exe");
	writeFileSync(chrome, "");
	for (const [entrada, dice] of [
		[responder("n", "n", "n", "n", "s"), /se instala el núcleo, sin extras/],
		[responder("N", "", "n", "n", "S"), /se instala el núcleo, sin extras/],
		[responder("s", "n", "s", "s", "s"), /se instala el núcleo con la suscripción de Claude, la revisión de código y el dictado/],
		[responder("n", "s", "n", "n", "s"), /se instala el núcleo con el navegador del agente/],
	]) {
		const r = await instalarConFoto(t, ["-RutasChrome", chrome], { entrada });
		assert.equal(r.status, INSTALADO, r.stdout + r.stderr);
		assert.match(r.stdout, dice);
	}
});

test("con el navegador y sin Chrome: ofrece instalarlo, después Chrome for Testing, y si no quiere ninguno instala el resto sin el navegador", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const r = await instalarConFoto(t, ["-RutasChrome", join(c, "no-esta", "chrome.exe")], { entrada: responder("s", "s", "n", "n", "n", "n", "s") });
	assert.equal(r.status, INSTALADO, r.stdout + r.stderr);
	assert.match(r.stdout, /Falta Google Chrome[\s\S]*Como alternativa, nzc-shell puede bajar Chrome for Testing[\s\S]*el navegador del agente no se instala; el resto sí/);
	assert.doesNotMatch(r.stdout, /Chrome DevTools MCP/, "el plan no trae el navegador");
	assert.match(r.stdout, /se instala el núcleo con la suscripción de Claude\./);
});

test("con el navegador y sin Chrome, con un sí a instalarlo el plan lo incluye sin ofrecer Chrome for Testing", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const r = await instalarConFoto(t, ["-RutasChrome", join(c, "no-esta", "chrome.exe")], { entrada: responder("n", "s", "n", "n", "s", "n") });
	assert.equal(r.status, 0, r.stdout + r.stderr);
	assert.match(r.stdout, /se instala con el instalador oficial de Google/);
	assert.doesNotMatch(r.stdout, /Chrome for Testing/);
	assert.match(r.stdout, /No se instaló nada/);
	assert.deepEqual(r.diferencias, [], describirDiferencias(r.diferencias));
});

test("con el navegador y sin Chrome, con un no a instalarlo y un sí a Chrome for Testing el plan lo incluye", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const r = await instalarConFoto(t, ["-RutasChrome", join(c, "no-esta", "chrome.exe")], { entrada: responder("n", "s", "n", "n", "n", "s", "n") });
	assert.equal(r.status, 0, r.stdout + r.stderr);
	assert.match(r.stdout, /Chrome for Testing 159/);
	assert.doesNotMatch(r.stdout, /se instala con el instalador oficial de Google/);
	assert.match(r.stdout, /No se instaló nada/);
	assert.deepEqual(r.diferencias, [], describirDiferencias(r.diferencias));
});

test("sin el navegador, la falta de Chrome no se pregunta", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const r = await instalarConFoto(t, ["-RutasChrome", join(c, "no-esta", "chrome.exe")], { entrada: responder("n", "n", "n", "n", "n") });
	assert.equal(r.status, 0, r.stdout + r.stderr);
	assert.doesNotMatch(r.stdout, /Falta Google Chrome|Chrome for Testing/);
	assert.doesNotMatch(r.stdout, /Google Chrome:/);
});

test("lo ya instalado no se vuelve a preguntar: se nombra y se mantiene", { skip: !enWindows }, async (t) => {
	const local = carpetaConExtras(t, ["claude", "dictado"]);
	const r = await instalarConFoto(t, [], { env: { ...process.env, LOCALAPPDATA: local }, entrada: responder("n", "n", "s") });
	assert.equal(r.status, INSTALADO, r.stdout + r.stderr);
	assert.ok(!r.stdout.includes(`Extra: ${EXTRAS[0].pregunta}`), "Claude no se pregunta");
	assert.ok(!r.stdout.includes(`Extra: ${EXTRAS[3].pregunta}`), "el dictado no se pregunta");
	assert.ok(r.stdout.includes(`Extra: ${EXTRAS[1].pregunta}`) && r.stdout.includes(`Extra: ${EXTRAS[2].pregunta}`), "los otros sí");
	assert.match(r.stdout, /Ya instalados, se mantienen: la suscripción de Claude y el dictado\./);
	assert.match(r.stdout, /se instala el núcleo con la suscripción de Claude y el dictado\./);
});

test("al actualizar, los extras de la versión en uso pasan a la nueva sin preguntar", { skip: !enWindows }, async (t) => {
	const local = carpetaDePrueba(t);
	const nzc = join(local, "nzc-shell");
	for (const b of BAJADAS.filter((x) => x.cuando === "claude" && x.destino)) {
		const carpeta = join(nzc, b.destino.replace("{version}", "0.0.1"));
		mkdirSync(carpeta, { recursive: true });
		writeFileSync(join(carpeta, b.marca ?? ".nzc-pieza"), "");
	}
	writeFileSync(join(nzc, "actual.txt"), "0.0.1\n");
	const r = await instalarConFoto(t, [], { env: { ...process.env, LOCALAPPDATA: local }, entrada: responder("n", "n", "n", "s") });
	assert.equal(r.status, INSTALADO, r.stdout + r.stderr);
	assert.ok(!r.stdout.includes(`Extra: ${EXTRAS[0].pregunta}`), "Claude no se pregunta");
	assert.match(r.stdout, /Se mantienen los extras de la versión 0\.0\.1: la suscripción de Claude\./);
	assert.match(r.stdout, /se instala el núcleo con la suscripción de Claude\./);
});

test("sin Chrome, el modo que solo revisa no pregunta y muestra el plan con Google Chrome por instalar si se elige el navegador", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const r = await instalarConFoto(t, ["-SoloRevisar", "-RutasChrome", join(c, "no-esta", "chrome.exe")]);
	assert.equal(r.status, 0, r.stdout + r.stderr);
	assert.doesNotMatch(r.stdout, /¿/);
	assert.match(r.stdout, /si eliges el navegador del agente, se ofrece instalarlo/);
	assert.match(r.stdout, /Chrome for Testing/);
	assert.match(r.stdout, /Modo revisión/);
	assert.deepEqual(r.diferencias, [], describirDiferencias(r.diferencias));
});

test("instalación anterior: el plan dice qué se quita (la línea vieja del PATH y sus atajos) y qué queda, con cómo quitarlo", { skip: !enWindows }, (t) => {
	const c = carpetaDePrueba(t);
	const casa = join(c, "José Peña");
	const binViejo = join(casa, ".organizacion-agentica", "bin");
	mkdirSync(binViejo, { recursive: true });
	writeFileSync(join(binViejo, "nzc.cmd"), '@echo off\r\nnode "E:\\clon\\config\\lanzador\\nzc.mjs" %*\r\n');
	writeFileSync(join(binViejo, "nzc"), "#!/bin/sh\nexec node 'E:/clon/config/lanzador/nzc.mjs' \"$@\"\n");
	writeFileSync(join(binViejo, "otro.cmd"), "@echo off\r\n");
	mkdirSync(join(casa, ".claude"), { recursive: true });
	writeFileSync(join(casa, ".claude", "settings.json"), '{"hooks":{"SessionStart":[{"hooks":[{"command":"node \\"E:/clon/config/claude-code/recordar-odd.mjs\\""}]}]}}');
	const npm = join(c, "npm");
	mkdirSync(join(npm, "node_modules", "@earendil-works", "pi-coding-agent"), { recursive: true });
	const gitGlobal = join(c, "gitconfig");
	writeFileSync(gitGlobal, "[core]\n\thooksPath = E:/clon/config/git-hooks\n");
	const ubicacion = String.raw`Software\nzc-prueba-anterior-` + process.pid;
	spawnSync("reg.exe", ["add", `HKCU\\${ubicacion}`, "/v", "Path", "/t", "REG_EXPAND_SZ", "/d", `C:\\otra;${binViejo}\\`, "/f"], { stdio: "ignore" });
	t.after(() => spawnSync("reg.exe", ["delete", `HKCU\\${ubicacion}`, "/f"], { stdio: "ignore" }));
	const env = { ...process.env, GIT_CONFIG_GLOBAL: gitGlobal };
	const llamar = (casaDada, npmDado) => `Instalacion-Anterior -Casa '${casaDada.replaceAll("'", "''")}' -Ubicacion '${ubicacion}' -Npm '${npmDado.replaceAll("'", "''")}'`;
	const anterior = JSON.parse(conPlan(`${llamar(casa, npm)} | ConvertTo-Json -Compress`, env));
	assert.equal(anterior.Linea, `${binViejo}\\`, "la línea tal como está escrita, con su barra final");
	assert.deepEqual(anterior.Atajos, [join(binViejo, "nzc.cmd"), join(binViejo, "nzc")], "solo los atajos que abren el lanzador de un clon");
	assert.equal(anterior.Nombrar.length, 3, anterior.Nombrar.join("\n"));
	assert.match(anterior.Nombrar.join("\n"), /git config --global --unset core\.hooksPath/);
	assert.match(anterior.Nombrar.join("\n"), /Claude Code/);
	assert.match(anterior.Nombrar.join("\n"), /npm uninstall -g @earendil-works\/pi-coding-agent/);
	const plan = conPlan(`Armar-Plan -Version '9.9.9' -Carpeta 'C:\\Prueba\\nzc-shell' -Git @{ Version = '2.47.1' } -ConTerminal:$true -Anterior (${llamar(casa, npm)})`, env);
	assert.match(plan, /Hay una instalación anterior de nzc-shell/);
	assert.ok(plan.includes(`* la línea ${binViejo}\\ del PATH de tu usuario`), plan);
	assert.ok(plan.includes(`* los atajos nzc de ${binViejo}`), plan);
	assert.match(plan, /Queda, por si lo usas fuera de nzc-shell:/);
	assert.match(plan, /Para quitarlo todo después: nzc desinstalar\./);
	const otraCasa = join(c, "otra");
	mkdirSync(otraCasa);
	assert.equal(conPlan(`$null -eq (${llamar(otraCasa, npm)})`, { ...process.env, GIT_CONFIG_GLOBAL: join(c, "vacio") }).trim(), "True");
	assert.doesNotMatch(textoDelPlan(), /instalación anterior/);
});

test("sumar un solo extra después, con el navegador ya instalado, arma el plan sin fallar", { skip: !enWindows }, () => {
	const salida = conPlan("$ErrorActionPreference = 'Stop'; $p = Piezas-Del-Plan -Extras @('dictado') -Instalados @('claude','navegador','revision') -Navegador '' -ConTerminal $true; ($p.Bajan | ForEach-Object { $_.id }) -join ','");
	assert.match(salida, /dictado/);
});
