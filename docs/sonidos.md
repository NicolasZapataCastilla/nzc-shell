[← Volver al README](../README.md)

# Sonidos y avisos

Un sonido distinto para cada cosa que pasa, para poder hacer otra tarea mientras la IA trabaja.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **Cinco sonidos:** terminó, error, te pregunta, contexto lleno y otra sesión.
* **Notificación de Windows** cuando la ventana no está a la vista.
* Se configuran en /ayuda → Avisos (encender, cambiar, silenciar o probar).

## Detalle

### Los sonidos

`extensions/avisos.ts` y `lib/avisos.ts`: un sonido distinto para cada cosa, asociado a lo que de verdad pasó. Son propios, están en `assets/sonidos/` y se rehacen con `python generar.py`.

| Sonido | Cuándo suena |
| :--- | :--- |
| Terminó (tres notas que suben) | Solo cuando el agente terminó todo (`agent_settled`); nunca en pasos intermedios, si lo detuviste tú ni al terminar un pedido de otra sesión |
| Error (dos notas graves que bajan) | El modelo respondió con error |
| Te pregunta (dos campanadas agudas) | Una pregunta abierta mientras el agente trabajaba; los menús que abres tú no suenan |
| Contexto lleno (tono grave largo) | Al pasar el 90 %, una vez por episodio |
| Otra sesión (dos golpes suaves) | Llega un pedido o una respuesta de otra pestaña |

Suenan con un PowerShell que queda abierto en segundo plano y usa el reproductor de Windows. Se configuran en `/ayuda` → Avisos (encender o apagar, sonido por tipo, silencio o un .wav propio de hasta 2 MB, y Probar) y se guardan en `avisos.json` de la carpeta de Pi de nzc-shell. El estado "te pregunta" de PROYECTOS sigue la misma regla.

### Notificación de Windows

Con cada aviso aparece el recuadro de la esquina de Windows con el número y el nombre de la sesión, solo si la ventana del frente no es una terminal. Se quita solo a los 5 s y no queda en el centro de actividades. Se enciende, apaga y prueba en `/ayuda` → Avisos → Notificación de Windows. Usa la identidad de PowerShell, así que el aviso dice "Windows PowerShell". Requiere las notificaciones de Windows encendidas (Configuración → Sistema → Notificaciones y acciones → "Obtener notificaciones de aplicaciones y otros remitentes", con "Windows PowerShell" encendido); si están apagadas, Windows descarta el aviso sin error.

### Los sonidos de Claude Code

pi-claude-bridge usa Claude Code por dentro; con el lanzador `nzc` usa su carpeta propia, sin los hooks de tu Claude Code; sin el lanzador, carga los tuyos (`%USERPROFILE%\.claude\settings.json`, fuera del repositorio). Para que no suenen dos veces, cada hook sale sin sonar si existe la variable `PI_CODING_AGENT` (Pi la pone en el proceso de Claude Code); fuera de nzc-shell usa los mismos sonidos: Stop → `termino.wav`; Notification y la pregunta AskUserQuestion → `pregunta.wav`; PostCompact → `contexto.wav`. Sin hook para SubagentStop, porque sonaría como terminado cuando sigue trabajando. Comando de cada hook (sin signo de dólar, para que funcione también desde Git Bash):

```
powershell -NoProfile -Command "if (Test-Path Env:PI_CODING_AGENT) { exit 0 }; (New-Object Media.SoundPlayer '<carpeta de nzc-shell>\assets\sonidos\<sonido>.wav').PlaySync()"
```
