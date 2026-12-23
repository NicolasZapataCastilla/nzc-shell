import { spawn, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, rmdirSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { borrarTodo } from "./borrar.mjs";
import { huellaDe, leerRecibo, quitarEntrada } from "./recibo.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
export const MARCA = ".nzc-shell";
export const TEXTO_DE_LA_MARCA = "nzc-shell\n";
export const PIEZAS = ["bin", "versiones", "actual.txt", "anterior.txt", "cache", "chrome", "terminal", "letra", "handy", "revisor", "recibo.json"];
const POWERSHELL = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");

const esEnlace = (ruta) => {
	try {
		return lstatSync(ruta).isSymbolicLink();
	} catch {
		return false;
	}
};
const megasDe = (ruta) => {
	let bytes = 0;
	const sumar = (r) => {
		const info = lstatSync(r);
		if (info.isSymbolicLink()) return;
		if (info.isDirectory()) for (const n of readdirSync(r)) sumar(join(r, n));
		else bytes += info.size;
	};
	try {
		sumar(ruta);
	} catch {
	}
	return Math.round(bytes / (1024 * 1024));
};
const dentroDe = (ruta, carpeta) => {
	const r = relative(resolve(carpeta), resolve(ruta));
	return r === "" || (!r.startsWith("..") && !isAbsolute(r));
};

export function probarCarpeta(carpeta) {
	let info;
	try {
		info = lstatSync(carpeta);
	} catch {
		return `no hay una instalación de nzc-shell en ${carpeta}`;
	}
	if (info.isSymbolicLink()) return `${carpeta} es un enlace a otra carpeta: no se toca`;
	if (!info.isDirectory()) return `${carpeta} no es una carpeta: no se toca`;
	let marca = "";
	try {
		marca = readFileSync(join(carpeta, MARCA), "utf8");
	} catch {
	}
	if (marca !== TEXTO_DE_LA_MARCA) return `${carpeta} no tiene la marca de nzc-shell (${MARCA}): no se toca`;
	return undefined;
}

export function procesosEnLaCarpeta(carpeta) {
	if (process.platform !== "win32") return [];
	const r = spawnSync(POWERSHELL, ["-NoProfile", "-NonInteractive", "-Command", "Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($env:NZC_CARPETA_BUSCADA, [StringComparison]::OrdinalIgnoreCase) } | Select-Object ProcessId, Name, ExecutablePath | ConvertTo-Json -Compress"], {
		encoding: "utf8",
		windowsHide: true,
		env: { ...process.env, NZC_CARPETA_BUSCADA: carpeta.replace(/[\\/]+$/, "") + sep },
		timeout: 60_000,
	});
	const texto = (r.stdout ?? "").trim();
	if (!texto) return [];
	const lista = [JSON.parse(texto)].flat();
	return lista.filter((p) => p.ProcessId !== process.pid).map((p) => ({ pid: p.ProcessId, nombre: p.Name, ruta: p.ExecutablePath }));
}

export function quitarDelPath({ entrada, separador, ubicacion }) {
	const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(AQUI, "..", "lanzador", "quitar-del-path.ps1"), "-Carpeta", entrada];
	if (ubicacion) args.push("-Ubicacion", ubicacion);
	if (separador === "no") args.push("-SinSeparador");
	const r = spawnSync(POWERSHELL, args, { encoding: "utf8", windowsHide: true, timeout: 60_000 });
	const salida = (r.stdout ?? "").trim();
	if (r.status !== 0 || !/^(quitada|no estaba)$/.test(salida)) throw new Error(`no se pudo quitar ${entrada} del PATH: ${(r.stderr ?? "").trim() || salida}`);
	return salida;
}

export function quitarRegla({ nombre, programa }) {
	const existe = () => (spawnSync("netsh", ["advfirewall", "firewall", "show", "rule", `name=${nombre}`, "verbose"], { encoding: "utf8", windowsHide: true }).stdout ?? "").toLowerCase().includes(programa.toLowerCase());
	if (!existe()) return true;
	const texto = (t) => `'${t.replaceAll("'", "''")}'`;
	const comando = `Get-NetFirewallRule -DisplayName ${texto(nombre)} | Where-Object { ($_ | Get-NetFirewallApplicationFilter).Program -eq ${texto(programa)} } | Remove-NetFirewallRule`;
	const codificado = Buffer.from(comando, "utf16le").toString("base64");
	spawnSync(POWERSHELL, ["-NoProfile", "-Command", `Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-EncodedCommand','${codificado}'`], { windowsHide: true });
	return !existe();
}

