import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { borrarTodo } from "../instalacion/borrar.mjs";

const TAMANOS = "1366x650,390x844";
const TOPE_MS = 100_000;
const ESPERA_MS = 5000;
const ARRANQUE_MS = 20_000;

const CHROMES = [
	process.env.NZC_CHROME,
	...[process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean).map((d) => join(d, "Google", "Chrome", "Application", "chrome.exe")),
	"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
	"/usr/bin/google-chrome",
	"/usr/bin/chromium",
];

export const AYUDA =
	"`node mirar.mjs <page.html or URL> [steps.mjs] [--tamano 1366x650,390x844] [--salida folder]` opens it in real Chrome and takes a couple of seconds. " +
	"Without steps it lists script errors, sideways scroll, cut text and requests to the internet, and saves one screenshot per size; read the image to look at it. " +
	'With a steps file it uses the page like a person: `export default async ({ clic, escribir, tecla, ver, seVe, texto, valor, evaluar, recargar, tamano, foto, comprobar }) => { await escribir("Nombre", "Ana"); await clic("Guardar"); await ver("Guardado"); comprobar("queda en la lista", (await texto("#lista")).includes("Ana")); }`; ' +
	"clic and escribir find a control by its visible text, its label or a CSS selector, foto(name) takes a screenshot, evaluar(fn, ...data) runs code in the page. A date is written as 2026-12-24 and a time as 10:30. Save the steps file in the temporary folder (`/tmp/steps.mjs`), never beside the project. Each run starts with an empty profile. Do not write or install another browser driver.";

export const pausa = (ms) => new Promise((listo) => setTimeout(listo, ms));

const conTope = (promesa, ms) => {
	let reloj;
	return Promise.race([promesa, new Promise((listo) => (reloj = setTimeout(listo, ms)))]).finally(() => clearTimeout(reloj));
};

export function leerArgumentos(lista) {
	const o = { tamanos: TAMANOS, salida: undefined, sueltos: [] };
	for (let i = 0; i < lista.length; i++) {
		if (lista[i] === "--tamano") o.tamanos = lista[++i] ?? TAMANOS;
		else if (lista[i] === "--salida") o.salida = lista[++i];
		else o.sueltos.push(lista[i]);
	}
	const tamanos = o.tamanos.split(",").map((t) => /^(\d+)x(\d+)$/.exec(t.trim())).filter(Boolean).map((m) => ({ ancho: Number(m[1]), alto: Number(m[2]) }));
	return { pagina: o.sueltos[0], pasos: o.sueltos[1], tamanos, salida: o.salida };
}

let chromeAbierto;

export const direccionDe = (pagina) => (/^(https?|file):/i.test(pagina) ? pagina : pathToFileURL(resolve(pagina)).href);

async function abrirChrome() {
	const programa = CHROMES.find((r) => r && existsSync(r));
	if (!programa) throw new Error("No encontré Google Chrome en este equipo.");
	const perfil = mkdtempSync(join(tmpdir(), "nzc-mirar-"));
	const proceso = spawn(programa, ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${perfil}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--hide-scrollbars", "--mute-audio", "about:blank"], {
		env: { ...process.env, USERPROFILE: userInfo().homedir },
		stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
		windowsHide: true,
	});
	const [entrada, salida] = [proceso.stdio[3], proceso.stdio[4]];
	const esperan = new Map();
	const oyentes = new Set();
	let numero = 0;
	let resto = "";
	const romper = (motivo) => {
		for (const { falla } of esperan.values()) falla(new Error(motivo));
		esperan.clear();
	};
	entrada.on("error", () => romper("Chrome se cerró"));
	proceso.on("exit", () => romper("Chrome se cerró"));
	salida.setEncoding("utf8");
	salida.on("data", (trozo) => {
		const partes = (resto + trozo).split("\0");
		resto = partes.pop();
		for (const parte of partes) {
			const m = JSON.parse(parte);
			if (!m.id) {
				for (const oye of oyentes) oye(m);
				continue;
			}
			const quien = esperan.get(m.id);
			esperan.delete(m.id);
			if (m.error) quien?.falla(new Error(m.error.message));
			else quien?.listo(m.result);
		}
	});
	const pedir = (method, params = {}, sessionId) =>
		new Promise((listo, falla) => {
			const id = ++numero;
			esperan.set(id, { listo, falla });
			entrada.write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
		});
	const cerrar = async () => {
		const fin = new Promise((listo) => proceso.once("exit", listo));
		await conTope(pedir("Browser.close").catch(() => {}), 2000);
		await conTope(fin, 3000);
		if (proceso.exitCode === null) {
			proceso.kill();
			await conTope(fin, 3000);
		}
		for (let intento = 0; intento < 10; intento++) {
			try {
				borrarTodo(perfil);
				break;
			} catch {
				await new Promise((listo) => setTimeout(listo, 200));
			}
		}
	};
	chromeAbierto = { cerrar };
	if (!(await conTope(pedir("Browser.getVersion").catch(() => undefined), ARRANQUE_MS))) {
		await cerrar();
		throw new Error(`Chrome no arrancó en ${ARRANQUE_MS / 1000} s.`);
	}
	return { pedir, oyentes, cerrar };
}

