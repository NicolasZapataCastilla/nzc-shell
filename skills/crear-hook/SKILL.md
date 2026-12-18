---
name: crear-hook
description: Create a hook, a hard rule the environment enforces on every action without spending tokens (for example, block a kind of command, check something after each edit, warn before a step). It is a small Pi extension saved in the person's own folder or in one project, with its test and how to remove it. Use when the person asks for a rule that must always be followed, to stop or check something automatically, or to create or change a hook.
---

# Crear un hook

Goal: a rule that is enforced by code, not by memory, tested, and easy to remove. A hook runs with all the permissions of this computer, so it always needs the person's approval.

1. **Is it really a hook?** A rule that must hold every time and can be checked by code is a hook. A way of working that needs judgment is a skill (use `crear-skill`). Check the hooks the environment already has (`docs/referencia.md`, section "Hooks"); if one covers it, say so and stop.
2. **Pick the event** from Pi's extension events (`docs/extensions.md` of Pi): `tool_call` to stop or ask before a tool runs, `tool_result` to check or clean what a tool returned, `input` for what the person writes, `before_agent_start` to add a short rule to each request, `session_start` for checks when opening. Use the narrowest one.
3. **Write it** as one `.ts` file:
   * a header comment that says what it enforces, the event it uses and how to remove it (delete the file);
   * the rule as plain code, without calling a model;
   * when it stops something, a message in Spanish that says why and what to do instead.
4. **Test it** with a small `node --test` file next to it that calls the rule with a case that must pass and one that must be stopped. Then check that Pi can load it, through its interpreter: `node scripts/probar-carga.mjs <file>` ([scripts/probar-carga.mjs](scripts/probar-carga.mjs)) uses Pi's own loader and must answer "carga bien", because a hook that does not load keeps the whole environment from opening. It does not get saved until the tests and this check pass.
5. **Save it, with the person's click:**
   * for all their projects: `%USERPROFILE%\.organizacion-agentica\agent\extensions\<name>.ts`;
   * for one project: `.pi\extensions\<name>.ts` in that project (Pi loads it only if the person trusts the folder).

   Then tell them it starts working after reopening the environment or with /ayuda → Ayuda → Recargar nzc-shell, and how to remove it.

Never: write a hook that sends data outside the computer, reads `.env` files or keys, or weakens one of the environment's own hooks.