export function programarBorrado({ rutas, pids, carpeta }) {
	const script = [
		"$pids = @($env:NZC_BORRAR_PIDS -split ';' | Where-Object { $_ })",
		"$hasta = (Get-Date).AddMinutes(5)",
		"while ((Get-Date) -lt $hasta -and @($pids | Where-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue }).Count) { Start-Sleep -Milliseconds 300 }",
		"Start-Sleep -Milliseconds 500",
		"foreach ($r in @($env:NZC_BORRAR_RUTAS -split '\\|' | Where-Object { $_ })) {",
		"  try { if ([IO.Directory]::Exists($r)) { [IO.Directory]::Delete($r, $true) } elseif ([IO.File]::Exists($r)) { [IO.File]::Delete($r) } } catch { }",
		"}",
		"$c = $env:NZC_BORRAR_CARPETA",
		"if ($c -and [IO.Directory]::Exists($c) -and -not @([IO.Directory]::GetFileSystemEntries($c) | Where-Object { [IO.Path]::GetFileName($_) -ne '.nzc-shell' }).Count) {",
		"  try { [IO.File]::Delete((Join-Path $c '.nzc-shell')); [IO.Directory]::Delete($c) } catch { }",
		"}",
	].join("\n");
	const codificado = Buffer.from(script, "utf16le").toString("base64");
	const cmd = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "cmd.exe");
	const hijo = spawn(cmd, ["/d", "/c", `start "" "${POWERSHELL}" -NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand ${codificado}`], {
		detached: true,
		stdio: "ignore",
		windowsHide: true,
		windowsVerbatimArguments: true,
		env: { ...process.env, NZC_BORRAR_PIDS: pids.join(";"), NZC_BORRAR_RUTAS: rutas.join("|"), NZC_BORRAR_CARPETA: carpeta ?? "" },
	});
	hijo.unref();
	return hijo.pid;
}

export function planDeDesinstalar({ carpeta, casa, procesos = procesosEnLaCarpeta }) {
	const motivo = probarCarpeta(carpeta);
	if (motivo) return { ok: false, motivo };
	const abiertos = procesos(carpeta);
	if (abiertos.length) return { ok: false, motivo: `hay programas abiertos desde la carpeta de nzc-shell: ${abiertos.map((p) => `${p.nombre} (${p.pid})`).join(", ")}. Cierra nzc-shell en todas sus ventanas y vuelve a probar` };
	const { entradas } = leerRecibo(carpeta);
	const quitar = [];
	const quedan = [];
	if (entradas.path) quitar.push({ tipo: "path", texto: `la línea ${entradas.path.entrada} del PATH de tu usuario` });
	else quedan.push(`el PATH de tu usuario: el recibo no anota una línea de nzc-shell; si sumaste ${join(carpeta, "bin")} a mano, quítala tú`);
	if (entradas.fragmento) quitar.push({ tipo: "fragmento", texto: `el perfil de nzc-shell en Windows Terminal (${entradas.fragmento.carpeta})` });
	if (entradas.cortafuegos) quitar.push({ tipo: "cortafuegos", texto: `la regla del cortafuegos «${entradas.cortafuegos.nombre}» (Windows pide permiso de administrador)` });
	const piezas = [];
	for (const nombre of readdirSync(carpeta)) {
		if (nombre === MARCA) continue;
		const ruta = join(carpeta, nombre);
		if (PIEZAS.includes(nombre) && !esEnlace(ruta)) piezas.push(ruta);
		else quedan.push(`${ruta}: no es de la instalación${esEnlace(ruta) ? " (es un enlace)" : ""}; se deja`);
	}
	quitar.push({ tipo: "carpeta", texto: `la carpeta de nzc-shell, ${carpeta}, con sus versiones y programas (unos ${megasDe(carpeta)} MB)`, piezas });
	if (entradas.chrome) quedan.push("Google Chrome, que el instalador puso a tu pedido: si no lo usas, desinstálalo desde Configuración → Aplicaciones");
	const datos = join(casa, ".organizacion-agentica");
	const hayDatos = existsSync(datos) && !esEnlace(datos);
	const memoria = join(casa, ".engram");
	if (existsSync(memoria)) quedan.push(`la memoria de antes, en ${memoria} (es la carpeta de Engram; no se toca)`);
	return { ok: true, carpeta, quitar, quedan, datos: hayDatos ? datos : undefined };
}

