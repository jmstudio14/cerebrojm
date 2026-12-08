# ADR-0002 · Motor iCalendar: parser propio frente a biblioteca mantenida

- **Estado:** **Aceptada** (2026-11-26), tal como se propone: primero el spike y el motor se elige según su resultado; pendiente en FEAT-014 (Fase 1 congelada).
- **Nota (2026-11-27):** por decisión del usuario, `DURATION` y `RDATE` (AUD-014 y AUD-015) se portan ya al parser propio desde `cerebrojm-app`. El spike FEAT-014 sigue pendiente; si se adopta `ical.js`, ese código se sustituye.
- **Decisión (2026-12-08):** spike hecho en Node y en Obsidian (ver «Resultado del spike»). El usuario aprueba **mantener el lector propio** como decisión mantenida, no temporal. ical.js y la nota del spike se retiran del repo; quedan en el historial de Git.
- **Fecha:** 2026-11-18
- **Relacionado:** AUD-010 a AUD-018, AUD-036

## Contexto

- `_sistema/scripts/agenda.js` tiene un parser y un expansor de recurrencias propios, de unas 200 líneas.
- Funciona en los casos básicos (8 tests en verde), pero esta auditoría reproduce **8 defectos por ejecución**: recurrencias con zona horaria distinta a la del equipo, `BYSETPOS`, `DAILY+BYDAY`, `DURATION`, `RDATE`, parámetros entre comillas, el tope de iteraciones y la caída completa ante un evento mal formado.
- RFC 5545 es amplio. Cubrirlo a mano exige mucho código y pruebas.

## Opciones (datos del registro npm, consultados el 2026-11-18)

| Opción | Versión / fecha | Licencia | Dependencias | Tamaño npm sin empaquetar | Alcance |
|---|---|---|---|---|---|
| **Parser propio corregido** | — | — | 0 | unos 14 KB | Lo que se programe |
| **ical.js** (Mozilla/Thunderbird) | 2.2.1 · 2025-08-08 | MPL-2.0 | 0 | 1,2 MB, incluye fuentes y builds | Parser completo, `VTIMEZONE`, expansión de recurrencias (`RRULE`, `RDATE`, `EXDATE`, excepciones), `DURATION` |
| rrule | 2.8.1 · 2023-11-10 | BSD-3-Clause | `tslib` | 687 KB | Solo RRULE; hace falta parser ICS aparte; sin publicaciones desde 2023 |
| node-ical | 0.27.6 · 2026-11-08 | Apache-2.0 | `rrule-temporal`, `temporal-polyfill` | 454 KB más dependencias | Orientado a Node; **compatibilidad con el entorno DataviewJS de Obsidian no verificada** |

**Hecho relevante:** el plugin Full Calendar ya incluido en el vault empaqueta `ical.js` en su `main.js`. Se ha comprobado con `grep`: aparecen `ical.js` y `ICAL.Time`. Es una pista de que funciona dentro de Obsidian, aunque no se puede reutilizar directamente desde DataviewJS.

> El mantenimiento real de cada biblioteca (issues abiertos, ritmo de releases) no se ha verificado más allá de la fecha de su última publicación en npm. Context7 no estaba disponible en el entorno de la auditoría.

## Decisión propuesta

1. **Spike acotado (BL FEAT-014):** cargar el build de navegador de `ical.js` 2.x copiado en `_sistema/vendor/` desde DataviewJS en Obsidian para escritorio, y medir:
   - que la carga funciona sin bundler;
   - que los 8 casos de AUD-010 a AUD-018 dan el resultado esperado (los tests RED de [QUALITY-STRATEGY](../../testing/QUALITY-STRATEGY.md));
   - el tiempo de render del Panel con un calendario real;
   - el tamaño del archivo incluido en el vault.
2. **Si el spike pasa:** sustituir `parsearICS` y `expandir` por `ical.js`, y mantener propios solo la caché, el render y las fechas límite.
3. **Si el spike falla** (no carga en DataviewJS o rinde mal): mantener el parser propio y corregir los defectos uno a uno con TDD, empezando por AUD-010 (aislar cada evento con `try/catch`) y AUD-011 (expandir en la zona `TZID`).

## Justificación

- Un motor probado durante años en un cliente de correo reduce el riesgo en la parte del RFC que el código propio nunca cubrirá: `VTIMEZONE` personalizados, `RANGE` y reglas combinadas.
- **MPL-2.0** es *copyleft* a nivel de archivo: el archivo incluido puede distribuirse sin modificar, junto con su licencia. Es compatible con un vault privado.
- **No se recomienda** `rrule`: no parsea ICS y no publica versiones desde 2023.
- **No se recomienda** `node-ical`: depende de Node y de polyfills cuya ejecución en el entorno de Obsidian no está verificada.

