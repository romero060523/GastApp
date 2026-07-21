<script setup>
import { onMounted, onBeforeUnmount } from 'vue';

defineProps({
  titulo: { type: String, default: '' },
  ancho: { type: String, default: 'max-w-lg' },
});
const emit = defineEmits(['cerrar']);

function onKey(e) {
  if (e.key === 'Escape') emit('cerrar');
}
onMounted(() => {
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey);
  document.body.style.overflow = '';
});
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/40 backdrop-blur-sm" @click="emit('cerrar')"></div>
      <div
        :class="ancho"
        class="relative z-10 max-h-[90dvh] w-full overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-lowest text-on-surface shadow-xl"
      >
        <div class="flex items-center justify-between border-b border-outline-variant/40 px-5 py-4">
          <h3 class="text-headline-md font-semibold">{{ titulo }}</h3>
          <button
            class="flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-high"
            aria-label="Cerrar"
            @click="emit('cerrar')"
          >
            <span class="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        <div class="max-h-[calc(90dvh-8rem)] overflow-y-auto px-5 py-4">
          <slot />
        </div>
        <div
          v-if="$slots.footer"
          class="flex justify-end gap-2 border-t border-outline-variant/40 px-5 py-4"
        >
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
