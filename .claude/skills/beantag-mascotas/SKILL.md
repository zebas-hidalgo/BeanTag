---
name: beantag-mascotas
description: Conocimiento de BeanTag sobre las 6 mascotas baristas (Kuro, Ren, Mochi, Noctis, Kuma, Sora), cómo se animan hoy, dónde aparecen y las reglas de fluidez y rendimiento. Usar al tocar TagoCompanion, CompanionSvg, companions.js o los sprites de public/mascot.
---

# Mascotas de BeanTag

## Quiénes son

| id | Nombre | Especie | Carácter (guía el movimiento) |
| :-- | :-- | :-- | :-- |
| `cat` | Kuro | Gato | Sereno: movimientos lentos, cola con vaivén largo |
| `fox` | Ren | Zorro | Curioso: anticipación rápida, orejas activas |
| `shiba` | Mochi | Shiba | Cálido: rebote suave, cola alegre |
| `owl` | Noctis | Búho | Preciso: giros de cabeza cortos y exactos, casi sin rebote |
| `bear` | Kuma | Oso | Pausado: respiración profunda, mucho peso |
| `crow` | Sora | Cuervo | Ágil: inclinaciones secas, pausas atentas |

## Piezas

- `frontend/src/components/TagoCompanion.jsx`: componente público. Props `mood`, `size`, `companionId`, `onClick`, `label`. Moods: `idle`, `happy`, `thinking`, `streak`, `sleepy`.
- `frontend/src/components/mascotas/CompanionRig.jsx`: marioneta por capas y sus gestos. `TRAITS` define el carácter de cada mascota (cuello, cola, respiración, gestos).
- `frontend/src/components/mascotas/rigs/<id>.json`: capas vectoriales calcadas del dibujo A1, con pivotes. Se cargan bajo demanda.
- `frontend/src/components/CompanionSvg.jsx`: respaldo, solo visible si fallan la marioneta y el sprite base.
- `frontend/src/utils/companions.js`: datos, voz y selección (`localStorage` + evento `beantag-companion-changed`).
- `frontend/public/mascot/companion-<id>[-blink|-curious|-happy].webp`: 512×512 con transparencia. La app usa solo la pose base (primera imagen y tarjetas); las otras tres quedan como referencia de dibujo.
- CSS `.bt-rig*` en `frontend/src/styles/mascotas.css`; `.tago-*` y `.bt-comp-*` en `frontend/src/styles/barista-ui.css` (dueña: `ui`).

## Cómo se anima hoy

Un muñeco por capas (`components/mascotas/CompanionRig.jsx`): cada pieza es una caja propia con su pivote. Los sprites completos quedan solo como respaldo.

- `physics.js`: los gestos son poses que un muelle persigue. De ahí salen la inercia de orejas, nudo y cola, los saltos con gravedad y las interrupciones que conservan la velocidad. Se calcula una vez y se entrega como fotogramas al navegador.
- `actor.js`: repertorio, entradas y escena final de cada una. `STYLE` define su peso (`damping`, `windup`), `LOOSE` qué piezas arrastra cada movimiento.
- `styles/mascotas.css`: respiración, cola y vapor continuos.
- Los ojos (`gaze`) llegan antes que la cabeza y siguen el dedo.

No resolver con fundido cruzado entre poses: la cabeza está en otra posición y aparece doble imagen (`a303783`).

Pruebas: `scripts/test_companion_physics.mjs` y `scripts/test_companion_actor.mjs`.

## Reglas

1. Fluidez es interpolar partes, no añadir poses completas. Capas con pivote: cola en la base, cabeza en el cuello, párpados sobre los ojos, vapor en la taza.
2. Solo `transform` y `opacity`. Nada de `filter`, `d` o `box-shadow` animados.
3. Las piezas solapan bajo la unión (pañuelo sobre cuello) para que al rotar no se abra un hueco.
4. La taza y las patas apoyadas no se mueven.
5. Conservar el dibujo A1 aprobado: silueta plana, pañuelo aqua, pin terracota. Cambiarlo requiere a `marca`.
6. `prefers-reduced-motion`: pose fija legible, reaccionando también si el ajuste cambia con la app abierta.
7. Pausar fuera de pantalla y con la pestaña oculta. En el selector hay 6 mascotas a la vez.
8. Las transiciones se interrumpen desde el estado actual; un toque nunca espera a que acabe el ciclo.
9. Sin dependencias nuevas: `framer-motion` ya está en el proyecto.
10. Mantener la API pública de `TagoCompanion` y los sprites actuales como respaldo.
11. Revisar a 32, 42, 72 y 92 px, en tema claro y oscuro, y en iPhone real.
