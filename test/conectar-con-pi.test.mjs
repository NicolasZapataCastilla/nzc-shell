import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conectarConPi, desconectarConPi, elegirYConectar, identificadorDelEquipo, interaccionDeEntrada, opcionesDeConexion, OTRO_PROVEEDOR, runtimeDe, todasLasConexiones } from "../lib/cuentas/conectar-con-pi.ts";
import { borrar } from "../lib/borrar.ts";

const proveedores = [
	{ id: "anthropic", name: "Anthropic", auth: { oauth: { isSubscription: true }, apiKey: { login: () => {} } } },
	{ id: "openai", name: "OpenAI", auth: { oauth: { isSubscription: true, loginLabel: "Sign in with ChatGPT" }, apiKey: { login: () => {} } } },
	{ id: "openai-codex", name: "OpenAI Codex (legacy)", auth: { oauth: { isSubscription: true } } },
	{ id: "deepseek", name: "DeepSeek", auth: { apiKey: { login: () => {} } } },
	{ id: "amazon-bedrock", name: "Amazon Bedrock", auth: { apiKey: {} } },
];

test("ofrece ChatGPT como suscripción, por la conexión de Codex que deja leer su consumo, y las claves de API más usadas; lo demás queda en la lista completa de Pi", () => {
	assert.deepEqual(opcionesDeConexion(proveedores).map((o) => `${o.id}:${o.tipo}`), ["openai-codex:oauth", "deepseek:api_key", "openai:api_key", "anthropic:api_key"]);
	assert.deepEqual(opcionesDeConexion(proveedores, "oauth").map((o) => o.etiqueta), ["ChatGPT · suscripción Plus o Pro, entras con tu cuenta"]);
	assert.deepEqual(opcionesDeConexion(proveedores, "api_key").map((o) => o.etiqueta), ["DeepSeek · clave de API", "OpenAI · clave de API", "Anthropic · clave de API"]);
	assert.deepEqual(opcionesDeConexion([]), [], "sin proveedores no ofrece nada");
	const sinCodex = proveedores.filter((p) => p.id !== "openai-codex");
	assert.deepEqual(opcionesDeConexion(sinCodex, "oauth").map((o) => `${o.id}:${o.etiqueta}`), ["openai:ChatGPT · suscripción Plus o Pro, entras con tu cuenta"], "si Pi deja de traer la conexión de Codex, ChatGPT entra por la vigente");
});

test("toma el runtime de Pi solo si sabe entrar", () => {
	assert.equal(runtimeDe(undefined), undefined);
	assert.equal(runtimeDe({ runtime: { getProviders: () => [] } }), undefined);
	const r = { getProviders: () => [], login: async () => ({}) };
	assert.equal(runtimeDe({ runtime: r }), r);
});