export function textoDelPlan(plan, { conDatos = false } = {}) {
	if (!plan.ok) return [`No se puede desinstalar: ${plan.motivo}.`];
	const lineas = ["Desinstalar nzc-shell", "", "Se quita:", ...plan.quitar.map((q) => `  * ${q.texto}`)];
	if (plan.datos && conDatos) lineas.push(`  * tus datos de nzc-shell, en ${plan.datos} (ajustes, sesiones, cuentas conectadas y la memoria general)`);
	const quedan = [...plan.quedan];
	if (plan.datos && !conDatos) quedan.unshift(`tus datos de nzc-shell, en ${plan.datos} (ajustes, sesiones, cuentas conectadas y la memoria general): se pregunta aparte, y por omisión quedan`);
	if (quedan.length) lineas.push("", "Queda:", ...quedan.map((q) => `  * ${q}`));
	lineas.push("", "No cambia: tus programas (Git, Node.js, Claude Code), su configuración ni tus proyectos.");
	return lineas;
}

export function desinstalar({ plan, conDatos = false, acciones = {}, pids = [process.pid, process.ppid], enUso = resolve(process.execPath, "..", "..") }) {
	const { quitarDelPath: path = quitarDelPath, quitarRegla: regla = quitarRegla, programarBorrado: programar = programarBorrado } = acciones;
	const carpeta = plan.carpeta;
	const { entradas } = leerRecibo(carpeta);
	const hecho = [];
	const quedan = [];
	if (entradas.path) {
		const r = path(entradas.path);
		if (r === "quitada") hecho.push(`quitada del PATH: ${entradas.path.entrada}`);
		else quedan.push(`la línea ${entradas.path.entrada} ya no estaba en tu PATH (la cambiaste o la quitaste): revisa tu PATH`);
		quitarEntrada(carpeta, "path");
	}
	if (entradas.fragmento) {
		const { carpeta: fragmento, archivos } = entradas.fragmento;
		for (const [nombre, huella] of Object.entries(archivos ?? {})) {
			if (nombre !== basename(nombre) || nombre === "..") continue;
			const ruta = join(fragmento, nombre);
			if (!existsSync(ruta)) continue;
			if (esEnlace(ruta) || huellaDe(ruta) !== huella) quedan.push(`${ruta}: lo cambiaste después de instalar; se deja`);
			else if (!intentarBorrar(ruta)) quedan.push(`${ruta}: no se pudo borrar (¿Windows Terminal lo tiene abierto?); bórralo a mano`);
		}
		try {
			if (existsSync(fragmento) && !readdirSync(fragmento).length) rmdirSync(fragmento);
		} catch {
		}
		hecho.push("quitado el perfil de nzc-shell en Windows Terminal");
		quitarEntrada(carpeta, "fragmento");
	}
	if (entradas.cortafuegos) {
		if (regla(entradas.cortafuegos)) hecho.push(`quitada la regla del cortafuegos «${entradas.cortafuegos.nombre}»`);
		else quedan.push(`la regla del cortafuegos «${entradas.cortafuegos.nombre}»: no se dio el permiso; quítala como administrador desde «Firewall de Windows Defender con seguridad avanzada», reglas de salida`);
		quitarEntrada(carpeta, "cortafuegos");
	}
	const despues = [];
	const correDesdeAca = Boolean(enUso) && dentroDe(enUso, carpeta);
	const piezas = plan.quitar.find((q) => q.tipo === "carpeta")?.piezas ?? [];
	for (const ruta of piezas) {
		if (correDesdeAca && ruta === join(carpeta, "versiones")) {
			for (const v of readdirSync(ruta)) {
				const version = join(ruta, v);
				if (dentroDe(enUso, version)) despues.push(version);
				else borrarConDespues(version, despues);
			}
			despues.push(ruta);
		} else if (correDesdeAca && ruta === join(carpeta, "bin")) despues.push(ruta);
		else borrarConDespues(ruta, despues);
	}
	if (!despues.length) {
		const resto = readdirSync(carpeta).filter((n) => n !== MARCA);
		if (resto.length) quedan.push(`${carpeta} queda, con lo que no es de la instalación`);
		else if (intentarBorrar(join(carpeta, MARCA)) && intentarBorrar(carpeta)) hecho.push(`borrada la carpeta de nzc-shell, ${carpeta}`);
		else quedan.push(`${carpeta}: no se pudo borrar; bórrala a mano`);
	} else {
		programar({ rutas: despues, pids, carpeta });
		hecho.push(`borrada la carpeta de nzc-shell, ${carpeta} (lo que usa esta ventana se borra al cerrarse)`);
	}
	if (conDatos && plan.datos) {
		if (intentarBorrar(plan.datos)) hecho.push(`borrados tus datos de nzc-shell, ${plan.datos}`);
		else quedan.push(`tus datos de nzc-shell, en ${plan.datos}: no se pudieron borrar enteros (¿algún programa los usa?); bórralos a mano`);
	} else if (plan.datos) quedan.push(`tus datos de nzc-shell, en ${plan.datos}`);
	return { hecho, quedan: [...plan.quedan, ...quedan], programado: despues.length > 0 };
}

