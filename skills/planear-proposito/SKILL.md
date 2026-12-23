---
name: planear-proposito
description: Plan large work before changing files. Links the session to a purpose, puts it in progress so the environment creates its status note, and fills that note with the person's request word for word, a short summary they could retell, the objective, the limits with an explicit out of scope and numbered tasks with their proof and dependencies. Use when a request is large (someone else could not finish it from the request plus what is done so far), when the consequence level is costly or irreversible, when the environment says the plan in the status note is incomplete, or when the person asks to plan, open a purpose or write the plan first.
---

# Planear un propósito

Goal: a purpose in progress whose status note holds a plan that another session could finish without guessing. Work in this order.

1. **Find or create the purpose.** Call `proyectos` with `ver`. If this session already works for a purpose, keep it. Otherwise call `listar` and `asociar` the purpose that fits; only when none fits, `asociar` with `crear=true` and a name of a few words. Projects are created only by the person (👤 → ＋ Crear proyecto): if this folder has no project, say so and stop.
2. **Open its status note.** `asociar` puts the purpose in progress and the environment creates its note: the `nota.md` of the purpose under `.memoriam/propositos/` at the root of this folder's Git (on a purpose branch it was created with the branch); from the next turn on, the `<nota_de_estado>` block names it. Do not create the note or a branch yourself: a branch is opened only to work in parallel in another session (`sesiones` → abrir).
3. **Get the consequence level** with the `riesgo` tool. With irreversible, each irreversible change gets a task of its own, so it lands in its own commit.
4. **Read what exists first.** Look at the code, documents and tests the work touches. Never plan to build something the project already has: plan to use it or extend it.
5. **Write the plan in the note,** in the person's language, replacing the template text of each section. Keep the header and the Registro as they are.
   * **Intención:** the person's request word for word, in quotes (not a summary); a line that starts with "Resumen:", at most three sentences in the person's own plain words saying what changes for them, what stays the same and how they will know it worked, so they can retell the plan to someone else; and a line that starts with "Objetivo:" saying what the user will be able to do and the result against an agreed reference (today's behavior, a sample, a number).
   * **Alcance:** what is respected (what exists and must keep working) and a line that starts with "Fuera de alcance:" with what this purpose will not do.
   * **Lista:** one line per task, `- [ ] N. <small change>. Prueba: <the observable check that proves it is done>`. A task that needs another first adds `depende de: N`; tasks with their dependencies done and different files can go in parallel. Each task fits one reviewable commit; when a runnable test exists, its proof starts with a test that fails before the change.
   * **Siguiente paso:** the first task.
6. **Check the plan** before going on: every task has its proof, nothing in the list is outside the scope, the quote is the person's own text, and the summary reads like the person talking. If the environment reported missing parts of the plan, all of them are filled now.
7. **Show the person the summary** and the out of scope, say that the plan is in the note, and start the first task. In PLAN mode, present it with `presentar_plan`, summary first, and wait for the approval.

Next: implement task by task as the `<nota_de_estado>` block says (mark `[x]` only with the proof seen). When the last box is marked, the environment says what is left: the review if the level asks for it, then closing with `proyectos` and the truth (what was verified, what could not be, what stays open). Closing with unchecked tasks is blocked: finish them, or move the ones the person agrees to leave out to Siguiente paso.

Never: change product files before the plan is in the note, invent the person's words, or leave the template text in any section.
