# Molde de una skill

```text
<nombre>/
├── SKILL.md          obligatorio: ficha y pasos
├── references/       opcional: detalle que se lee solo si hace falta (un nivel)
├── scripts/          opcional: lo mecánico que se repite, como código
└── evals.md          los 2 o 3 casos con los que se probó
```

## SKILL.md

```markdown
---
name: <nombre-en-minusculas>
description: <Lo que entrega, en una frase, sin sus pasos.> Use when <las situaciones y palabras que la deben activar, una por caso distinto>. Not for <la tarea vecina>: use `<la otra skill>`.   # la última frase, solo si hay una skill vecina
disable-model-invocation: true   # solo si la llama únicamente la persona por su nombre; si no, se quita esta línea
---

# <Título en el idioma de la persona>

Goal: <lo que entrega cuando termina bien>. Work in this order.

1. **<Paso>.** <Qué hacer, por qué importa y cómo saber que salió bien.>
2. **<Paso>.** <...>

Hard limits: <solo si hay algo que no se pueda decir en positivo; cada uno junto a lo que se hace en su lugar>.
```

## evals.md

```markdown
| Pedido | Lo que debe pasar | Sin la skill | La toma |
| :--- | :--- | :--- | :--- |
| <el pedido principal> | <lo que se comprueba al final, algo que falla sin la skill> | <lo que salió mal sin la skill> | |
| <otro pedido real> | <...> | | |
| <un pedido que NO debe activarla> | No se carga | | <la skill que lo toma, o ninguna> |
```

## Antes de guardarla

* El caso principal se corrió sin la skill y le faltó algo; si salía bien, la skill no hacía falta.
* El nombre coincide con la carpeta y cumple el formato.
* La descripción dice qué entrega y cuándo, sin sus pasos, en menos de 1024 caracteres.
* Si solo la llama la persona, lleva `disable-model-invocation: true`.
* Cada archivo de `references/` está enlazado desde SKILL.md, y cada enlace a `references/` o `scripts/` existe, y cada script se llama con su intérprete (`node scripts/x.mjs`).
* Pasó sus casos de `evals.md`.