test("el identificador del equipo es el de Pi si existe; si no, uno propio que se guarda y se repite", () => {
	const dir = mkdtempSync(join(tmpdir(), "nzc-id-equipo-"));
	try {
		writeFileSync(join(dir, "settings.json"), JSON.stringify({ deviceId: "6F9619FF-8B86-D011-B42D-00C04FC964FF" }));
		assert.equal(identificadorDelEquipo(dir), "6F9619FF-8B86-D011-B42D-00C04FC964FF");
		writeFileSync(join(dir, "settings.json"), JSON.stringify({}));
		const propio = identificadorDelEquipo(dir);
		assert.match(propio, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
		assert.equal(identificadorDelEquipo(dir), propio, "se repite");
		assert.equal(JSON.parse(readFileSync(join(dir, "settings.json"), "utf8")).deviceId, undefined, "no toca los ajustes de Pi");
	} finally {
		borrar(dir, { carpeta: true });
	}
});

const uiFalsa = (respuestas = {}) => {
	const vista = { avisos: [], pedidos: [], elegidos: [], enlaces: [] };
	return {
		vista,
		ui: {
			elegir: async (titulo, opciones) => { vista.elegidos.push({ titulo, opciones }); return respuestas.elegir?.(opciones); },
			pedir: async (titulo, signal) => { vista.pedidos.push(titulo); return respuestas.pedir?.(titulo, signal); },
			conEnlace: async (titulo, o) => { vista.enlaces.push({ titulo, enlace: o.enlace(), campo: o.campo === true }); return respuestas.conEnlace?.(o); },
			avisar: (texto, tipo = "info") => vista.avisos.push([tipo, texto]),
		},
	};
};

test("la dirección para entrar se deja en el chat para copiarla, sin abrir el navegador", () => {
	const { ui, vista } = uiFalsa();
	const i = interaccionDeEntrada(ui, "ChatGPT", new AbortController().signal);
	i.notify({ type: "auth_url", url: "https://auth.example/entrar" });
	assert.equal(vista.avisos[0][1], "Para entrar en ChatGPT, copia este enlace y ábrelo en tu navegador:\nhttps://auth.example/entrar");
	i.notify({ type: "device_code", userCode: "ABCD-1234", verificationUri: "https://auth.example/codigo" });
	assert.match(vista.avisos[1][1], /https:\/\/auth\.example\/codigo\nEscribe ahí este código: ABCD-1234/);
	i.notify({ type: "progress", message: "Exchanging authorization code for tokens..." });
	assert.match(vista.avisos[2][1], /Terminando de conectar ChatGPT/);
});

test("las preguntas de Pi se contestan con clics y en español; cancelar corta la entrada", async () => {
	const { ui, vista } = uiFalsa({ elegir: (o) => o[1], pedir: (t) => (t.includes("clave") ? "  sk-prueba  " : undefined) });
	const i = interaccionDeEntrada(ui, "DeepSeek", new AbortController().signal);
	assert.equal(await i.prompt({ type: "select", message: "Choose", options: [{ id: "a", label: "Uno" }, { id: "b", label: "Dos", description: "el segundo" }] }), "b");
	assert.deepEqual(vista.elegidos[0].opciones, ["Uno", "Dos · el segundo"]);
	assert.equal(await i.prompt({ type: "secret", message: "API key" }), "sk-prueba");
	assert.match(vista.pedidos[0], /Pega tu clave de API de DeepSeek/);
	await assert.rejects(i.prompt({ type: "manual_code", message: "paste" }), /Login cancelled/);
	assert.match(vista.pedidos[1], /Copia el enlace y ábrelo en tu navegador/);
	const vacia = interaccionDeEntrada(uiFalsa({ pedir: () => "   " }).ui, "DeepSeek", new AbortController().signal);
	await assert.rejects(vacia.prompt({ type: "secret", message: "API key" }), /Login cancelled/);
});

test("con un enlace a la vista, la ventana trae el botón para copiarlo y el campo para pegar la dirección final", async () => {
	const { ui, vista } = uiFalsa({ conEnlace: () => " https://localhost/fin " });
	const i = interaccionDeEntrada(ui, "ChatGPT", new AbortController().signal);
	i.notify({ type: "auth_url", url: "https://auth.example/entrar" });
	assert.equal(await i.prompt({ type: "manual_code", message: "paste" }), "https://localhost/fin");
	assert.equal(vista.enlaces[0].enlace, "https://auth.example/entrar");
	assert.equal(vista.enlaces[0].campo, true);
	assert.deepEqual(vista.pedidos, []);
});

test("con un código para escribir en la página, la ventana se cierra sola al terminar y cerrarla antes cancela la entrada", async () => {
	const opcion = { id: "x", nombre: "Copilot", tipo: "oauth", etiqueta: "Copilot" };
	const aviso = { type: "device_code", userCode: "ABCD-1234", verificationUri: "https://auth.example/codigo" };
	let cerrada = false;
	const sola = uiFalsa({ conEnlace: (o) => new Promise((r) => o.signal.addEventListener("abort", () => { cerrada = true; r(undefined); })) });
	const entra = { getProviders: () => [], login: async (_id, _tipo, i) => { i.notify(aviso); return {}; } };
	assert.equal(await conectarConPi(entra, sola.ui, opcion, () => "equipo-1"), "conectada");
	assert.equal(cerrada, true);
	assert.deepEqual(sola.vista.enlaces.map((e) => [e.enlace, e.campo]), [["https://auth.example/codigo", false]]);
	assert.match(sola.vista.enlaces[0].titulo, /ABCD-1234/);

	const espera = { getProviders: () => [], login: (_id, _tipo, i) => new Promise((_r, mal) => { i.signal.addEventListener("abort", () => mal(new Error("Login cancelled"))); i.notify(aviso); }) };
	assert.equal(await conectarConPi(espera, uiFalsa().ui, opcion, () => "equipo-1"), "cancelada");
});

test("conectar llama a Pi con el nombre de nzc-shell y el identificador del equipo, y dice cómo terminó", async () => {
	const llamadas = [];
	const runtime = { getProviders: () => proveedores, login: async (id, tipo, interaccion, opciones) => { llamadas.push({ id, tipo, agente: opciones.agentName, equipo: opciones.getDeviceId() }); interaccion.notify({ type: "info", message: "hola" }); return {}; } };
	const { ui, vista } = uiFalsa();
	const opcion = opcionesDeConexion(proveedores, "oauth")[0];
	assert.equal(await conectarConPi(runtime, ui, opcion, () => "equipo-1"), "conectada");
	assert.deepEqual(llamadas, [{ id: "openai-codex", tipo: "oauth", agente: "nzc-shell", equipo: "equipo-1" }]);
	assert.match(vista.avisos.at(-1)[1], /ChatGPT quedó conectada/);

	const cancelado = { ...runtime, login: async () => { throw new Error("Login cancelled"); } };
	assert.equal(await conectarConPi(cancelado, ui, opcion, () => "equipo-1"), "cancelada");
	assert.match(vista.avisos.at(-1)[1], /Se canceló/);

	const roto = { ...runtime, login: async () => { throw new Error("Port 1455 is in use"); } };
	assert.equal(await conectarConPi(roto, ui, opcion, () => "equipo-1"), "fallo");
	assert.deepEqual(vista.avisos.at(-1), ["error", "No se pudo conectar ChatGPT: Port 1455 is in use"]);
});

test("la lista completa trae, con clics, todo proveedor con el que Pi sabe entrar que no está en la lista corta, por nombre", () => {
	assert.deepEqual(todasLasConexiones(proveedores).map((o) => o.etiqueta), ["Anthropic · entras con tu cuenta", "OpenAI · entras con tu cuenta"]);
	assert.deepEqual(todasLasConexiones(proveedores, "api_key"), [], "las claves destacadas ya están en la lista corta y Bedrock no se conecta con una clave pegada");
	const mas = [...proveedores, { id: "groq", name: "Groq", auth: { apiKey: { login: () => {} } } }];
	assert.deepEqual(todasLasConexiones(mas, "api_key").map((o) => `${o.id}:${o.tipo}`), ["groq:api_key"]);
});

const runtimeFalso = (llamadas, guardadas = []) => ({
	getProviders: () => proveedores,
	getProvider: (id) => proveedores.find((p) => p.id === id),
	login: async (id, tipo) => { llamadas.push(["login", id, tipo]); return {}; },
	listCredentials: async () => guardadas,
	logout: async (id) => { llamadas.push(["logout", id]); },
});

test("«Otro proveedor…» abre la lista completa con clics, sin escribir /login: elegir uno conecta, y ‹ Volver regresa a la lista corta", async () => {
	const llamadas = [];
	const elecciones = [OTRO_PROVEEDOR, "‹ Volver", OTRO_PROVEEDOR, "OpenAI · entras con tu cuenta"];
	const { ui, vista } = uiFalsa({ elegir: () => elecciones.shift() });
	const r = await elegirYConectar(runtimeFalso(llamadas), ui, "Conectar una cuenta", {}, () => "equipo-1");
	assert.deepEqual(r, { como: "conectada", id: "openai" });
	assert.deepEqual(llamadas, [["login", "openai", "oauth"]]);
	assert.deepEqual(vista.elegidos.map((e) => e.titulo), ["Conectar una cuenta", "Todos los proveedores", "Conectar una cuenta", "Todos los proveedores"]);
	assert.equal(vista.elegidos[1].opciones[0], "‹ Volver");
	assert.ok(!vista.elegidos[0].opciones.some((o) => o.includes("teclado")), "ya no manda al teclado");
});

test("desconectar lista con clics las cuentas guardadas en Pi y quita la elegida; sin cuentas guardadas, lo dice", async () => {
	const llamadas = [];
	const { ui, vista } = uiFalsa({ elegir: (o) => o.find((x) => x.startsWith("DeepSeek")) });
	const runtime = runtimeFalso(llamadas, [{ providerId: "openai-codex", type: "oauth" }, { providerId: "deepseek", type: "api_key" }]);
	assert.equal(await desconectarConPi(runtime, ui, "Desconectar una cuenta"), "desconectada");
	assert.deepEqual(vista.elegidos[0].opciones, ["‹ Volver", "DeepSeek · clave de API", "OpenAI Codex (legacy) · cuenta"]);
	assert.deepEqual(llamadas, [["logout", "deepseek"]]);
	assert.match(vista.avisos.at(-1)[1], /DeepSeek quedó desconectada/);

	const nada = uiFalsa();
	assert.equal(await desconectarConPi(runtimeFalso([], []), nada.ui, "Desconectar una cuenta"), "nada");
	assert.match(nada.vista.avisos.at(-1)[1], /No hay cuentas guardadas/);

	const volver = uiFalsa({ elegir: (o) => o[0] });
	assert.equal(await desconectarConPi(runtime, volver.ui, "Desconectar una cuenta"), "volver");
});

test("un campo opcional o con valor por defecto puede ir vacío; cerrar la ventana sigue cancelando", async () => {
	const { ui, vista } = uiFalsa({ pedir: () => "" });
	const i = interaccionDeEntrada(ui, "llama.cpp", new AbortController().signal);
	assert.equal(await i.prompt({ type: "text", message: "llama.cpp server URL", placeholder: "http://127.0.0.1:8080" }), "");
	assert.match(vista.pedidos[0], /Dirección del servidor de llama\.cpp/);
	assert.equal(await i.prompt({ type: "secret", message: "API key (optional)" }), "");
	assert.match(vista.pedidos[1], /opcional/);
	await assert.rejects(i.prompt({ type: "secret", message: "API key" }), /Login cancelled/, "una clave obligatoria vacía cancela");
	const cerrada = interaccionDeEntrada(uiFalsa({ pedir: () => undefined }).ui, "llama.cpp", new AbortController().signal);
	await assert.rejects(cerrada.prompt({ type: "secret", message: "API key (optional)" }), /Login cancelled/);
});
