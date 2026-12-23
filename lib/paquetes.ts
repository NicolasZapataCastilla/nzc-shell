export type Paquetes = { sinVersion: string[]; prestados: string[]; deFuera: string[] };

const SEMVER = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?`;
const EXACTA_NPM = new RegExp(`^v?${SEMVER}$`);
const EXACTA_PY = /^\d+(?:\.\d+)*(?:[a-z0-9.+!-]*)$/i;
const ENLACE = /^(?:[a-z][a-z0-9+.-]*:\/\/|git\+|git@|github:|gitlab:|bitbucket:|gist:)/i;
const COMPRIMIDO = /\.(?:tgz|tar\.gz|tar\.bz2|tar|zip|whl)$/i;
const LOCAL = /^(?:\.{1,2}(?:[\\/]|$|\[)|~?[\\/]|~$|[A-Za-z]:[\\/]|file:|link:|portal:|workspace:)/;

const VALOR_NPM = new Set(["--prefix", "-C", "--dir", "--cwd", "--registry", "-w", "--workspace", "--filter", "-F", "--tag", "--omit", "--include", "--cache", "--loglevel", "--userconfig", "--globalconfig", "--before", "--install-strategy", "--script-shell", "--otp", "--node-options", "-c", "--call"]);
const VALOR_PY = new Set(["-r", "--requirement", "--requirements", "-c", "--constraint", "-t", "--target", "--platform", "--python-version", "--implementation", "--abi", "--root", "--prefix", "--src", "--upgrade-strategy", "--no-binary", "--only-binary", "--cache-dir", "--log", "--proxy", "--retries", "--timeout", "--cert", "--client-cert", "--trusted-host", "--progress-bar", "--report", "--python", "-p", "--group", "--extra", "--optional", "--directory", "--project", "-C", "--config-settings", "--suffix", "--pip-args"]);
const OTRO_ORIGEN = new Set(["--registry", "-i", "--index-url", "--extra-index-url", "--default-index", "--index", "-f", "--find-links"]);
const OFICIAL = /^https?:\/\/(?:registry\.npmjs\.org|registry\.yarnpkg\.com|pypi\.org(?:\/simple)?)\/?$/i;

function separar(args: string[], conValor: Set<string>) {
	const sueltos: string[] = [];
	const valores: [string, string][] = [];
	for (let i = 0; i < args.length; i++) {
		const a = args[i]!;
		if (a === "--") {
			sueltos.push(...args.slice(i + 1));
			break;
		}
		if (!a.startsWith("-") || a === "-") {
			sueltos.push(a);
			continue;
		}
		const igual = a.startsWith("--") ? a.indexOf("=") : -1;
		if (igual > 0) valores.push([a.slice(0, igual), a.slice(igual + 1)]);
		else if (conValor.has(a) || OTRO_ORIGEN.has(a)) valores.push([a, args[++i] ?? ""]);
		else valores.push([a, ""]);
	}
	return { sueltos, valores };
}

function primeroSuelto(args: string[], conValor: Set<string>): number {
	for (let i = 0; i < args.length; i++) {
		const a = args[i]!;
		if (a === "--") return i + 1;
		if (!a.startsWith("-")) return i;
		if (!a.includes("=") && (conValor.has(a) || OTRO_ORIGEN.has(a))) i++;
	}
	return -1;
}

function clasificarNpm(spec: string, p: Paquetes): "sin" | undefined {
	const arroba = spec.indexOf("@", 1);
	let nombre = arroba > 0 ? spec.slice(0, arroba) : spec;
	let version = arroba > 0 ? spec.slice(arroba + 1) : "";
	if (version.startsWith("npm:")) {
		const real = version.slice(4);
		const otra = real.indexOf("@", 1);
		nombre = otra > 0 ? real.slice(0, otra) : real;
		version = otra > 0 ? real.slice(otra + 1) : "";
	}
	const origen = version && !ENLACE.test(spec) ? version : spec;
	if (ENLACE.test(origen) || COMPRIMIDO.test(origen) || (!origen.startsWith("@") && !LOCAL.test(origen) && /^[\w.-]+\/[\w.-]+(?:#.*)?$/.test(origen))) p.deFuera.push(spec);
	else if (!LOCAL.test(origen) && !EXACTA_NPM.test(version)) return nombre ? "sin" : undefined;
	return undefined;
}

function clasificarPy(spec: string, p: Paquetes): "sin" | undefined {
	const directo = /^[\w.-]+(?:\[[^\]]*\])?\s*@\s*(\S+)$/.exec(spec)?.[1] ?? spec;
	const sinExtras = directo.replace(/\[[^\]]*\]$/, "");
	if (ENLACE.test(directo) || COMPRIMIDO.test(sinExtras)) p.deFuera.push(spec);
	else if (!LOCAL.test(directo)) {
		const version = /^[\w.-]+(?:\[[^\]]*\])?\s*={2,3}\s*([^\s;,]+)\s*(?:;.*)?$/.exec(spec)?.[1] ?? (directo !== spec ? directo : "");
		if (!EXACTA_PY.test(version)) return "sin";
	}
	return undefined;
}

const origenes = (valores: [string, string][], p: Paquetes) => {
	for (const [k, v] of valores) if (OTRO_ORIGEN.has(k) && !OFICIAL.test(v)) p.deFuera.push(v || k);
};

function instalar(specs: string[], clase: typeof clasificarNpm, p: Paquetes): void {
	for (const s of specs) if (clase(s, p) === "sin") p.sinVersion.push(s);
}

function correrPrestado(args: string[], opcionDelPaquete: string[], conValor: Set<string>, clase: typeof clasificarNpm, p: Paquetes): void {
	const corte = primeroSuelto(args, new Set([...conValor, ...opcionDelPaquete]));
	const { valores } = separar(corte < 0 ? args : args.slice(0, corte), new Set([...conValor, ...opcionDelPaquete]));
	origenes(valores, p);
	if (valores.some(([k]) => k === "--no" || k === "--no-install" || k === "--offline")) return;
	const pedidos = valores.filter(([k]) => opcionDelPaquete.includes(k)).map(([, v]) => v);
	if (pedidos.length) {
		instalar(pedidos, clase, p);
		return;
	}
	const programa = corte < 0 ? undefined : args[corte];
	if (programa && clase(programa, p) === "sin") (/^(?:@[^@/]+\/)?[^@]+$/.test(programa) ? p.prestados : p.sinVersion).push(programa);
}

const INSTALAR_NPM = new Set(["install", "i", "in", "ins", "inst", "insta", "instal", "isnt", "isnta", "isntal", "isntall", "add", "install-test", "it"]);
const INSTALAR_OTROS = new Set(["add", "install", "i"]);

function deNpm(nombre: string, args: string[], p: Paquetes): void {
	const i = primeroSuelto(args, VALOR_NPM);
	if (i < 0) return;
	let orden = args[i]!;
	let resto = [...args.slice(0, i), ...args.slice(i + 1)];
	if (nombre === "yarn" && orden === "global") {
		const j = primeroSuelto(resto, VALOR_NPM);
		if (j < 0) return;
		orden = resto[j]!;
		resto = [...resto.slice(0, j), ...resto.slice(j + 1)];
	}
	if ((nombre === "npm" ? INSTALAR_NPM : INSTALAR_OTROS).has(orden)) {
		const { sueltos, valores } = separar(resto, VALOR_NPM);
		origenes(valores, p);
		instalar(sueltos, clasificarNpm, p);
	} else if (orden === "dlx" || (orden === "x" && nombre !== "yarn") || (orden === "exec" && nombre === "npm")) correrPrestado(resto, ["-p", "--package"], VALOR_NPM, clasificarNpm, p);
	else if (orden === "create" || (orden === "init" && nombre === "npm")) {
		const j = primeroSuelto(resto, VALOR_NPM);
		if (j >= 0 && clasificarNpm(resto[j]!, p) === "sin") p.sinVersion.push(resto[j]!);
	}
}

function dePip(args: string[], p: Paquetes): void {
	const i = primeroSuelto(args, VALOR_PY);
	if (i < 0 || !["install", "download", "wheel"].includes(args[i]!)) return;
	const { sueltos, valores } = separar(args.slice(i + 1), new Set([...VALOR_PY, "-e", "--editable"]));
	origenes(valores, p);
	for (const [k, v] of valores) {
		if (["-e", "--editable"].includes(k)) instalar([v], clasificarPy, p);
		if (["-r", "--requirement"].includes(k) && ENLACE.test(v)) p.deFuera.push(v);
	}
	instalar(sueltos, clasificarPy, p);
}

function deUv(args: string[], p: Paquetes): void {
	const [orden, sub] = args;
	if (orden === "pip") {
		dePip(args.slice(1), p);
		return;
	}
	if (orden === "tool" && sub === "run") {
		correrPrestado(args.slice(2), ["--from", "--with"], VALOR_PY, clasificarUvx, p);
		return;
	}
	const desde = orden === "add" ? 1 : orden === "tool" && sub === "install" ? 2 : 0;
	if (!desde) return;
	const { sueltos, valores } = separar(args.slice(desde), new Set([...VALOR_PY, "--with"]));
	origenes(valores, p);
	instalar([...sueltos, ...valores.filter(([k]) => k === "--with").map(([, v]) => v)], desde === 2 ? clasificarUvx : clasificarPy, p);
}

const clasificarUvx = (spec: string, p: Paquetes): "sin" | undefined => (/^[\w.-]+(?:\[[^\]]*\])?@\d+(?:\.\d+)+[\w.+-]*$/.test(spec) ? undefined : clasificarPy(spec, p));

export function paquetesDe(programa: string, args: string[]): Paquetes {
	const nombre = programa.replace(/\.(?:cmd|bat|ps1)$/i, "").toLowerCase();
	const p: Paquetes = { sinVersion: [], prestados: [], deFuera: [] };
	if (["npm", "pnpm", "yarn", "bun"].includes(nombre)) deNpm(nombre, args, p);
	else if (["npx", "pnpx", "bunx"].includes(nombre)) correrPrestado(args, ["-p", "--package"], VALOR_NPM, clasificarNpm, p);
	else if (/^pip(?:3(?:\.\d+)?)?$/.test(nombre)) dePip(args, p);
	else if (/^(?:python(?:3(?:\.\d+)?)?|py)$/.test(nombre)) {
		const m = args.indexOf("-m");
		if (m >= 0 && args[m + 1] === "pip" && args.slice(0, m).every((a) => a.startsWith("-"))) dePip(args.slice(m + 2), p);
	} else if (nombre === "uv") deUv(args, p);
	else if (nombre === "uvx") correrPrestado(args, ["--from", "--with"], VALOR_PY, clasificarUvx, p);
	else if (nombre === "pipx") {
		if (args[0] === "run") correrPrestado(args.slice(1), ["--spec"], VALOR_PY, clasificarPy, p);
		else if (args[0] === "install") {
			const { sueltos, valores } = separar(args.slice(1), VALOR_PY);
			origenes(valores, p);
			instalar(sueltos, clasificarPy, p);
		}
	}
	return p;
}