function intentarBorrar(ruta) {
	try {
		borrarTodo(ruta);
		return true;
	} catch {
		return false;
	}
}

function borrarConDespues(ruta, despues) {
	if (!intentarBorrar(ruta)) despues.push(ruta);
}

export async function preguntarEnConsola(texto) {
	const { createInterface } = await import("node:readline");
	return new Promise((listo) => {
		const rl = createInterface({ input: process.stdin, output: process.stdout });
		let respondida = false;
		rl.question(`${texto} `, (r) => {
			respondida = true;
			rl.close();
			listo(r.trim().toLowerCase());
		});
		rl.on("close", () => {
			if (!respondida) listo("");
		});
	});
}

export async function ordenDesinstalar(opciones, { carpeta, casa, mostrar = console.log, preguntar = preguntarEnConsola, procesos, acciones, enUso }) {
	const decir = (...lineas) => {
		for (const l of lineas) mostrar(l);
	};
	const conocidas = ["--revisar", "--si", "--con-datos"];
	const otra = opciones.find((o) => !conocidas.includes(o));
	if (otra) {
		decir(`nzc: no conozco la opción ${otra}. Uso: nzc desinstalar [--revisar] [--si] [--con-datos]`);
		return 2;
	}
	const revisar = opciones.includes("--revisar");
	const si = opciones.includes("--si");
	let conDatos = opciones.includes("--con-datos");
	const plan = planDeDesinstalar({ carpeta, casa, ...(procesos ? { procesos } : {}) });
	decir(...textoDelPlan(plan, { conDatos }));
	if (!plan.ok) return 1;
	if (revisar) {
		decir("", "Modo revisión: no se cambió nada.");
		return 0;
	}
	decir("");
	if (!si && (await preguntar("¿Desinstalar nzc-shell? Escribe s para desinstalar o n para salir:")) !== "s") {
		decir("No se desinstaló nada.");
		return 0;
	}
	if (!si && !conDatos && plan.datos) conDatos = (await preguntar(`¿Borrar también tus datos de nzc-shell (${plan.datos})? s o n; sin respuesta, quedan:`)) === "s";
	let r;
	try {
		r = desinstalar({ plan, conDatos, ...(acciones ? { acciones } : {}), ...(enUso !== undefined ? { enUso } : {}) });
	} catch (error) {
		decir(`No se desinstaló: ${ (error).message}. No se borró nada más.`);
		return 1;
	}
	decir("", "Hecho:", ...r.hecho.map((h) => `  * ${h}`));
	if (r.quedan.length) decir("", "Queda, para que lo veas tú:", ...r.quedan.map((q) => `  * ${q}`));
	decir("", "nzc-shell quedó desinstalado. Las terminales abiertas siguen viendo el PATH de antes hasta cerrarlas.");
	return 0;
}