## Resultado del spike

### Parte 1 · Node (2026-12-08)

- **Archivo:** `_sistema/vendor/ical.es5.min.cjs`, ical.js 2.2.1, 91 724 bytes. Build UMD sin `require`, red ni `eval`. Se carga con `new Function("module", "exports", texto)`, sin bundler. Versión, origen y huellas: `_sistema/vendor/README.md`.
- **Adaptador de prueba** con la misma interfaz que `agenda.js` (`parsearICS` + `ocurrencias`), ejecutado contra `agenda.test.js` con `TZ=Europe/Madrid`. Resultado: 24 pasan, 6 fallan y 6 `todo`.
- **Corrige:** AUD-012 (`BYSETPOS`), AUD-013 (`DAILY` con `BYDAY`), AUD-017 (series desde 1900) y AUD-018 (último domingo de marzo).
- **AUD-011 (TZID distinta de la del equipo):** solo se corrige si el ICS incluye el `VTIMEZONE` de esa zona. Sin él, ical.js trata la hora como flotante, igual que hoy. Comprobado con un `VTIMEZONE` de Nueva York: 13:00Z, 13:00Z, 14:00Z, 14:00Z. Que el feed real de Google incluya `VTIMEZONE` **está por confirmar** (lo mide la nota del spike).
- **AUD-036 (evento de varios días):** es del render, no del motor. Ninguna opción lo corrige.
- **Regresiones frente al lector propio**, aun parseando cada `VEVENT` por separado (`ICAL.parse` descarta el calendario entero si una propiedad está rota):
  - un `UNTIL`, una `DURATION` o un `PERIOD` basura descartan el evento entero; el lector propio los tolera;
  - `RDATE` sin `RRULE` pierde la ocurrencia de `DTSTART`;
  - las `RDATE` duplicadas no se deduplican;
  - con `RDATE` y `RECURRENCE-ID` juntos falta la primera ocurrencia.

### Parte 2 · Obsidian (2026-12-08)

Obsidian para escritorio con el vault real, abierto por depuración remota con `git status` limpio. Al cerrarlo no hubo commits automáticos.

- **Carga en DataviewJS:** ✅. ical.js se carga desde `_sistema/vendor/` con `new Function`, sin bundler, en 43,6 ms.
- **Calendario real:** el único calendario iCal configurado se descarga, pero llega vacío: 0 `VEVENT` y menos de 1 KB. Los dos motores dan 0 ocurrencias. Por eso no se puede comparar con datos reales ni saber si Google incluye `VTIMEZONE` (AUD-011). **Por confirmar**: si el calendario está vacío de verdad o si la dirección configurada no es la secreta.
- **Rendimiento con un calendario sintético**, medido dentro de Obsidian sin escribir en el vault: 141 KB, 1000 `VEVENT`, `VTIMEZONE` de Madrid, 250 series `WEEKLY` y 250 `DAILY` que empiezan en 2023, 500 eventos sueltos; ventana de 30 días, mejor de 3 ejecuciones.

| Motor | Ocurrencias | Tiempo |
|---|---|---|
| Lector propio | 4750 | 358,5 ms |
| ical.js | 4750 | 2061,5 ms |

  Coinciden en el resultado. ical.js tarda unas 6 veces más, porque recorre cada serie desde su inicio. Con un calendario personal típico (decenas de series) la diferencia sería de milisegundos; con años de series largas se nota en el render del Panel.

### Decisión (aprobada el 2026-12-08)

**Mantener el lector propio y corregir los defectos uno a uno con TDD** (opción 3 de la decisión propuesta):

- ical.js carga en DataviewJS, pero solo corrige 4 defectos (AUD-012, 013, 017, 018). Además, introduce regresiones de tolerancia y `RDATE`, y es unas 6 veces más lento con series largas.
- AUD-011 depende de un `VTIMEZONE` que el feed real todavía no ha mostrado; el lector propio ya tiene `desfaseZona` con `Intl`, que no necesita `VTIMEZONE`.
- AUD-036 es del render y hay que corregirlo con cualquier motor.
- `_sistema/vendor/` y la nota del spike se retiran. AUD-011, 012, 013, 017, 018 y 036 se corrigen en el lector propio con sus tests RED.

## Consecuencias

- No se añade ninguna dependencia. El repo no incluye ical.js.
- AUD-010 (caída completa) debe arreglarse **antes** y de forma independiente, porque es barato y P1.
