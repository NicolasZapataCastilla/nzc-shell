import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { respuestaPara } from "../config/claude-code/frenar-claves.mjs";
import { conHook } from "../config/claude-code/activar-hook.mjs";

const HOOK = fileURLToPath(new URL("../config/claude-code/frenar-claves.mjs", import.meta.url));
const clave = () => "sk-" + "Ab1".repeat(11);

test("un mensaje con clave se frena sin repetir el mensaje; uno sin clave pasa", () => {
	const r = respuestaPara(`usa esta ${clave()}`);
	assert.equal(r.decision, "block");
	assert.match(r.reason, /no se mandó a la IA/);
	assert.equal(r.hookSpecificOutput.suppressOriginalPrompt, true);
	assert.equal(respuestaPara("revisa la conexión de GitHub"), undefined);
});

test("el hook lee lo que manda Claude Code y deja pasar si la entrada no se entiende", () => {
	const { PI_CODING_AGENT: _fuera, ...env } = process.env;
	const frena = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ prompt: `clave ${clave()}` }), encoding: "utf8", env });
	assert.equal(frena.status, 0);
	assert.equal(JSON.parse(frena.stdout).decision, "block");
	const raro = spawnSync(process.execPath, [HOOK], { input: "no es json", encoding: "utf8", env });
	assert.equal(raro.status, 0);
	assert.equal(raro.stdout, "");
	const puente = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ prompt: `clave ${clave()}` }), encoding: "utf8", env: { ...env, PI_CODING_AGENT: "1" } });
	assert.equal(puente.stdout, "", "con el puente de Pi el mensaje ya llega limpio");
});

test("conHook suma el hook una sola vez y conserva lo demás", () => {
	const antes = { model: "x", hooks: { Stop: [{ hooks: [{ type: "command", command: "a" }] }] } };
	const despues = conHook(antes, "E:/nzc/config/claude-code");
	assert.equal(despues.model, "x");
	assert.deepEqual(despues.hooks.Stop, antes.hooks.Stop);
	assert.equal(despues.hooks.UserPromptSubmit.length, 1);
	assert.match(despues.hooks.SessionStart[0].hooks[0].command, /recordar-odd\.mjs/);
	assert.equal(conHook(despues), undefined);
	const soloClaves = { hooks: { UserPromptSubmit: despues.hooks.UserPromptSubmit } };
	assert.deepEqual(Object.keys(conHook(soloClaves).hooks).sort(), ["SessionStart", "UserPromptSubmit"]);
	assert.equal(conHook(soloClaves).hooks.UserPromptSubmit.length, 1);
});

test("el hook de ODD le da a Claude Code los siete pasos con la ruta del comando de riesgo", () => {
	const { PI_CODING_AGENT: _fuera, ...env } = process.env;
	const r = spawnSync(process.execPath, [fileURLToPath(new URL("../config/claude-code/recordar-odd.mjs", import.meta.url))], { encoding: "utf8", env });
	const salida = JSON.parse(r.stdout);
	assert.equal(salida.hookSpecificOutput.hookEventName, "SessionStart");
	assert.match(salida.hookSpecificOutput.additionalContext, /<odd>[\s\S]*7\. Close with the truth/);
	assert.match(salida.hookSpecificOutput.additionalContext, /config\/odd\/riesgo\.mjs/);
	assert.ok(salida.hookSpecificOutput.additionalContext.length < 10000, "Claude Code corta el texto en 10.000 caracteres");
	const puente = spawnSync(process.execPath, [fileURLToPath(new URL("../config/claude-code/recordar-odd.mjs", import.meta.url))], { encoding: "utf8", env: { ...env, PI_CODING_AGENT: "1" } });
	assert.equal(puente.stdout, "");
});
