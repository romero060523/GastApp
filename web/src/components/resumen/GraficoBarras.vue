<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue';
import { monto } from '../../lib/formato.js';

// Barras de una sola serie (gasto por día del mes) → un solo hue (primary).
// Responsiva: mide su contenedor con ResizeObserver y dibuja en píxeles reales
// (viewBox == tamaño real), así llena ancho y alto sin distorsionar las barras.
const props = defineProps({ datos: { type: Array, default: () => [] } }); // [{ dia, total }] todos los días

const wrap = ref(null);
const W = ref(600);
const H = ref(220);
let ro = null;

onMounted(() => {
  ro = new ResizeObserver((entries) => {
    const r = entries[0].contentRect;
    if (r.width) W.value = r.width;
    if (r.height) H.value = r.height;
  });
  ro.observe(wrap.value);
});
onBeforeUnmount(() => ro?.disconnect());

const PT = 12;
const PB = 24;
const PL = 4;
const PR = 4;

const maxTotal = computed(() => Math.max(1, ...props.datos.map((d) => Number(d.total))));

const barras = computed(() => {
  const n = props.datos.length || 1;
  const areaW = W.value - PL - PR;
  const areaH = H.value - PT - PB;
  const paso = areaW / n;
  const ancho = Math.min(22, Math.max(3, paso - 4)); // gap ~4px
  return props.datos.map((d, i) => {
    const alto = (Number(d.total) / maxTotal.value) * areaH;
    return {
      dia: d.dia,
      total: Number(d.total),
      x: PL + i * paso + (paso - ancho) / 2,
      y: PT + (areaH - alto),
      ancho,
      alto: Math.max(0, alto),
      centro: PL + i * paso + paso / 2,
    };
  });
});

// Etiquetas del eje X: día 1, cada 5 y el último.
const ticks = computed(() => {
  const n = props.datos.length;
  return barras.value.filter((b) => b.dia === 1 || b.dia % 5 === 0 || b.dia === n);
});

const baseY = computed(() => H.value - PB);
const activa = ref(null);

// Tooltip en % del contenedor (W/H == píxeles reales, así que calza exacto).
const tipLeft = computed(() => (activa.value ? `${(activa.value.centro / W.value) * 100}%` : '0'));
const tipTop = computed(() => (activa.value ? `${(activa.value.y / H.value) * 100}%` : '0'));
</script>

<template>
  <div ref="wrap" class="relative min-h-[200px] w-full flex-1" @mouseleave="activa = null">
    <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" class="absolute inset-0 h-full w-full">
      <line :x1="PL" :y1="baseY" :x2="W - PR" :y2="baseY" class="stroke-outline-variant" stroke-width="1" />

      <rect
        v-for="b in barras"
        :key="b.dia"
        :x="b.x"
        :y="b.y"
        :width="b.ancho"
        :height="b.alto"
        rx="3"
        class="fill-primary transition-opacity"
        :class="activa && activa.dia !== b.dia ? 'opacity-40' : 'opacity-100'"
        @mouseenter="activa = b"
      >
        <title>Día {{ b.dia }} — S/ {{ monto(b.total) }}</title>
      </rect>

      <text
        v-for="t in ticks"
        :key="`t-${t.dia}`"
        :x="t.centro"
        :y="H - 8"
        text-anchor="middle"
        font-size="11"
        class="fill-on-surface-variant"
      >
        {{ t.dia }}
      </text>
    </svg>

    <div
      v-if="activa"
      class="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg px-2.5 py-1.5 text-label-caps font-medium shadow-md"
      :style="{ left: tipLeft, top: tipTop, backgroundColor: 'var(--on-surface)', color: 'var(--surface-lowest)' }"
    >
      Día {{ activa.dia }} · S/ {{ monto(activa.total) }}
    </div>
  </div>
</template>
