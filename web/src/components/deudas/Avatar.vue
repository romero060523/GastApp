<script setup>
import { computed } from 'vue';

const props = defineProps({
  nombre: { type: String, default: '' },
  size: { type: String, default: 'md' }, // 'sm' | 'md'
});

// Paleta de acentos (misma familia que marcas/semánticos), color estable por nombre.
const PALETA = ['#7a2e8f', '#0aa2b0', '#0b3a8c', '#059669', '#4f46e5', '#d95926', '#c98500', '#e11d48'];

const inicial = computed(() => (props.nombre.trim()[0] || '?').toUpperCase());
const color = computed(() => {
  let h = 0;
  for (const c of props.nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETA[h % PALETA.length];
});
const dim = computed(() => (props.size === 'sm' ? 'h-8 w-8 text-body-sm' : 'h-12 w-12 text-headline-md'));
</script>

<template>
  <span
    class="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
    :class="dim"
    :style="{ backgroundColor: color }"
  >
    {{ inicial }}
  </span>
</template>
