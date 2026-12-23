import "./sin-instalacion-aislada.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { armarInstalador, CARPETA, HUELLAS, ZIP } from "../config/instalacion/armar-instalador.mjs";
import { compararFotos, describirDiferencias, tomarFoto } from "../config/instalacion/foto.mjs";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const SISTEMA = join(process.env.SystemRoot ?? "C:\\Windows", "System32");
const POWERSHELL = join(SISTEMA, "WindowsPowerShell", "v1.0", "powershell.exe");
const TAR = join(SISTEMA, "tar.exe");
const enWindows = process.platform === "win32";
const VERSION = "1.2.3";

function carpeta(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-instalador-chico-"));
	t.after(() => borrarCarpeta(c, { reintentos: 5 }));
	return c;
}

function repositorio(c) {
	const repo = join(c, "repo José");
	const git = (...args) => execFileSync("git", ["-C", repo, "-c", "user.name=Prueba", "-c", "user.email=prueba@ejemplo.com", ...args], { encoding: "utf8" });
	mkdirSync(join(repo, "config", "instalacion", "instalador"), { recursive: true });
	git("init", "-q", "-b", "main");
	writeFileSync(join(repo, "package.json"), JSON.stringify({ name: "nzc-shell", version: VERSION, repository: { type: "git", url: "https://ejemplo.invalid/nzc-shell.git" } }));
	for (const archivo of ["config/instalacion/instalador/Instalar nzc-shell.cmd", "config/instalacion/instalador/traer.ps1", "config/instalacion/requisitos.ps1"]) copyFileSync(join(RAIZ, archivo), join(repo, archivo));
	writeFileSync(join(repo, "instalar.ps1"), "$d = @{ raiz = $PSScriptRoot; opciones = @($args); conCodigo = (Test-Path (Join-Path $PSScriptRoot 'package.json')) }\r\n[IO.File]::WriteAllText($env:NZC_PRUEBA_SALIDA, ($d | ConvertTo-Json -Compress))\r\nexit [int]$env:NZC_PRUEBA_CODIGO\r\n");
	git("add", ".");
	git("commit", "-q", "-m", "versión de prueba");
	git("tag", `v${VERSION}`);
	return { repo, git, url: pathToFileURL(repo).href };
}

function armarYDescomprimir(c, r) {
	const armado = armarInstalador({ etiqueta: `v${VERSION}`, salida: join(c, "salida"), repo: r.repo, repositorio: r.url });
	const descargas = join(c, "Descargas de José");
	execFileSync(POWERSHELL, ["-NoProfile", "-Command", `Expand-Archive -LiteralPath '${armado.zip.replaceAll("'", "''")}' -DestinationPath '${descargas.replaceAll("'", "''")}'`]);
	return { ...armado, instalador: join(descargas, CARPETA) };
}

function correr(c, instalador, { opciones = [], codigo = 0, env = process.env, porCmd = false } = {}) {
	const temporal = join(c, "Temp ñ");
	mkdirSync(temporal, { recursive: true });
	const salida = join(c, "salida-instalar.json");
	const ambiente = { ...env, TEMP: temporal, TMP: temporal, NZC_PRUEBA_SALIDA: salida, NZC_PRUEBA_CODIGO: String(codigo) };
	const argumentos = porCmd
		? ["-NoProfile", "-Command", `& '${join(instalador, "Instalar nzc-shell.cmd").replaceAll("'", "''")}' ${opciones.join(" ")}; exit $LASTEXITCODE`]
		: ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(instalador, "instalador", "traer.ps1"), ...opciones];
	const r = spawnSync(POWERSHELL, argumentos, { encoding: "utf8", env: ambiente, input: "\n", timeout: 120000 });
	const anotado = existsSync(salida) ? JSON.parse(readFileSync(salida, "utf8").replace(/^\uFEFF/, "")) : undefined;
	return { ...r, anotado, temporal, quedo: readdirSync(temporal) };
}

function sinGit() {
	const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== "path"));
	const path = (process.env.Path ?? process.env.PATH ?? "").split(delimiter).filter((d) => d && !existsSync(join(d, "git.exe")) && !existsSync(join(d, "git.cmd")));
	return { ...env, Path: path.join(delimiter) };
}

