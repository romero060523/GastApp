<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { api } from '../../lib/api.js';
import Modal from '../ui/Modal.vue';

const props = defineProps({ gasto: { type: Object, required: true } });
const emit = defineEmits(['cerrar']);

const url = ref('');
const cargando = ref(true);
const error = ref('');

onMounted(async () => {
  try {
    // El proxy exige Bearer, así que se baja como blob (no sirve <img src> directo).
    const res = await api.raw(`/gastos/${props.gasto.id}/imagen`);
    url.value = URL.createObjectURL(await res.blob());
  } catch (e) {
    error.value = e.status === 404 ? 'La imagen ya no está disponible.' : e.message || 'No se pudo cargar la imagen.';
  } finally {
    cargando.value = false;
  }
});
onBeforeUnmount(() => {
  if (url.value) URL.revokeObjectURL(url.value);
});
</script>

<template>
  <Modal titulo="Comprobante" ancho="max-w-md" @cerrar="emit('cerrar')">
    <div class="flex min-h-[200px] items-center justify-center">
      <div
        v-if="cargando"
        class="h-8 w-8 animate-spin rounded-full border-2 border-outline-variant border-t-primary"
      ></div>
      <p v-else-if="error" class="text-body-sm text-on-surface-variant">{{ error }}</p>
      <img v-else :src="url" alt="Comprobante del gasto" class="max-h-[70dvh] w-full rounded-lg object-contain" />
    </div>
  </Modal>
</template>
