<script setup>
import { computed } from 'vue';
import { NOMBRE_MEDIO } from '../lib/formato.js';

const props = defineProps({ medio: { type: String, required: true } });

// Acento de marca solo como punto identificador (regla del design system):
// el texto queda en on-surface para ser legible en claro y oscuro.
const COLOR = { yape: '#7a2e8f', plin: '#0aa2b0', bcp: '#0b3a8c', efectivo: '#059669' };
const color = computed(() => COLOR[props.medio] || '#777587');
const nombre = computed(() => NOMBRE_MEDIO[props.medio] || props.medio);
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full bg-surface-high px-2.5 py-1 text-label-caps font-semibold uppercase text-on-surface-variant"
  >
    <span class="h-1.5 w-1.5 rounded-full" :style="{ backgroundColor: color }"></span>
    {{ nombre }}
  </span>
</template>