test("el zip trae solo el doble clic, el instalador, la comprobación de requisitos y sus datos; con su huella", { skip: !enWindows }, (t) => {
	const c = carpeta(t);
	const r = repositorio(c);
	const armado = armarInstalador({ etiqueta: `v${VERSION}`, salida: join(c, "salida"), repo: r.repo, repositorio: r.url });
	const lista = execFileSync(TAR, ["-tf", armado.zip], { encoding: "utf8" }).split(/\r?\n/).filter((l) => l && !l.endsWith("/"));
	assert.deepEqual(lista.sort(), [`${CARPETA}/Instalar nzc-shell.cmd`, `${CARPETA}/instalador/instalador.json`, `${CARPETA}/instalador/requisitos.ps1`, `${CARPETA}/instalador/traer.ps1`].sort());
	assert.equal(readFileSync(join(c, "salida", HUELLAS), "utf8"), `${armado.sha256}  ${ZIP}\n`);
	const guardado = r.git("rev-parse", "HEAD").trim();
	assert.deepEqual(armado.datos, { version: VERSION, repositorio: r.url, guardado, megasDelCodigo: 1 });
	const extraido = join(c, "extraido");
	mkdirSync(extraido);
	execFileSync(TAR, ["-xf", armado.zip, "-C", extraido]);
	const cmd = readFileSync(join(extraido, CARPETA, "Instalar nzc-shell.cmd"), "utf8");
	assert.ok(cmd.includes("\r\n") && !/[^\r]\n/.test(cmd), "el doble clic tiene los saltos de línea de Windows");
	assert.equal(readFileSync(join(extraido, CARPETA, "instalador", "traer.ps1"), "utf8"), r.git("show", `v${VERSION}:config/instalacion/instalador/traer.ps1`));
	assert.throws(() => armarInstalador({ etiqueta: "v9.9.9", salida: join(c, "otra"), repo: r.repo }), /no existe la etiqueta v9\.9\.9/);
	assert.throws(() => armarInstalador({ etiqueta: "1.2.3", salida: join(c, "otra"), repo: r.repo }), /vX\.Y\.Z/);
	r.git("tag", "v2.0.0");
	assert.throws(() => armarInstalador({ etiqueta: "v2.0.0", salida: join(c, "otra"), repo: r.repo }), /tiene la versión 1\.2\.3/);
	assert.equal(armarInstalador({ etiqueta: `v${VERSION}`, salida: join(c, "otra"), repo: r.repo }).datos.repositorio, "https://ejemplo.invalid/nzc-shell.git");
});

test("trae el código de su etiqueta, corre su instalar.ps1 con las opciones dadas y borra la carpeta temporal", { skip: !enWindows }, (t) => {
	const c = carpeta(t);
	const { instalador } = armarYDescomprimir(c, repositorio(c));
	const r = correr(c, instalador, { opciones: ["-SoloRevisar"] });
	assert.equal(r.status, 0, r.stdout + r.stderr);
	assert.ok(r.anotado, "corrió instalar.ps1");
	assert.ok(r.anotado.raiz.startsWith(join(r.temporal, `nzc-shell-${VERSION}-`)), r.anotado.raiz);
	assert.equal(r.anotado.conCodigo, true);
	assert.deepEqual(r.anotado.opciones, ["-SoloRevisar"]);
	assert.match(r.stdout, /Para mostrarte el plan, baja el código de nzc-shell 1\.2\.3 \(unos 1 MB\) a una carpeta temporal/);
	assert.match(r.stdout, /Código bajado y comprobado en \d+[.,]\d s/);
	assert.match(r.stdout, /Carpeta temporal borrada/);
	assert.deepEqual(r.quedo, [], "no queda la carpeta temporal");
});

test("si instalar.ps1 falla, sale con su código y también borra la carpeta temporal", { skip: !enWindows }, (t) => {
	const c = carpeta(t);
	const { instalador } = armarYDescomprimir(c, repositorio(c));
	const r = correr(c, instalador, { codigo: 5 });
	assert.equal(r.status, 5, r.stdout + r.stderr);
	assert.ok(r.anotado);
	assert.deepEqual(r.quedo, []);
});

