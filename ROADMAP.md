---
tipo: roadmap
actualizado: 2026-12-08
---

# Roadmap operativo del cerebro digital

Este documento describe qué funciona, qué debe consolidarse y qué puede empezar después.
El detalle de fallos e ideas sigue en [BACKLOG](docs/roadmap/BACKLOG.md).
La auditoría crítica actual está en [informe](docs/audit/INFORME-2026-12-08.md).

## Estado actual

- Fecha de revisión: 2026-12-08.
- Fase activa: **Consolidación del sistema**.
- Siguiente acción: motor de calendario (CON-03).
- Estado: los defectos P0 conocidos están corregidos o tienen una mitigación probada.
- Restricción: no ampliar funciones hasta cerrar los bloqueadores de consolidación.

**Evidencia local comprobada:**

- La rama `develop` está sincronizada con su remoto.
- Hay 106 pruebas locales aprobadas.
- El validador reconoce 35 proyectos y 57 herramientas.
- La zona personal está excluida de Git y las pruebas de privacidad pasan.
- La CI remota pasa en Ubuntu y Windows con Node 22 y 24 (`develop`, 2026-12-08).

**Verificaciones externas pendientes:**

- restauración completa en Windows;
- uso prolongado de Obsidian y Full Calendar;
- comprobación real de la app externa;
- adopción continuada de las fases que exigen uso durante semanas.

## Cómo leer el estado

| Estado | Significado |
|---|---|
| Propuesta | hay una idea o decisión, pero todavía no hay implementación comprometida |
| Implementada | el código o la configuración existen |
| Probada | existe evidencia automatizada o manual específica |
| Verificada | se comprobó en el entorno que exige el criterio |
| Adoptada | se usa con regularidad y no genera problemas pendientes |
| Cerrada | implementación, pruebas y adopción cumplen el criterio |

Una casilla abierta no significa solo "pendiente de terminar". Puede significar que falta implementar, probar, verificar o adoptar.

---

## Bloqueadores de consolidación

Estos elementos tienen prioridad sobre nuevas fases.

