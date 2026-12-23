import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { pathToFileURL } from "node:url";
import { analizar, yaInstalado } from "../lib/guardia.ts";
import { rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const niveles = (c) => analizar(c).hallazgos.map((h) => h.nivel);

test("un paquete sin versión exacta vuelve a la IA, con cualquier gestor y envoltura", () => {
	for (const c of [
		"npm install left-pad", "npm i -g left-pad", "npm install --save-dev left-pad@latest", "npm add left-pad@^1.3.0", "npm install @org/caja", "npm --prefix web install left-pad", "npm i uno@1.0.0 dos",
		"npm install x@npm:otro", "npm create vite@latest web", "npm init vite", "npm exec -- cowsay hola", "npm.cmd install left-pad",
		"npx -y cowsay hola", "npx cowsay@latest", "npx -p typescript tsc", "npx --package=typescript@5 tsc",
		"pnpm add left-pad", "pnpm dlx cowsay", "yarn add left-pad", "yarn global add left-pad", "bun add left-pad", "bunx cowsay",
		"pip install requests", "pip3 install 'requests>=2'", "pip install requests==2.*", "python -m pip install -U pip", "py -m pip install requests", "pip install 'requests[socks]'",
		"uv add requests", "uv pip install requests", "uvx ruff check", "uvx --from ruff ruff", "uv tool run ruff", "uv tool install ruff", "pipx install ruff", "pipx run ruff",
		"cd web && npm install left-pad", "sudo npm install left-pad", "bash -c 'npm install left-pad'", "powershell -Command \"npm install left-pad\"", "cmd /c npm install left-pad", "CI=1 npm i left-pad", "npm install $PAQUETE",
	]) assert.deepEqual([...new Set(niveles(c))], ["devolver"], c);
});

test("con versión exacta, o lo que el proyecto ya declara, no se frena ni se pregunta", () => {
	for (const c of [
		"npm install left-pad@1.3.0", "npm i -D @org/caja@2.0.0-beta.1 dos@1.0.0", "npm install x@npm:otro@1.2.3", "npm ci", "npm install", "npm i --ignore-scripts", "npm install --prefix web", "npm install ../otra", "npm install ./paquetes/caja",
		"npm test", "npm run install-todo", "npm run add cosas", "npm view left-pad version", "npm uninstall left-pad", "npm init -y",
		"npx -y cowsay@1.6.0 hola", "npx --no-install vitest run", "npx --package=typescript@5.9.3 tsc --noEmit", "npx cowsay@1.6.0 npm install left-pad", "pnpm install", "pnpm exec vitest", "yarn", "yarn install", "bun install", "bun run dev",
		"pip install requests==2.32.5", "pip install 'requests[socks]==2.32.5'", "pip install -r requirements.txt", "pip install -e .", "pip install .", "pip install -e '.[dev]'", "pip list", "python -m pip index versions requests", "python -m venv .venv", "python app.py install requests",
		"uv sync", "uv add requests==2.32.5", "uvx ruff@0.14.0 check", "uvx --from ruff==0.14.0 ruff check", "uv run app.py", "pipx run ruff==0.14.0",
		"npm install left-pad@1.3.0 --registry https://registry.npmjs.org/", "echo npm install left-pad", "git commit -m 'npm install left-pad'",
	]) assert.deepEqual(niveles(c), [], c);
});

test("lo que viene de un enlace, de Git, de un archivo o de otro registro pide el clic, también en YOLO", () => {
	for (const c of [
		"npm install https://ejemplo.invalid/caja.tgz", "npm install usuario/repo", "npm install github:usuario/repo#main", "npm install git+https://ejemplo.invalid/repo.git", "npm install ./caja-1.0.0.tgz", "npm install caja@https://ejemplo.invalid/caja.tgz", "npx github:usuario/repo",
		"npm install left-pad@1.3.0 --registry https://ejemplo.invalid/", "npm install left-pad@1.3.0 --registry=https://ejemplo.invalid/",
		"pip install git+https://ejemplo.invalid/repo.git", "pip install 'caja @ https://ejemplo.invalid/caja.zip'", "pip install caja-1.0-py3-none-any.whl", "pip install -r https://ejemplo.invalid/requisitos.txt", "pip install -e git+https://ejemplo.invalid/repo.git#egg=caja",
		"pip install requests==2.32.5 --extra-index-url https://ejemplo.invalid/simple", "pip install -i https://ejemplo.invalid/simple requests==2.32.5", "uvx --from git+https://ejemplo.invalid/repo caja",
	]) assert.deepEqual(niveles(c), ["siempre"], c);
});

test("npx con una herramienta que el proyecto ya tiene instalada pasa; una que se bajaría, no", () => {
	const raiz = mkdtempSync(join(tmpdir(), "oa-paquetes-"));
	try {
		mkdirSync(join(raiz, "node_modules", ".bin"), { recursive: true });
		mkdirSync(join(raiz, "web"));
		writeFileSync(join(raiz, "node_modules", ".bin", "vitest"), "");
		const de = (c) => analizar(c).hallazgos[0];
		assert.equal(yaInstalado(de("npx vitest run"), join(raiz, "web")), true);
		assert.equal(yaInstalado(de("npx cowsay"), raiz), false);
		assert.equal(yaInstalado(de("npm install vitest"), raiz), false);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("la guardia devuelve el comando a la IA sin ventana, y con un enlace pide un clic que se respeta", async () => {
	const raizPi = join(rutaDePi(), "..", "..", "..");
	const de = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (de[e] ? { url: pathToFileURL(join(raizPi, de[e])).href, shortCircuit: true } : sig(e, c)) });
	const { default: guardia } = await import("../extensions/guardia.ts");
	const oyentes = [];
	guardia({ on: (e, f) => e === "tool_call" && oyentes.push(f), getAllTools: () => [] });
	const ventanas = [];
	let respuesta = 0;
	const ctx = { cwd: tmpdir(), hasUI: true, ui: { select: async (m, o) => { ventanas.push(m); return o[respuesta]; }, notify: () => {} } };
	const correr = async (command, c = ctx) => {
		for (const f of oyentes) {
			const r = await f({ toolName: "bash", input: { command } }, c);
			if (r) return r;
		}
		return undefined;
	};
	const sin = await correr("npm install left-pad");
	assert.equal(sin.block, true);
	assert.match(sin.reason, /exact version.*left-pad/s);
	assert.equal(ventanas.length, 0);
	assert.equal(await correr("npm install left-pad@1.3.0"), undefined);
	assert.equal(ventanas.length, 0);
	assert.equal(await correr("npm install usuario/repo"), undefined);
	assert.match(ventanas[0], /^📦 El agente quiere traer un paquete de fuera del registro oficial/);
	respuesta = 1;
	assert.match((await correr("npm install usuario/repo")).reason, /did not allow/);
	assert.match((await correr("npm install usuario/repo", { ...ctx, hasUI: false })).reason, /needs a person's click/);
	assert.match((await correr("npm install left-pad && rm -rf ~")).reason, /never allowed/);
});