test("si la etiqueta ya no apunta al guardado anotado, no corre nada y no deja nada", { skip: !enWindows }, (t) => {
	const c = carpeta(t);
	const repo = repositorio(c);
	const { instalador } = armarYDescomprimir(c, repo);
	writeFileSync(join(repo.repo, "otro.txt"), "cambio");
	repo.git("add", ".");
	repo.git("commit", "-q", "-m", "otro guardado");
	repo.git("tag", "-f", `v${VERSION}`);
	const r = correr(c, instalador);
	assert.equal(r.status, 1, r.stdout + r.stderr);
	assert.match(r.stdout, /no es la que trae este instalador/);
	assert.equal(r.anotado, undefined, "no corrió instalar.ps1");
	assert.deepEqual(r.quedo, []);
});

test("si no puede bajar el código, lo dice, no corre nada y no deja nada", { skip: !enWindows }, (t) => {
	const c = carpeta(t);
	const repo = repositorio(c);
	const { instalador } = armarYDescomprimir(c, repo);
	repo.git("tag", "-d", `v${VERSION}`);
	const r = correr(c, instalador);
	assert.equal(r.status, 1, r.stdout + r.stderr);
	assert.match(r.stdout, /No se pudo bajar el código de nzc-shell 1\.2\.3/);
	assert.equal(r.anotado, undefined);
	assert.deepEqual(r.quedo, []);
});

test("sin Git dice qué falta, no baja nada y lo de fuera queda igual", { skip: !enWindows }, async (t) => {
	const c = carpeta(t);
	const { instalador } = armarYDescomprimir(c, repositorio(c));
	const antes = await tomarFoto();
	const r = correr(c, instalador, { env: sinGit() });
	const diferencias = compararFotos(antes, await tomarFoto());
	assert.equal(r.status, 1, r.stdout + r.stderr);
	assert.match(r.stdout, /Falta Git para Windows 2\.31\.0 o más nuevo, con su Git Bash: https:\/\/git-scm\.com/);
	assert.match(r.stdout, /No se bajó ni se cambió nada/);
	assert.equal(r.anotado, undefined);
	assert.deepEqual(r.quedo, []);
	assert.deepEqual(diferencias, [], describirDiferencias(diferencias));
});

test("con doble clic en el .cmd hace lo mismo y pasa las opciones; sin su carpeta (dentro del zip) dice que hay que descomprimirlo", { skip: !enWindows }, (t) => {
	const c = carpeta(t);
	const { instalador } = armarYDescomprimir(c, repositorio(c));
	const r = correr(c, instalador, { opciones: ["-SoloRevisar"], porCmd: true });
	assert.equal(r.status, 0, r.stdout + r.stderr);
	assert.deepEqual(r.anotado?.opciones, ["-SoloRevisar"]);
	assert.deepEqual(r.quedo, []);
	const suelto = join(c, "solo el cmd");
	mkdirSync(suelto);
	copyFileSync(join(instalador, "Instalar nzc-shell.cmd"), join(suelto, "Instalar nzc-shell.cmd"));
	const s = correr(c, suelto, { porCmd: true });
	assert.equal(s.status, 1, s.stdout + s.stderr);
	assert.match(s.stdout, /no corre desde dentro del zip/);
	assert.match(s.stdout, /Extraer todo/);
});

test("los archivos de PowerShell con tildes fuera de los comentarios llevan BOM, para que Windows PowerShell los lea en UTF-8", () => {
	const ps1 = [join(RAIZ, "instalar.ps1")];
	const buscar = (dir) => {
		for (const nombre of readdirSync(dir)) {
			const ruta = join(dir, nombre);
			if (nombre === "node_modules") continue;
			if (statSync(ruta).isDirectory()) buscar(ruta);
			else if (nombre.endsWith(".ps1")) ps1.push(ruta);
		}
	};
	buscar(join(RAIZ, "config"));
	assert.ok(ps1.some((r) => r.endsWith("traer.ps1")) && ps1.some((r) => r.endsWith("requisitos.ps1")));
	for (const ruta of ps1) {
		const datos = readFileSync(ruta);
		const conTildes = datos.toString("utf8").split(/\r?\n/).some((l) => !l.trim().startsWith("#") && /[^\x00-\x7f]/.test(l.replace(/^\uFEFF/, "")));
		if (conTildes) assert.ok(datos[0] === 0xef && datos[1] === 0xbb && datos[2] === 0xbf, `${ruta.slice(RAIZ.length)} tiene tildes y no tiene BOM`);
	}
});
