[← Volver al README](../README.md)

# Requisitos no funcionales

Lo que se midió de nzc-shell en seguridad, velocidad, volumen de datos, crecimiento y modularidad, y sus límites conocidos.

## Cómo se midió

* **El equipo:** un equipo de escritorio con Windows 10, 6 núcleos, 32 GB de memoria y disco SSD. En otro equipo, los tiempos serán distintos.
* **Las medidas:** cada una es la mediana de 5 corridas, después de una corrida de calentamiento. nzc-shell se abre en la terminal invisible de las [pruebas](pruebas.md), sin gastar IA.
* **Las versiones:** Pi 1.5.0 y los paquetes con versión fija de la [referencia técnica](referencia.md).

## Seguridad

Lo que cuida nzc-shell, cómo avisar una vulnerabilidad y sus límites conocidos están en [SEGURIDAD.md](../SEGURIDAD.md).

## Velocidad

| Qué | Tiempo |
| :--- | :--- |
| Abrir solo Pi | 4,2 s |
| Abrir con nzc-shell y Memoriam | 5,3 s |
| Abrir con todo (más el puente de Claude y la búsqueda web) | 8,9 s |
| El punto antes de cada pedido | 0,17 a 0,21 s |
| El panel, primera lectura de Git | 0,2 a 0,3 s |
| El panel después de un cambio en el disco | 0,7 a 0,8 s (de eso, 0,5 s son la espera para juntar cambios) |
| Guardar un documento | 0,85 s |
| Guardar código (con revisión de tipos y lint) | 2,8 s |

* **Abrir** se midió hasta que la pantalla queda quieta 4 s. Lo que suma cada paquete está en la [referencia técnica](referencia.md), en «Lo que suman al abrir».
* **Con nzc-shell quieto:** 127 MB de memoria y 0,5 % de un núcleo. Con todo, unos 400 MB y 1,5 %.
* **Los tokens al abrir:** unos 12.700 en una carpeta suelta y 17.100 en un proyecto, frente a un techo de 18.000 ([Presupuesto del arranque](referencia.md#presupuesto-del-arranque)). Son estimados en el equipo, a 4 letras por token, sobre todo lo que recibe el modelo en el primer pedido; la cuenta de cada modelo puede dar distinto.

## Volumen de datos

| Con | Qué | Tiempo |
| :--- | :--- | :--- |
| 50.000 archivos en Git | Punto, panel y guardar | 0,32, 0,24 y 1,10 s |
| 10.000 archivos sin seguimiento, ya dejados fuera con el aviso | Punto y panel | 0,22 y 0,19 s |
| 100 puntos (el tope) | Un punto y la lista | 0,18 s y 50 ms |
| 1.000 conversaciones en una carpeta | Historial | 0,5 s |
| Unas 5.000 conversaciones (330 MB) | Estadísticas | 4,6 s la primera vez; 0,4 s las siguientes |
| 500 propósitos en 5 partes | La lista de propósitos | 0,45 s |
| 10.000 recuerdos | Buscar, guardar uno y armar el contexto | 19, 27 y 100 ms |

## Crecer sin tocar lo que hay

| Pieza nueva | Archivos que ya existen y hay que cambiar |
| :--- | :--- |
| Una extensión que actúa en un evento | Ninguno |
| Un renglón en INTEGRACIONES del panel | Ninguno |
| Una herramienta propia | Ninguno |
| Una skill | Ninguno |
| Una conexión o un MCP | Ninguno |
| Un proveedor de modelo | Ninguno (se agrega en `models.json` de Pi) |
| Un comando | Una línea en `lib/comandos-catalogo.ts`; si va en /ayuda, también su opción en `extensions/ajustes.ts` |
| Una pestaña o una sección del panel | `extensions/explorador.ts` |
| El medidor de cupo de un proveedor | Su lector en `lib/cuentas/` y una línea en `lib/cuentas/lectores.ts`; el panel y el cupo no cambian |

* **Costo al abrir:** cada extensión suma unos 25 ms.
* **Costo en cada pedido:**
  * una skill, unos 75 tokens;
  * una herramienta declarada, unos 300;
  * una herramienta diferida, ninguno.

## Modularidad

* **Las 52 extensiones se pueden quitar de a una.** Sin cualquiera de ellas, los tipos pasan sin errores.
* **nzc-shell abre sin el paquete de Memoriam**, y Memoriam abre sola en Pi. La carpeta `memoriam/` tiene que estar igual ([Memoria](memoria.md)).
* **Entre los 166 archivos de `extensions/` y `lib/` no hay importaciones circulares.** Ninguna extensión importa otra.
* **Dos pruebas lo vigilan:**
  * cada archivo dice «Cómo se quita» y los archivos que nombra existen (`test/como-se-quita.test.mjs`);
  * ninguna extensión importa otra (`test/extensiones-sueltas.test.mjs`).
* **Una pieza que no carga:** Pi no abre. El lanzador `nzc` lo explica en español y ofrece abrir sin esa pieza ([Terminal](terminal.md)).

## Límites conocidos

* **La revisión de vigencia de la memoria** corre una vez por proyecto y por día, en segundo plano. Crece con los recuerdos: 9 s con 1.000 y 82 s con 10.000. Mientras dura, el motor está ocupado.
* **Importar recuerdos de golpe** crece más rápido que la cantidad: 25 s con 1.000 y 9 min con 10.000 ([DOCS de Memoriam](https://github.com/NicolasZapataCastilla/memoriam/blob/main/DOCS.md)).
* **La lista de propósitos** congela la pantalla mientras se arma, unos 0,9 ms por propósito.
* **El panel no tiene un registro de pestañas:** una pestaña o sección nueva pasa por `extensions/explorador.ts`, y la fila de pestañas está casi llena.
* **El medidor de cupo** lee las suscripciones de Claude y de ChatGPT, y el saldo de DeepSeek; las demás cuentas, todavía no.
* **Sin medir:**
  * otros equipos y otros sistemas;
  * abrir desde Windows Terminal con el lanzador;
  * el primer arranque después de prender el equipo;
  * los tokens que cuenta el modelo en cada pedido.