const EN_LA_PAGINA = `(() => {
	const plano = (t) => (t ?? "").replace(/\\s+/g, " ").trim();
	const seVe = (n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden";
	const nombre = (n) => plano(n.getAttribute("aria-label") || (n.labels?.length ? n.labels[0].textContent : "") || n.placeholder || n.innerText || n.value || "");
	const buscar = (que, lugar = 0) => {
		let lista = [];
		try { lista = [...document.querySelectorAll(que)].filter(seVe); } catch {}
		if (!lista.length) {
			const abierto = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document;
			const usables = [...abierto.querySelectorAll("button,a,input,select,textarea,label,summary,[role=button],[role=tab],[role=option],[tabindex],[onclick]")].filter(seVe);
			const todos = () => [...abierto.querySelectorAll("*")].filter((n) => seVe(n) && ![...n.children].some((h) => plano(h.innerText).includes(que)));
			lista = usables.filter((n) => nombre(n) === que);
			if (!lista.length) lista = usables.filter((n) => nombre(n).includes(que));
			if (!lista.length) lista = todos().filter((n) => plano(n.innerText).includes(que));
		}
		return lista[lugar];
	};
	return { plano, seVe, nombre, buscar };
})()`;

export async function abrirPagina(chrome, url, { ancho, alto }) {
	const errores = [];
	const afuera = new Set();
	const { targetId } = await chrome.pedir("Target.createTarget", { url: "about:blank" });
	const { sessionId } = await chrome.pedir("Target.attachToTarget", { targetId, flatten: true });
	const pedir = (metodo, datos) => chrome.pedir(metodo, datos, sessionId);
	const cargas = [];
	const oye = (m) => {
		if (m.sessionId !== sessionId) return;
		const p = m.params;
		if (m.method === "Page.loadEventFired") for (const listo of cargas.splice(0)) listo();
		if (m.method === "Runtime.exceptionThrown") errores.push(p.exceptionDetails.exception?.description?.split("\n").slice(0, 2).join(" ") ?? p.exceptionDetails.text);
		if (m.method === "Runtime.consoleAPICalled" && p.type === "error") errores.push(`consola: ${p.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300)}`);
		if (m.method === "Network.requestWillBeSent" && url.startsWith("file:") && /^(https?|wss?):/.test(p.request.url)) afuera.add(p.request.url);
		if (m.method === "Page.javascriptDialogOpening") {
			const deEsteEquipo = /^file:|^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(p.url);
			errores.push(`ventana del navegador (${p.type}): ${p.message.slice(0, 200)}; ${deEsteEquipo ? "se aceptó sola" : "se canceló: la página no es de este equipo"}`);
			void pedir("Page.handleJavaScriptDialog", { accept: deEsteEquipo }).catch(() => {});
		}
	};
	chrome.oyentes.add(oye);
	await Promise.all([pedir("Page.enable"), pedir("Runtime.enable"), pedir("Network.enable")]);
	await pedir("Emulation.setDeviceMetricsOverride", { width: ancho, height: alto, deviceScaleFactor: 1, mobile: false });
	const cargar = async (hacer) => {
		const lista = new Promise((listo) => cargas.push(listo));
		await hacer();
		await conTope(lista, 15_000);
		await pausa(300);
	};
	await cargar(async () => {
		const r = await pedir("Page.navigate", { url });
		if (r.errorText) throw new Error(`No se pudo abrir ${url}: ${r.errorText}`);
	});

	const evaluar = async (funcion, ...datos) => {
		const r = await pedir("Runtime.evaluate", { expression: `(${typeof funcion === "function" ? funcion : `() => (${funcion})`})(...${JSON.stringify(datos)})`, awaitPromise: true, returnByValue: true });
		if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] ?? r.exceptionDetails.text);
		return r.result.value;
	};
	const dentro = async (cuerpo, ...datos) => {
		const r = await pedir("Runtime.evaluate", { expression: `((p, ...d) => { ${cuerpo} })(${EN_LA_PAGINA}, ...${JSON.stringify(datos)})`, awaitPromise: true, returnByValue: true });
		if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] ?? r.exceptionDetails.text);
		return r.result.value;
	};
	const esperar = async (mirar, queja, ms = ESPERA_MS) => {
		for (const hasta = Date.now() + ms; ; await pausa(60)) {
			const v = await mirar();
			if (v) return v;
			if (Date.now() > hasta) throw new Error(queja);
		}
	};
	const punto = (que, n) =>
		esperar(
			() => dentro("const n = p.buscar(d[0], d[1]); if (!n || n.matches(':disabled')) return; n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = n.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };", que, n),
			`No encontré «${que}» a la vista (o está apagado).`,
		);
	const clic = async (que, n = 0) => {
		const { x, y } = await punto(que, n);
		for (const type of ["mousePressed", "mouseReleased"]) await pedir("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
		await pausa(80);
	};
	const TECLAS = { Enter: 13, Escape: 27, Tab: 9, Backspace: 8, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39 };
	const tecla = async (key) => {
		const datos = { key, code: key, windowsVirtualKeyCode: TECLAS[key] ?? key.toUpperCase().charCodeAt(0), ...(key === "Enter" ? { text: "\r" } : {}) };
		await pedir("Input.dispatchKeyEvent", { type: datos.text ? "keyDown" : "rawKeyDown", ...datos });
		await pedir("Input.dispatchKeyEvent", { type: "keyUp", ...datos });
		await pausa(80);
	};
	const escribir = async (donde, texto, n = 0) => {
		const lista = await dentro("return p.buscar(d[0], d[1])?.tagName === 'SELECT';", donde, n);
		if (lista) {
			await punto(donde, n);
			await dentro("const n = p.buscar(d[0], d[1]); const o = [...n.options].find((x) => (x.value === d[2] || p.plano(x.textContent) === d[2]) && !x.disabled && !x.parentElement.disabled); if (!o) throw new Error('No hay esa opción en la lista, o está apagada'); n.selectedIndex = o.index; n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true }));", donde, n, String(texto));
			return;
		}
		await punto(donde, n);
		const conFormato = await dentro(`
			const hallado = p.buscar(d[0], d[1]), n = hallado?.closest("label")?.control ?? hallado, valor = d[2];
			if (n?.tagName !== "INPUT" || n.readOnly || !/^(date|time|datetime-local|month|week|color|range)$/.test(n.type)) return false;
			n.focus();
			const poner = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
			const antes = n.value;
			poner.call(n, valor);
			if (n.value !== valor) {
				poner.call(n, antes);
				throw new Error("Ese campo no acepta «" + valor + "»: una fecha va como 2026-12-24 y una hora como 10:30");
			}
			n.dispatchEvent(new Event("input", { bubbles: true }));
			n.dispatchEvent(new Event("change", { bubbles: true }));
			return true;
		`, donde, n, String(texto));
		if (conFormato) return;
		await clic(donde, n);
		await evaluar(() => document.activeElement?.select?.());
		await tecla("Backspace");
		await pedir("Input.insertText", { text: String(texto) });
		await pausa(80);
	};
	return {
		clic, tecla, escribir, evaluar, errores, afuera,
		ver: (texto, ms) => esperar(() => dentro("return p.plano(document.body.innerText).includes(p.plano(d[0]));", texto), `No apareció «${texto}».`, ms).then(() => true),
		seVe: (texto) => dentro("return p.plano(document.body.innerText).includes(p.plano(d[0]));", texto),
		texto: (que = "body") => dentro("const n = p.buscar(d[0]); return n ? p.plano(n.innerText || n.value) : undefined;", que),
		valor: (que) => dentro("return p.buscar(d[0])?.value;", que),
		recargar: () => cargar(() => pedir("Page.reload")),
		tamano: (w, h) => pedir("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }),
		foto: async (archivo) => {
			const { data } = await pedir("Page.captureScreenshot", { format: "png" });
			writeFileSync(archivo, Buffer.from(data, "base64"));
			return archivo;
		},
		revisar: () =>
			dentro(`
				const ancho = innerWidth, avisos = [];
				const sobra = document.documentElement.scrollWidth - ancho;
				if (sobra > 1) {
					const culpables = [...document.querySelectorAll("body *")].filter((n) => p.seVe(n) && n.getBoundingClientRect().right > ancho + 1).slice(0, 3).map((n) => n.tagName.toLowerCase() + (n.id ? "#" + n.id : "") + (typeof n.className === "string" && n.className ? "." + n.className.split(" ")[0] : ""));
					avisos.push("se desliza de lado " + sobra + " px: " + culpables.join(", "));
				}
				const botones = [...document.querySelectorAll("button,a[href],input,select,textarea")].filter(p.seVe);
				const sinNombre = botones.filter((n) => n.type !== "hidden" && !p.nombre(n) && !n.title && !n.querySelector("img[alt],title")).length;
				if (sinNombre) avisos.push(sinNombre + " controles sin nombre");
				const cortados = [...document.querySelectorAll("button,h1,h2,h3,label,th")].filter((n) => p.seVe(n) && n.scrollWidth > n.clientWidth + 2 && getComputedStyle(n).overflowX !== "visible" && getComputedStyle(n).display !== "inline").slice(0, 3).map((n) => "«" + p.nombre(n).slice(0, 30) + "»");
				if (cortados.length) avisos.push("texto cortado: " + cortados.join(", "));
				const chicos = botones.filter((n) => n.tagName === "BUTTON").filter((n) => { const r = n.getBoundingClientRect(); return r.height < 24 || r.width < 24; }).length;
				if (chicos) avisos.push(chicos + " botones de menos de 24 px");
				return avisos;
			`),
		cerrar: async () => {
			chrome.oyentes.delete(oye);
			await chrome.pedir("Target.closeTarget", { targetId }).catch(() => {});
		},
	};
}

export async function mirar({ pagina, pasos, tamanos, salida }, decir = console.log) {
	const url = direccionDe(pagina);
	const carpeta = salida ? resolve(salida) : mkdtempSync(join(tmpdir(), "nzc-fotos-"));
	mkdirSync(carpeta, { recursive: true });
	const nombre = basename(new URL(url).pathname, extname(new URL(url).pathname)).replace(/%20|[^\w.]+/g, "_") || "pagina";
	const chrome = await abrirChrome();
	let fallas = 0;
	const contar = (p) => {
		for (const e of new Set(p.errores)) decir(`  ✖ ${e}`);
		for (const u of [...p.afuera].slice(0, 5)) decir(`  ✖ pide algo a internet: ${u}`);
		fallas += p.errores.length + p.afuera.size;
	};
	try {
		if (pasos) {
			const p = await abrirPagina(chrome, url, tamanos[0]);
			const comprobar = (que, ok, detalle) => {
				if (!ok) fallas++;
				decir(`  ${ok ? "✔" : "✖"} ${que}${!ok && detalle !== undefined ? `: ${typeof detalle === "string" ? detalle : JSON.stringify(detalle)}` : ""}`);
			};
			decir(`▶ ${basename(pasos)} · ${tamanos[0].ancho}x${tamanos[0].alto}`);
			try {
				await (await import(pathToFileURL(resolve(pasos)).href)).default({ ...p, pausa, comprobar, foto: async (n) => decir(`  foto: ${await p.foto(join(carpeta, `${String(n).replace(/[^\p{L}\p{N}_-]+/gu, "_")}.png`))}`) });
			} catch (e) {
				fallas++;
				decir(`  ✖ se detuvo: ${e.message}`);
				decir(`  foto: ${await p.foto(join(carpeta, "se_detuvo.png")).catch(() => "sin foto")}`);
			}
			contar(p);
			await p.cerrar();
		} else
			for (const t of tamanos) {
				const p = await abrirPagina(chrome, url, t);
				decir(`▶ ${t.ancho}x${t.alto}`);
				for (const a of await p.revisar()) decir(`  ⚠ ${a}`);
				contar(p);
				decir(`  foto: ${await p.foto(join(carpeta, `${nombre}_${t.ancho}x${t.alto}.png`))}`);
				await p.cerrar();
			}
	} finally {
		await chrome.cerrar();
	}
	decir(fallas ? `✖ ${fallas} con falla` : "✔ sin fallas");
	return fallas;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const o = leerArgumentos(process.argv.slice(2));
	if (!o.pagina || !o.tamanos.length) {
		console.log(AYUDA);
		process.exit(2);
	}
	const tope = setTimeout(async () => {
		console.log(`✖ pasó el tope de ${TOPE_MS / 1000} s: parte los pasos en dos archivos`);
		await conTope(chromeAbierto?.cerrar() ?? Promise.resolve(), 8000);
		process.exit(1);
	}, TOPE_MS);
	mirar(o)
		.catch((e) => {
			console.log(`✖ ${e.message}`);
			return 1;
		})
		.then((f) => {
			clearTimeout(tope);
			process.exitCode = f ? 1 : 0;
		});
}
