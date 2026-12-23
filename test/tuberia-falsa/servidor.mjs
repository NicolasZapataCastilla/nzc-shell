import { createServer } from "node:http";

export const MODELOS_FALSOS = [
	{ id: "falsa-alfa", familia: "familia-alfa" },
	{ id: "falsa-beta", familia: "familia-beta" },
];

const ERRORES = {
	429: { message: "Rate limit reached for requests", type: "rate_limit_error", code: "rate_limit_exceeded" },
	401: { message: "Incorrect API key provided", type: "invalid_request_error", code: "invalid_api_key" },
	400: { message: "This model's maximum context length is 1000 tokens.", type: "invalid_request_error", code: "context_length_exceeded" },
	500: { message: "The server had an error while processing your request.", type: "server_error", code: null },
};

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export async function abrirTuberiaFalsa({ guion = [], consumo, saldo } = {}) {
	const pasos = [...guion];
	const pedidos = [];
	const estado = { consumo, saldo };

	const cabecerasDeConsumo = () => {
		const h = {};
		const [primera, segunda] = estado.consumo?.ventanas ?? [];
		for (const [tipo, v] of [["primary", primera], ["secondary", segunda]]) {
			if (!v) continue;
			h[`x-codex-${tipo}-used-percent`] = String(v.uso);
			h[`x-codex-${tipo}-window-minutes`] = String(v.minutos);
			if (v.reinicio) h[`x-codex-${tipo}-reset-at`] = String(v.reinicio);
		}
		return h;
	};

	const json = (res, codigo, cuerpo, extra = {}) => {
		res.writeHead(codigo, { "content-type": "application/json", ...cabecerasDeConsumo(), ...extra });
		res.end(JSON.stringify(cuerpo));
	};

	const siguientePaso = (modelo) => {
		const i = pasos.findIndex((p) => !p.modelo || p.modelo === modelo);
		return i === -1 ? { texto: `Respuesta de ${modelo}.` } : pasos.splice(i, 1)[0];
	};

	const responder = async (req, res, cuerpo) => {
		const modelo = cuerpo.model;
		pedidos.push({ modelo, mensajes: cuerpo.messages ?? [], herramientas: (cuerpo.tools ?? []).map((t) => t.function?.name), definiciones: cuerpo.tools ?? [], stream: !!cuerpo.stream });
		if (!MODELOS_FALSOS.some((m) => m.id === modelo)) return json(res, 404, { error: { message: `The model ${modelo} does not exist`, type: "invalid_request_error", code: "model_not_found" } });
		const tomado = siguientePaso(modelo);
		const paso = tomado.segun ? { demora: tomado.demora, ...tomado.segun(cuerpo.messages ?? []) } : tomado;
		if (paso.demora) await esperar(paso.demora);
		if (paso.corte) return req.socket.destroy();
		if (paso.error) return json(res, paso.error, { error: ERRORES[paso.error] ?? ERRORES[500] });

		const id = `falsa-${pedidos.length}`;
		const creado = Math.floor(Date.now() / 1000);
		const uso = { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110 };
		const llamada = paso.herramienta ? { id: `llamada-${pedidos.length}`, type: "function", function: { name: paso.herramienta.nombre, arguments: JSON.stringify((typeof paso.herramienta.argumentos === "function" ? paso.herramienta.argumentos(cuerpo.messages ?? []) : paso.herramienta.argumentos) ?? {}) } } : undefined;
		const fin = llamada ? "tool_calls" : "stop";

		if (!cuerpo.stream) {
			const mensaje = llamada ? { role: "assistant", content: null, tool_calls: [llamada] } : { role: "assistant", content: paso.texto ?? "" };
			return json(res, 200, { id, object: "chat.completion", created: creado, model: modelo, choices: [{ index: 0, message: mensaje, finish_reason: fin }], usage: uso });
		}
		res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", ...cabecerasDeConsumo() });
		const enviar = (delta, finish_reason = null) => res.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", created: creado, model: modelo, choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
		enviar({ role: "assistant", content: "" });
		if (llamada) enviar({ tool_calls: [{ index: 0, ...llamada }] });
		else for (const parte of (paso.texto ?? "").match(/.{1,12}/gs) ?? []) enviar({ content: parte });
		enviar({}, fin);
		res.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", created: creado, model: modelo, choices: [], usage: uso })}\n\n`);
		res.end("data: [DONE]\n\n");
	};

	const servidor = createServer((req, res) => {
		let texto = "";
		req.on("data", (d) => (texto += d));
		req.on("end", () => {
			const ruta = (req.url ?? "").split("?")[0];
			if (req.method === "GET" && ruta === "/v1/models") return json(res, 200, { object: "list", data: MODELOS_FALSOS.map((m) => ({ id: m.id, object: "model", owned_by: m.familia })) });
			if (req.method === "GET" && ruta === "/backend-api/wham/usage") {
				const [p, s] = estado.consumo?.ventanas ?? [];
				const ventana = (v) => (v ? { used_percent: v.uso, limit_window_seconds: v.minutos * 60, reset_at: v.reinicio } : null);
				return json(res, 200, { plan_type: "falsa", rate_limit: { primary_window: ventana(p), secondary_window: ventana(s) } });
			}
			if (req.method === "GET" && ruta === "/user/balance") {
				if (estado.saldo === undefined) return json(res, 404, { error: { message: "Not found" } });
				return json(res, 200, { is_available: estado.saldo > 0, balance_infos: [{ currency: "USD", total_balance: estado.saldo.toFixed(2), granted_balance: "0.00", topped_up_balance: estado.saldo.toFixed(2) }] });
			}
			if (req.method === "POST" && ruta === "/v1/chat/completions") {
				let cuerpo;
				try { cuerpo = JSON.parse(texto || "{}"); } catch { return json(res, 400, { error: { message: "Invalid JSON", type: "invalid_request_error" } }); }
				return void responder(req, res, cuerpo).catch(() => res.destroy());
			}
			json(res, 404, { error: { message: `Unknown route ${ruta}` } });
		});
	});

	await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
	const url = `http://127.0.0.1:${servidor.address().port}`;
	return {
		url,
		base: `${url}/v1`,
		pedidos,
		sumarGuion: (...nuevos) => pasos.push(...nuevos),
		cambiarConsumo: (c) => (estado.consumo = c),
		cambiarSaldo: (s) => (estado.saldo = s),
		cerrar: () => new Promise((r) => { servidor.closeAllConnections?.(); servidor.close(() => r()); }),
	};
}
