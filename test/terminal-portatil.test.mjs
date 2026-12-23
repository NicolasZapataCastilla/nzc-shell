import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ajustesDelPortatil, escribirFragmento, GUID_DEL_PERFIL, perfilDelEntorno, prepararPortatil } from "../config/windows-terminal/perfil.mjs";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const INICIO = "C:\\Users\\José\\AppData\\Local\\nzc-shell\\bin\\iniciar.ps1";

function carpeta(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-terminal-"));
	t.after(() => borrarCarpeta(c, { reintentos: 5 }));
	return c;
}
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

test("una comilla simple en la ruta del arranque va doble, como la lee PowerShell", () => {
	const { profiles } = perfilDelEntorno({ inicio: "C:\\Users\\O'Brien\\nzc-shell\\bin\\iniciar.ps1", letra: "Cascadia Mono" });
	assert.ok(profiles[0].commandline.endsWith(". 'C:\\Users\\O''Brien\\nzc-shell\\bin\\iniciar.ps1'\""), profiles[0].commandline);
});

test("el perfil apunta al arranque dado y lleva la letra pedida", () => {
	const { profiles, schemes } = perfilDelEntorno({ inicio: INICIO, letra: "Cascadia Mono" });
	assert.equal(profiles.length, 1);
	assert.equal(profiles[0].guid, GUID_DEL_PERFIL);
	assert.equal(profiles[0].name, "Organización agéntica");
	assert.ok(profiles[0].commandline.endsWith(`. '${INICIO}'"`), profiles[0].commandline);
	assert.equal(profiles[0].font.face, "Cascadia Mono");
	assert.deepEqual(schemes.map((s) => s.name), ["TokyoNight"]);
});

test("con el Windows Terminal de la persona: el fragmento y su fondo en su carpeta; la segunda vez ya está", (t) => {
	const c = join(carpeta(t), "Fragments", "OrganizacionAgentica");
	assert.match(escribirFragmento(c, { inicio: INICIO, letra: "JetBrains Mono" }), /escrito/);
	const fragmento = leer(join(c, "organizacion-agentica.json"));
	assert.equal(fragmento.profiles[0].font.face, "JetBrains Mono");
	assert.equal(fragmento.profiles[0].backgroundImage, "fondo-ventanas.png", "el fondo, al lado del fragmento");
	assert.ok(existsSync(join(c, "fondo-ventanas.png")));
	assert.match(escribirFragmento(c, { inicio: INICIO, letra: "JetBrains Mono" }), /ya estaba/);
});

test("los ajustes del portátil nuevo: el perfil de nzc-shell como predeterminado, la ventana maximizada y el fondo por su ruta", () => {
	const ajustes = ajustesDelPortatil(undefined, perfilDelEntorno({ inicio: INICIO, letra: "JetBrains Mono" }), "C:\\nzc\\terminal\\settings\\fondo-ventanas.png");
	assert.equal(ajustes.defaultProfile, GUID_DEL_PERFIL);
	assert.equal(ajustes.launchMode, "maximized");
	assert.equal(ajustes.profiles.list.length, 1);
	assert.equal(ajustes.profiles.list[0].backgroundImage, "C:\\nzc\\terminal\\settings\\fondo-ventanas.png");
	assert.deepEqual(ajustes.schemes.map((s) => s.name), ["TokyoNight"]);
});

test("los ajustes del portátil ya usados: lo que la persona cambió queda; el perfil se rehace solo si su arranque cambió de lugar", () => {
	const fragmento = perfilDelEntorno({ inicio: INICIO, letra: "JetBrains Mono" });
	const nuestro = { ...fragmento.profiles[0], font: { face: "JetBrains Mono", size: 16 } };
	const otro = { guid: "{11111111-2222-3333-4444-555555555555}", name: "Mío", commandline: "cmd.exe" };
	const usados = { defaultProfile: otro.guid, launchMode: "default", theme: "light", profiles: { defaults: { opacity: 90 }, list: [otro, nuestro] }, schemes: [fragmento.schemes[0], { name: "Mía" }] };
	const igual = ajustesDelPortatil(usados, fragmento, "C:\\fondo.png");
	assert.deepEqual(igual, usados, "con el mismo arranque no cambia nada");
	const movido = ajustesDelPortatil({ ...usados, profiles: { ...usados.profiles, list: [otro, { ...nuestro, commandline: "powershell viejo" }] } }, fragmento, "C:\\fondo.png");
	assert.equal(movido.defaultProfile, otro.guid, "su perfil predeterminado se respeta");
	assert.equal(movido.launchMode, "default");
	assert.equal(movido.theme, "light");
	assert.deepEqual(movido.profiles.defaults, { opacity: 90 });
	assert.equal(movido.profiles.list.length, 2);
	assert.equal(movido.profiles.list[0], otro);
	assert.equal(movido.profiles.list[1].commandline, fragmento.profiles[0].commandline);
	assert.deepEqual(movido.schemes.map((s) => s.name), ["TokyoNight", "Mía"], "el esquema no se repite");
});