| ID | Bloqueador | Estado | Siguiente paso | Criterio de cierre |
|---|---|---|---|---|
| CON-01 | Esquema único de metadatos | Implementada y probada (2026-12-08) | Abrir el Diagnóstico en Obsidian y comprobar las filas de proyectos y herramientas | El Panel, las plantillas y el validador leen los mismos valores y umbrales |
| CON-02 | Modelo temporal | Implementada y probada en el vault (2026-12-08) | Ver el Panel en Obsidian y añadir «sin actividad» a `cerebrojm-app` | El Panel distingue última actividad, última revisión y último push |
| CON-03 | Motor de calendario | Implementada y probada: motor propio (ADR-0002) con AUD-010 a 018 y 036 corregidos (2026-12-08) | Ver la agenda del Panel en Obsidian con un calendario que tenga eventos | Las recurrencias abiertas pasan en pruebas y no rompen el resto |
| CON-04 | Copia y restauración | Implementada y probada localmente; procedimiento del simulacro probado con un vault sintético (2026-12-08) | Hacer el [simulacro real](docs/testing/SIMULACRO-RESTAURACION.md) con la copia real y anotar su fila | La restauración reproduce los archivos sin perder cambios posteriores |
| CON-05 | Diagnóstico de `repos.mjs` | Implementada y probada (2026-12-08) | Ver la fila «Estado de repos» del Diagnóstico en Obsidian tras ejecutar `repos.bat` | El Diagnóstico informa de un fallo real sin dar un resultado falso |
| CON-06 | CI | Verificada (2026-12-08) | Ninguno; escaneo de secretos opcional sin decidir | La CI usa el menor permiso necesario y el workflow es reproducible |
| CON-07 | Evidencia de fases | Implementada (2026-12-08): [matriz criterio → evidencia](docs/testing/QUALITY-STRATEGY.md#8-matriz-criterio--evidencia-con-07) | Mantenerla al cambiar el estado de un criterio | Cada fase cerrada tiene una prueba y una fecha verificables |
| CON-08 | Fuente del roadmap | Aprobada como mejora | Mantener este documento como estado operativo | Los documentos históricos no contradicen el estado actual |
| CON-09 | Privacidad e historial antiguo | Verificada (2026-12-09): `cerebrojm-antiguo` borrado | Ninguno | No quedan referencias personales accesibles o el riesgo se acepta por escrito |

**Orden recomendado:**

1. CON-06 Endurecimiento de la CI.
2. CON-01 Esquema único.
3. CON-02 Modelo temporal.
4. CON-03 Motor de calendario.
5. CON-05 Diagnóstico de repositorios.
6. CON-04 Simulacro real de restauración.
7. CON-07 Evidencia de cierre.
8. CON-09 Resolución del riesgo de GitHub.

## Principios vigentes

- Markdown abierto y scripts locales son la base.
- Los datos personales quedan fuera de Git.
- La app y el agente complementan a Obsidian, no crean una segunda fuente de verdad.
- Las reglas de cada repositorio tienen prioridad.
- Rama y PR antes que integración directa.
- No hay fase terminada sin verificación.
- No se avanza a una fase nueva antes de cerrar los bloqueadores de consolidación.

---

## Fases

### Fase 0: Base

**Estado:** cerrada el 2026-11-18.

- Vault de Obsidian sincronizado con Git.
- Panel, plantillas, escáner, Diagnóstico, pruebas e índices disponibles.
- Google Calendar leído en solo lectura.

### Fase 1: Adopción

**Estado:** cerrada por registro el 2026-11-26. Uso prolongado pendiente de verificar como criterio vigente.

- Clonar el vault y configurar los plugins.
- Ejecutar el escáner.
- Revisar el Panel y el Diagnóstico.
- Conectar Google Calendar.
- Hacer revisiones semanales y mantener acciones próximas reales.

**Criterio de cierre vigente:**

- dos revisiones semanales registradas;
- máximo recomendado de 3-4 proyectos activos;
- el Panel coincide con la práctica real;
- ninguna etiqueta `revisar` queda pendiente.

### Fase 2: Agente de proyectos

**Estado:** implementada parcialmente; no adoptada ni cerrada.

| Componente | Estado | Criterio que falta |
|---|---|---|
| Estado y revisión desde el vault | Implementada | Uso repetido y coincidencia persistente con el Panel |
| Planificación de fases | Implementada parcialmente | Plan correcto en repos reales y revisión humana |
| Implementación con PR | Implementada | CI verde y fusión realizada por el usuario |
| Seguimiento | Implementada parcialmente | Gestión continuada en repos distintos |

**Principios no negociables:**

- ninguna fusión o push directo a `main`;
- aprobación del plan antes de escribir;
- lectura de `CLAUDE.md` y `ROADMAP.md` del repositorio destino;
- sin verificación no hay fase terminada;
- toda acción deja un registro factual.

**Criterio de cierre:**

una fase real en repos distintos se gestiona durante al menos dos semanas sin romper el vault ni obligar a corregir las notas manualmente.

### Fase 3: Interfaz de escritorio

**Estado:** implementada parcialmente en el repositorio externo `cerebrojm-app`; adopción y cierre pendientes.

- Diseño, pantallas, interacción, escritura segura y calidad están especificados.
- Tauri, React y TypeScript forman el stack previsto.
- Los archivos del vault siguen siendo la única fuente de verdad.
- La app no está contenida en este repositorio, por lo que no puede verificarse desde este roadmap sin revisar el repo externo.

**Criterio de cierre:**

- uso diario durante dos semanas;
- sin pérdida de datos;
- sin conflictos de Git;
- cumplir los criterios de accesibilidad, rendimiento y entrega.

### Fase 4: Estado automático de repositorios

**Estado:** implementada; adopción y automatización continuada pendientes de confirmar.

- `_sistema/scripts/repos.mjs` consulta el último push y los issues.
- `ultimo_push` e `issues_abiertos` se escriben como campos separados.
- El Panel muestra la señal de sin push.
- La tarea programada se creó en Windows.

**Criterio de cierre:**

- actualización diaria durante una semana;
- sin conflictos con Obsidian;
- sin cambios fuera de los campos automatizados;
- diagnóstico de la última ejecución disponible en [[Diagnóstico]].

### Fase 5: Proyectos personales y creativos

**Estado:** parcialmente implementada.

- Plantilla y vistas admiten proyectos personales y creativos.
- Falta dar de alta los proyectos reales que no estén en GitHub.

**Criterio de cierre:**

todo proyecto en marcha tiene una nota y una próxima acción real.

### Fase 6: Móvil

**Estado:** propuesta diseñada; capturación real pendiente.

- ADR: Obsidian Sync solo para captura desde Android.
- Obsidian Git no sirve para las zonas personales.

**Criterio de cierre:**

una idea capturada desde el móvil aparece en el PC y puede incorporarse a una revisión sin intervención manual.

### Fase 7: Claude Code desde la app

**Estado:** spike implementado; preparación y ejecución contra un repositorio real pendientes.

- Consulta y planificación son posibles.
- Los cambios previstos deben aislarse en un worktree.
- El usuario aprueba el plan y revisa el diff.
- No se permite fusionar ni guardar transcripciones en el vault por defecto.

**Criterio de cierre:**

una fase real se implementa desde la app y produce un PR en borrador que el usuario revisa y fusiona.

---

## Pendiente priorizado

La lista detallada vive en [BACKLOG](docs/roadmap/BACKLOG.md).
Cada elemento conserva su identificador técnico; este roadmap muestra solo la siguiente decisión operativa.

### Prioridad alta

| Acción | Estado | Evidencia o criterio |
|---|---|---|
| Resolver el modelo temporal | Probada; falta Obsidian y la app | `ultima_actividad` en escáner, Panel y `estado.mjs` |
| Resolver el esquema único | Probada; falta verlo en Obsidian | `_sistema/esquema.json` y `esquema.test.mjs` |
| Resolver el motor iCalendar | Hecho | Lector propio (ADR-0002); AUD-010 a 018 y 036 corregidos con tests |
| Completar la restauración real | Procedimiento listo | [simulacro](docs/testing/SIMULACRO-RESTAURACION.md) pendiente con la copia real |
| Endurecer la CI | Hecho | permisos de solo lectura, acciones por SHA y CI verde en las 4 combinaciones |

### Prioridad media

- cerrar los criterios de adopción de las Fases 2, 3 y 4;
- mostrar «sin actividad» en `cerebrojm-app` (en su repo y con su flujo);
- dar de alta proyectos personales y creativos;
- probar la captura desde móvil;
- completar el diagnóstico de tareas programadas;
- probar las fechas límite y los casos faltantes de la agenda;
- completar la validación de herramientas y el escaneo local;
- eliminar divergencias entre Panel, esquema y documentación.

### Prioridad baja

- mejorar tareas avanzadas y decisiones por proyecto;
- ampliar el catálogo de herramientas;
- reducir repeticiones de escaneo;
- comprobar tipos y linters;
- evaluar firma y actualizador de la app;
- decidir si el calendario bidireccional aporta valor.

**Aplazado sin acción:** búsqueda semántica, duplicados automáticos y nueva infraestructura hasta demostrar un caso de uso.

---

## Ideas sin priorizar

- tareas recurrentes y dependencias entre tareas;
- registro estructurado de decisiones por proyecto;
- vistas adicionales con Bases;
- calendario bidireccional;
- firma de código y actualizador de la app;
- automatizaciones externas sobre datos personales.

Las ideas sin una necesidad real no pasan a una fase.

## Registro breve

- 2026-11-18: base y auditoría inicial.
- 2026-11-18: separación del vault en zonas personales y sistema.
- 2026-11-19: integración local de GitHub, app de escritorio y agente probados parcialmente.
- 2026-11-26: Fases 0 y 1 cerradas por registro.
- 2026-11-27: auditoría técnica y backlog consolidados.
- 2026-12-08: el escáner omite carpetas sin permisos (AUD-025) y no distingue mayúsculas en los nombres (AUD-023); el índice de herramientas marca valoraciones fuera de rango (AUD-022, parte 1).
- 2026-12-08: CI con `permissions: contents: read`, acciones fijadas por SHA (v4.4.0), `timeout-minutes` y `concurrency` (CON-06, AUD-033).
- 2026-12-08: esquema único `_sistema/esquema.json`. Lo leen el validador, `estado.mjs` y el Diagnóstico (que ya valida también las herramientas); el escáner valida el vault al terminar, y un test comprueba que el Panel, las plantillas y los textos de ayuda coinciden con él (CON-01, FEAT-012, AUD-022 parte 2, AUD-030).
- 2026-12-08: modelo temporal (ADR-0005). El escáner escribe `ultima_actividad` y deja de escribir `ultima_revision`; el Panel, la revisión semanal y `estado.mjs` añaden la alerta «sin actividad» (+30 días, umbral en el esquema). La app aún no la muestra (CON-02, FEAT-001, AUD-020).
- 2026-12-08: la agenda aísla cada evento: uno roto se descarta y se avisa «N eventos ignorados» (AUD-010). Los defectos de recurrencia AUD-011, 012, 013, 017, 018 y 036 tienen su test RED, marcado `todo` hasta el spike FEAT-014.
- 2026-12-08: spike FEAT-014. ical.js 2.2.1 incluido en `_sistema/vendor/` (91,7 KB, MPL-2.0). En Node corrige AUD-012, 013, 017 y 018; AUD-011 depende de que el feed traiga `VTIMEZONE`, y tiene regresiones de tolerancia y `RDATE` (ADR-0002). La nota `_sistema/Spike FEAT-014.md` mide el resultado en Obsidian.
- 2026-12-08: spike FEAT-014 en Obsidian. ical.js carga en DataviewJS (43,6 ms). El calendario real llega vacío (0 eventos), así que la comparación se hizo con 1000 eventos sintéticos: mismas 4750 ocurrencias, 358 ms el lector propio frente a 2062 ms ical.js. Propuesta en ADR-0002: mantener el lector propio.
- 2026-12-08: decisión del motor (ADR-0002): se mantiene el lector propio. ical.js y la nota del spike se retiran del repo.
- 2026-12-08: la agenda calcula cada serie en la hora de pared de su zona y soporta `BYSETPOS`, `BYDAY` en `DAILY` y `BYMONTH` en `YEARLY`; las series antiguas ya no desaparecen y un evento de varios días sale en cada día (AUD-011, 012, 013, 017, 018, 036, AUD-028). Es unas 3,7 veces más rápida con 1000 eventos.
- 2026-12-08: `repos.mjs` guarda cada ejecución (hora, resultado y causa del fallo, también sin sesión de `gh`) en `_sistema/config/repos.local.json`, y el Diagnóstico la muestra en «Estado de repos» (CON-05).
- 2026-12-08: matriz criterio → evidencia en QUALITY-STRATEGY (CON-07) y procedimiento del simulacro de restauración en `docs/testing/SIMULACRO-RESTAURACION.md`, probado con Node sobre un vault sintético (CON-04, pendiente el simulacro real).
- 2026-12-09: el usuario borra el repositorio privado `cerebrojm-antiguo` (404 comprobado con `gh api`); desaparecen la rama de respaldo y las referencias `refs/pull/*` antiguas. Las 10 referencias del repo `cerebrojm` solo contienen índices, `.gitkeep` y una plantilla de bandeja de entrada (AUD-005, CON-09).
- 2026-12-08: el roadmap pasa a estado operativo y el informe crítico queda en `docs/audit/` como referencia.

El historial detallado de correcciones se conserva en las entradas históricas del repositorio y en [BACKLOG](docs/roadmap/BACKLOG.md).
