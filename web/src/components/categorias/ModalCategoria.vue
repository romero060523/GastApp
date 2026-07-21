<script setup>
import { ref, reactive, computed } from 'vue';
import { useCategoriasStore } from '../../stores/categorias.js';
import Modal from '../ui/Modal.vue';

const props = defineProps({ categoria: { type: Object, default: null } });
const emit = defineEmits(['cerrar', 'guardado']);

const cats = useCategoriasStore();
const esEdicion = computed(() => !!props.categoria);

const form = reactive({
  nombre: props.categoria?.nombre ?? '',
  emoji: props.categoria?.emoji ?? '',
});
const guardando = ref(false);
const error = ref('');

const EMOJIS = ['🍔', '🍽️', '🚗', '🏠', '💡', '🛒', '💊', '🎮', '📚', '✈️', '🎁', '💰', '☕', '👕', '🐶', '📦'];

const ETIQUETA = 'mb-1 block text-label-caps uppercase text-on-surface-variant';
const CAMPO =
  'w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-body-lg outline-none transition-all focus:border-transparent focus:ring-2 focus:ring-primary';

async function guardar() {
  const nombre = form.nombre.trim();
  if (!nombre) {
    error.value = 'El nombre es obligatorio.';
    return;
  }
  guardando.value = true;
  error.value = '';
  try {
    const datos = { nombre, emoji: form.emoji.trim() || '📦' };
    if (esEdicion.value) await cats.actualizar(props.categoria.id, datos);
    else await cats.crear(datos);
    emit('guardado');
  } catch (e) {
    error.value = e.message || 'No se pudo guardar la categoría.';
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <Modal :titulo="esEdicion ? 'Editar categoría' : 'Nueva categoría'" ancho="max-w-md" @cerrar="emit('cerrar')">
    <form id="formCategoria" class="space-y-4" @submit.prevent="guardar">
      <div class="flex items-center gap-3">
        <span class="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-surface-high text-3xl">
          {{ form.emoji || '📦' }}
        </span>
        <div class="flex-1">
          <label :class="ETIQUETA" for="cat-nombre">Nombre</label>
          <input id="cat-nombre" v-model="form.nombre" type="text" :class="CAMPO" placeholder="Ej. Alimentación" />
        </div>
      </div>
      <div>
        <label :class="ETIQUETA" for="cat-emoji">Emoji</label>
        <input id="cat-emoji" v-model="form.emoji" type="text" maxlength="4" :class="CAMPO" placeholder="📦" />
        <div class="mt-2 flex flex-wrap gap-1">
          <button
            v-for="e in EMOJIS"
            :key="e"
            type="button"
            class="flex h-9 w-9 items-center justify-center rounded-lg text-xl transition-colors hover:bg-surface-high"
            :class="form.emoji === e ? 'bg-surface-high ring-2 ring-primary' : ''"
            @click="form.emoji = e"
          >
            {{ e }}
          </button>
        </div>
      </div>
      <p v-if="error" class="text-body-sm text-negativo">{{ error }}</p>
    </form>

    <template #footer>
      <button
        type="button"
        class="rounded-lg border border-outline-variant px-4 py-2 text-body-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-high"
        @click="emit('cerrar')"
      >
        Cancelar
      </button>
      <button
        form="formCategoria"
        type="submit"
        :disabled="guardando"
        class="rounded-lg bg-primary px-4 py-2 text-body-sm font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
      >
        {{ guardando ? 'Guardando…' : 'Guardar' }}
      </button>
    </template>
  </Modal>
</template>
