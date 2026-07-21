<script setup>
import { ref, onMounted } from 'vue';
import { useCategoriasStore } from '../stores/categorias.js';
import EmojiCategoria from '../components/EmojiCategoria.vue';
import Modal from '../components/ui/Modal.vue';
import ModalCategoria from '../components/categorias/ModalCategoria.vue';

const cats = useCategoriasStore();
const cargando = ref(true);
const error = ref('');

const modalAbierto = ref(false);
const editando = ref(null); // categoría en edición; null = crear

const aBorrar = ref(null);
const borrando = ref(false);
const errorBorrar = ref('');

const BTN_ACCION =
  'flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-high';

async function cargar() {
  cargando.value = true;
  error.value = '';
  try {
    await cats.cargar(true);
  } catch (e) {
    error.value = e.message || 'No se pudieron cargar las categorías.';
  } finally {
    cargando.value = false;
  }
}

function abrirNueva() {
  editando.value = null;
  modalAbierto.value = true;
}
function abrirEditar(c) {
  editando.value = c;
  modalAbierto.value = true;
}
function onGuardado() {
  modalAbierto.value = false;
  editando.value = null;
}

function pedirBorrar(c) {
  aBorrar.value = c;
  errorBorrar.value = '';
}
async function confirmarBorrado() {
  borrando.value = true;
  errorBorrar.value = '';
  try {
    await cats.eliminar(aBorrar.value.id);
    aBorrar.value = null;
  } catch (e) {
    // 409 del server: "No se puede borrar: tiene N gasto(s) asociados."
    errorBorrar.value = e.message || 'No se pudo borrar la categoría.';
  } finally {
    borrando.value = false;
  }
}

onMounted(cargar);
</script>

<template>
  <div class="space-y-4">
    <!-- Encabezado -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-body-sm text-on-surface-variant">Gestiona las categorías de tus gastos.</p>
      <button
        class="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-body-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-primary/90"
        @click="abrirNueva"
      >
        <span class="material-symbols-outlined text-[20px]">add</span>
        Nueva categoría
      </button>
    </div>

    <!-- Error -->
    <div
      v-if="error"
      class="flex items-center gap-3 rounded-xl border border-negativo/30 bg-negativo/5 p-4 text-body-sm text-negativo"
    >
      <span class="material-symbols-outlined">error</span>
      <span>{{ error }}</span>
      <button class="ml-auto font-semibold underline" @click="cargar">Reintentar</button>
    </div>

    <!-- Carga -->
    <div v-else-if="cargando" class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="i in 6" :key="i" class="h-[72px] animate-pulse rounded-2xl bg-surface-high"></div>
    </div>

    <!-- Vacío -->
    <div
      v-else-if="!cats.items.length"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant/60 bg-surface-lowest py-16 text-center"
    >
      <span class="material-symbols-outlined mb-3 text-[44px] text-outline">category</span>
      <p class="text-headline-md font-semibold">Sin categorías</p>
      <p class="mt-1 text-body-sm text-on-surface-variant">Crea tu primera categoría para clasificar gastos.</p>
    </div>

    <!-- Lista -->
    <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="c in cats.items"
        :key="c.id"
        class="flex items-center gap-3 rounded-2xl border border-outline-variant/40 bg-surface-lowest p-4 shadow-sm"
      >
        <EmojiCategoria :emoji="c.emoji" />
        <span class="min-w-0 flex-1 truncate font-medium">{{ c.nombre }}</span>
        <div class="flex items-center gap-1">
          <button :class="BTN_ACCION" aria-label="Editar" @click="abrirEditar(c)">
            <span class="material-symbols-outlined text-[19px]">edit</span>
          </button>
          <button :class="BTN_ACCION" class="hover:!text-negativo" aria-label="Borrar" @click="pedirBorrar(c)">
            <span class="material-symbols-outlined text-[19px]">delete</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal crear / editar -->
    <ModalCategoria
      v-if="modalAbierto"
      :categoria="editando"
      @cerrar="modalAbierto = false"
      @guardado="onGuardado"
    />

    <!-- Confirmar borrado -->
    <Modal v-if="aBorrar" titulo="Borrar categoría" ancho="max-w-sm" @cerrar="aBorrar = null">
      <p class="text-body-lg">
        ¿Seguro que quieres borrar la categoría <b>{{ aBorrar.emoji }} {{ aBorrar.nombre }}</b>?
      </p>
      <p v-if="errorBorrar" class="mt-3 rounded-lg bg-negativo/5 p-3 text-body-sm text-negativo">
        {{ errorBorrar }}
      </p>
      <template #footer>
        <button
          type="button"
          class="rounded-lg border border-outline-variant px-4 py-2 text-body-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-high"
          @click="aBorrar = null"
        >
          Cancelar
        </button>
        <button
          type="button"
          :disabled="borrando"
          class="rounded-lg bg-negativo px-4 py-2 text-body-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          @click="confirmarBorrado"
        >
          {{ borrando ? 'Borrando…' : 'Borrar' }}
        </button>
      </template>
    </Modal>
  </div>
</template>
