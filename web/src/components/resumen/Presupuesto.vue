<script setup>
import { computed } from 'vue';
import { monto } from '../../lib/formato.js';

const props = defineProps({
  presupuesto: { type: Number, default: null }, // monto meta del mes (o null)
  total: { type: Number, default: 0 }, // gastado del mes
});
const emit = defineEmits(['editar']);

const tiene = computed(() => props.presupuesto != null && props.presupuesto > 0);
const pct = computed(() => (tiene.value ? (props.total / props.presupuesto) * 100 : 0));
const pctBarra = computed(() => Math.min(100, Math.max(0, pct.value)));
const restante = computed(() => (props.presupuesto ?? 0) - props.total);
const excedido = computed(() => restante.value < 0);

// Verde hasta 80%, ámbar de 80 a 100%, rojo al pasarse.
const estado = computed(() => {
  if (pct.value > 100) return 'negativo';
  if (pct.value >= 80) return 'advertencia';
  return 'positivo';
});
const COLOR = {
  positivo: 'var(--color-positivo)',
  advertencia: 'var(--color-advertencia)',
  negativo: 'var(--color-negativo)',
};
</script>

<template>
  <section class="rounded-2xl border border-outline-variant/40 bg-surface-lowest p-6 shadow-sm">
    <div class="mb-4 flex items-center justify-between gap-3">
      <h2 class="text-headline-md font-semibold">Presupuesto del mes</h2>
      <button
        class="flex items-center gap-1 rounded-lg border border-outline-variant px-3 py-1.5 text-body-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-high"
        @click="emit('editar')"
      >
        <span class="material-symbols-outlined text-[18px]">{{ tiene ? 'edit' : 'add' }}</span>
        {{ tiene ? 'Editar' : 'Fijar' }}
      </button>
    </div>

    <template v-if="tiene">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p class="text-body-sm text-on-surface-variant">Gastado</p>
          <p class="text-headline-lg font-bold tabular-nums">
            <span class="text-body-sm font-medium text-on-surface-variant">S/</span> {{ monto(total) }}
            <span class="text-body-sm font-normal text-on-surface-variant">/ {{ monto(presupuesto) }}</span>
          </p>
        </div>
        <div class="text-right">
          <p class="text-body-sm text-on-surface-variant">{{ excedido ? 'Excedido' : 'Te queda' }}</p>
          <p class="text-headline-md font-bold tabular-nums" :style="{ color: COLOR[estado] }">
            <span class="text-body-sm font-medium">S/</span> {{ monto(Math.abs(restante)) }}
          </p>
        </div>
      </div>

      <div class="mt-3 h-3 w-full overflow-hidden rounded-full bg-surface-high">
        <div
          class="h-full rounded-full transition-all"
          :style="{ width: pctBarra + '%', backgroundColor: COLOR[estado] }"
        ></div>
      </div>
      <p class="mt-1.5 text-body-sm tabular-nums text-on-surface-variant">
        {{ Math.round(pct) }}% usado
        <template v-if="excedido"> · te pasaste por S/ {{ monto(-restante) }}</template>
      </p>
    </template>

    <div v-else class="flex flex-col items-center justify-center py-6 text-center">
      <span class="material-symbols-outlined mb-2 text-[36px] text-outline">savings</span>
      <p class="text-body-lg font-medium">Aún no fijas un presupuesto</p>
      <p class="mt-1 text-body-sm text-on-surface-variant">
        Define un monto para este mes y controla cuánto te queda.
      </p>
    </div>
  </section>
</template>
