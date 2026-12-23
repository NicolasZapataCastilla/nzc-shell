# Molde de una skill

```text
<nombre>/
├── SKILL.md          obligatorio: ficha y pasos
├── references/       opcional: detalle que se lee solo si hace falta (un nivel)
└── scripts/          opcional: lo mecánico que se repite, como código
```

```markdown
---
name: <trabajo-en-2-a-4-palabras>
description: "<Lo que entrega, en una frase, sin sus pasos.> Use when <las situaciones y palabras que la deben activar>."
---

# <Título en el idioma de la persona>

Goal: <lo que entrega cuando termina bien>.

| Situation | What to do |
| :--- | :--- |
| <lo que cambia el camino> | <qué se hace> |

1. **<Paso>.** <Qué hacer, por qué importa y cómo saber que salió bien.>
2. **<Paso>.** <...>

Deliver: <la forma exacta del resultado, con un ejemplo corto si la forma importa>.

Hard limits: <solo si hay algo que no se pueda decir en positivo>.
```

Sin decisiones que tomar, se quita la tabla. Sin límites duros, se quita la última línea.
