<script setup>
defineProps({
  etiqueta: { type: String, required: true },
  sub: { type: String, default: '' },
  icono: { type: String, default: '' },
});
</script>

<template>
  <div class="rounded-2xl border border-outline-variant/40 bg-surface-lowest p-5 shadow-sm">
    <div class="flex items-center justify-between">
      <span class="text-label-caps uppercase text-on-surface-variant">{{ etiqueta }}</span>
      <span v-if="icono" class="material-symbols-outlined text-[20px] text-primary-accent">{{ icono }}</span>
    </div>
    <div class="mt-2">
      <slot />
    </div>
    <p v-if="sub" class="mt-1 text-body-sm text-on-surface-variant">{{ sub }}</p>
  </div>
</template>