test("preparar el portátil: modo portátil, la letra al lado del programa, el fondo y los ajustes; la segunda vez no cambia nada", (t) => {
	const c = carpeta(t);
	const terminal = join(c, "terminal");
	const letra = join(c, "letra");
	mkdirSync(terminal);
	mkdirSync(letra);
	writeFileSync(join(terminal, "WindowsTerminal.exe"), "");
	writeFileSync(join(letra, "JetBrainsMono-Regular.ttf"), "letra");
	writeFileSync(join(letra, "JetBrainsMono-Bold.ttf"), "letra");
	writeFileSync(join(letra, "OFL.txt"), "licencia");
	assert.match(prepararPortatil({ terminal, letra, inicio: INICIO }).mensaje, /listo/);
	assert.ok(existsSync(join(terminal, ".portable")));
	assert.ok(existsSync(join(terminal, "JetBrainsMono-Regular.ttf")) && existsSync(join(terminal, "JetBrainsMono-Bold.ttf")));
	assert.ok(!existsSync(join(terminal, "OFL.txt")), "solo las letras");
	const ajustes = leer(join(terminal, "settings", "settings.json"));
	assert.equal(ajustes.defaultProfile, GUID_DEL_PERFIL);
	assert.equal(ajustes.profiles.list[0].font.face, "JetBrains Mono");
	assert.ok(ajustes.profiles.list[0].commandline.includes(INICIO));
	assert.equal(ajustes.profiles.list[0].backgroundImage, join(terminal, "settings", "fondo-ventanas.png"));
	assert.ok(existsSync(join(terminal, "settings", "fondo-ventanas.png")));
	const texto = readFileSync(join(terminal, "settings", "settings.json"), "utf8");
	assert.match(prepararPortatil({ terminal, letra, inicio: INICIO }).mensaje, /ya estaba/);
	assert.equal(readFileSync(join(terminal, "settings", "settings.json"), "utf8"), texto);
});

test("preparar el portátil sin el programa no escribe nada y dice por qué", (t) => {
	const c = carpeta(t);
	const r = prepararPortatil({ terminal: join(c, "terminal"), letra: join(c, "letra"), inicio: INICIO });
	assert.equal(r.ok, false);
	assert.match(r.mensaje, /WindowsTerminal\.exe/);
	assert.ok(!existsSync(join(c, "terminal")));
});

test("el instalador no toca los ajustes de Windows Terminal ni las letras del equipo", () => {
	const instalador = readFileSync(join(RAIZ, "instalar.ps1"), "utf8");
	assert.doesNotMatch(instalador, /ajustar-inicio|AjustesTerminal/);
	assert.doesNotMatch(instalador, /AddFontResource|JetBrainsMono-2\.304\.zip|Microsoft\\Windows\\Fonts/);
	assert.match(instalador, /\$perfilMjs = Join-Path \$Raiz 'config\\windows-terminal\\perfil\.mjs'/);
	assert.match(instalador, /node \$perfilMjs fragmento \$CarpetaPerfil \$letra \$inicioDelPerfil/);
	assert.match(instalador, /node \$perfilMjs portatil \$carpetaTerminal \(& \$lugarDe 'letra'\) \$inicioDelPerfil/);
	assert.match(instalador, /\$inicioDelPerfil = Join-Path \$carpetaNzc 'bin\\iniciar\.ps1'/, "el perfil arranca por la carpeta bin: no cambia con la versión");
	assert.match(instalador, /-SinTerminal:\(-not \$enTerminal\)/);
});
