<script setup>
import { computed } from 'vue';
import { useTemaStore } from '../../stores/tema.js';
import { CATEGORICA_CLARO, CATEGORICA_OSCURO, NEUTRO } from '../../lib/paleta.js';
import { monto } from '../../lib/formato.js';

// Donut categórico (gasto por categoría). La leyenda son etiquetas directas:
// satisface la regla de relieve (contraste <3:1 en claro) y que la identidad
// nunca dependa solo del color.
const props = defineProps({ datos: { type: Array, default: () => [] } }); // [{ nombre, emoji, total }]
const tema = useTemaStore();

const MAX = 7; // primeros 7 slots + "Otros" agregado
const paleta = computed(() => (tema.oscuro ? CATEGORICA_OSCURO : CATEGORICA_CLARO));

const segmentos = computed(() => {
  const ordenados = [...props.datos].sort((a, b) => Number(b.total) - Number(a.total));
  const lista = ordenados.slice(0, MAX).map((d, i) => ({
    nombre: d.nombre,
    emoji: d.emoji,
    total: Number(d.total),
    color: paleta.value[i],
  }));
  const resto = ordenados.slice(MAX);
  if (resto.length) {
    lista.push({
      nombre: 'Otros',
      emoji: '•',
      total: resto.reduce((s, d) => s + Number(d.total), 0),
      color: NEUTRO,
    });
  }
  return lista;
});

const total = computed(() => segmentos.value.reduce((s, d) => s + d.total, 0));

// Geometría del anillo.
const R = 60;
const GROSOR = 22;
const CIRC = 2 * Math.PI * R;
const GAP = 2; // separación entre segmentos (surface gap)

const arcos = computed(() => {
  let acumulado = 0;
  return segmentos.value.map((s) => {
    const frac = total.value > 0 ? s.total / total.value : 0;
    const largo = Math.max(0, frac * CIRC - GAP);
    const arco = { ...s, frac, dash: `${largo} ${CIRC - largo}`, offset: -acumulado };
    acumulado += frac * CIRC;
    return arco;
  });
});

const pct = (frac) => `${Math.round(frac * 100)}%`;
</script>

<template>
  <div class="@container">
    <div class="flex flex-col gap-6 @md:flex-row @md:items-center">
      <div class="relative mx-auto h-44 w-44 shrink-0 @md:mx-0">
      <svg viewBox="0 0 176 176" class="h-full w-full -rotate-90">
        <circle cx="88" cy="88" :r="R" fill="none" :stroke-width="GROSOR" class="stroke-surface-high" />
        <circle
          v-for="a in arcos"
          :key="a.nombre"
          cx="88"
          cy="88"
          :r="R"
          fill="none"
          :stroke="a.color"
          :stroke-width="GROSOR"
          :stroke-dasharray="a.dash"
          :stroke-dashoffset="a.offset"
          stroke-linecap="butt"
        />
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center">
        <span class="text-label-caps uppercase text-on-surface-variant">Total</span>
        <span class="text-headline-md font-bold tabular-nums">
          <span class="text-body-sm text-on-surface-variant">S/</span> {{ monto(total) }}
        </span>
      </div>
    </div>

    <ul class="w-full flex-1 space-y-2">
      <li v-for="a in arcos" :key="a.nombre" class="flex items-center gap-2 text-body-sm">
        <span class="h-2.5 w-2.5 shrink-0 rounded-full" :style="{ backgroundColor: a.color }"></span>
        <span class="min-w-0 flex-1 truncate text-on-surface">{{ a.emoji }} {{ a.nombre }}</span>
        <span class="w-10 shrink-0 text-right tabular-nums text-on-surface-variant">{{ pct(a.frac) }}</span>
        <span class="shrink-0 whitespace-nowrap pl-2 text-right font-medium tabular-nums">S/ {{ monto(a.total) }}</span>
      </li>
      <li v-if="!arcos.length" class="text-body-sm text-on-surface-variant">Sin gastos este mes.</li>
    </ul>
    </div>
  </div>
</template>
