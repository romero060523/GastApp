<script setup>
import { computed } from 'vue';

const props = defineProps({
  page: { type: Number, required: true },
  total: { type: Number, required: true },
  limit: { type: Number, required: true },
});
const emit = defineEmits(['page']);

const totalPaginas = computed(() => Math.max(1, Math.ceil(props.total / props.limit)));
const desde = computed(() => (props.total === 0 ? 0 : (props.page - 1) * props.limit + 1));
const hasta = computed(() => Math.min(props.total, props.page * props.limit));

// Lista compacta de páginas con elipsis: 1 … p-1 p p+1 … N
const paginas = computed(() => {
  const t = totalPaginas.value;
  const p = props.page;
  if (t <= 7) return Array.from({ length: t }, (_, i) => i + 1);
  const out = [1];
  if (p > 3) out.push('…');
  for (let i = Math.max(2, p - 1); i <= Math.min(t - 1, p + 1); i++) out.push(i);
  if (p < t - 2) out.push('…');
  out.push(t);
  return out;
});

function ir(n) {
  if (typeof n === 'number' && n >= 1 && n <= totalPaginas.value && n !== props.page) emit('page', n);
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <p class="text-body-sm text-on-surface-variant">
      Mostrando {{ desde }}–{{ hasta }} de {{ total }} gastos
    </p>
    <div class="flex items-center gap-1">
      <button
        class="flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-high disabled:opacity-40 disabled:hover:bg-transparent"
        :disabled="page <= 1"
        aria-label="Anterior"
        @click="ir(page - 1)"
      >
        <span class="material-symbols-outlined text-[20px]">chevron_left</span>
      </button>

      <template v-for="(n, i) in paginas" :key="i">
        <span v-if="n === '…'" class="px-1 text-on-surface-variant">…</span>
        <button
          v-else
          class="h-9 min-w-9 rounded-lg px-2 text-body-sm font-medium transition-colors"
          :class="n === page ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:bg-surface-high'"
          @click="ir(n)"
        >
          {{ n }}
        </button>
      </template>

      <button
        class="flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-high disabled:opacity-40 disabled:hover:bg-transparent"
        :disabled="page >= totalPaginas"
        aria-label="Siguiente"
        @click="ir(page + 1)"
      >
        <span class="material-symbols-outlined text-[20px]">chevron_right</span>
      </button>
    </div>
  </div>
</template>
