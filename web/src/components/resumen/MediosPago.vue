<script setup>
import { monto, NOMBRE_MEDIO } from '../../lib/formato.js';
import { COLOR_MEDIO } from '../../lib/paleta.js';

defineProps({ datos: { type: Array, default: () => [] } }); // [{ medio, total }]

const ICONO = { yape: 'smartphone', plin: 'smartphone', bcp: 'account_balance', efectivo: 'payments' };
</script>

<template>
  <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
    <div
      v-for="m in datos"
      :key="m.medio"
      class="rounded-xl border border-outline-variant/40 bg-surface-low p-4"
    >
      <div class="flex items-center gap-2">
        <span
          class="flex h-8 w-8 items-center justify-center rounded-full text-white"
          :style="{ backgroundColor: COLOR_MEDIO[m.medio] || '#777587' }"
        >
          <span class="material-symbols-outlined text-[18px]">{{ ICONO[m.medio] || 'payments' }}</span>
        </span>
        <span class="text-body-sm font-medium">{{ NOMBRE_MEDIO[m.medio] || m.medio }}</span>
      </div>
      <p class="mt-2 text-headline-md font-bold tabular-nums">
        <span class="text-body-sm font-medium text-on-surface-variant">S/</span> {{ monto(m.total) }}
      </p>
    </div>
    <p v-if="!datos.length" class="col-span-full text-body-sm text-on-surface-variant">
      Sin movimientos este mes.
    </p>
  </div>
</template>
