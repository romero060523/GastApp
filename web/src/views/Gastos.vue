<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue';
import { api } from '../lib/api.js';
import { monto, fechaCorta } from '../lib/formato.js';
import { COLOR_MEDIO } from '../lib/paleta.js';
import { useCategoriasStore } from '../stores/categorias.js';
import EmojiCategoria from '../components/EmojiCategoria.vue';
import BadgeMedio from '../components/BadgeMedio.vue';
import Paginacion from '../components/ui/Paginacion.vue';
import Modal from '../components/ui/Modal.vue';
import ModalEditarGasto from '../components/gastos/ModalEditarGasto.vue';
import ModalImagen from '../components/gastos/ModalImagen.vue';

const LIMIT = 25;
const MEDIOS = [
  { v: 'yape', t: 'Yape' },
  { v: 'plin', t: 'Plin' },
  { v: 'bcp', t: 'BCP' },
  { v: 'efectivo', t: 'Efectivo' },
];

const cats = useCategoriasStore();

const filtros = reactive({ q: '', categoria: '', medio: '', desde: '', hasta: '' });
const page = ref(1);
const items = ref([]);
const total = ref(0);
const cargando = ref(true);
const error = ref('');

const hayFiltros = computed(
  () => !!(filtros.q || filtros.categoria || filtros.medio || filtros.desde || filtros.hasta),
);

const CAMPO =
  'w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-body-sm outline-none transition-all focus:border-transparent focus:ring-2 focus:ring-primary';
const BTN_ACCION =
  'flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-high';

async function recargar() {
  cargando.value = true;
  error.value = '';
  try {
    const params = new URLSearchParams();
    if (filtros.q) params.set('q', filtros.q);
    if (filtros.categoria) params.set('categoria', filtros.categoria);
    if (filtros.medio) params.set('medio', filtros.medio);
    if (filtros.desde) params.set('desde', filtros.desde);
    if (filtros.hasta) params.set('hasta', filtros.hasta);
    params.set('page', String(page.value));
    params.set('limit', String(LIMIT));
    const r = await api.get(`/gastos?${params.toString()}`);
    items.value = r.items;
    total.value = r.total;
  } catch (e) {
    error.value = e.message || 'No se pudieron cargar los gastos.';
    items.value = [];
    total.value = 0;
  } finally {
    cargando.value = false;
  }
}

// Cambios de filtro → vuelve a página 1 (con debounce para el buscador).
let debounce;
watch(
  filtros,
  () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      page.value = 1;
      recargar();
    }, 300);
  },
  { deep: true },
);

function irPagina(n) {
  page.value = n;
  recargar();
}

function limpiar() {
  filtros.q = '';
  filtros.categoria = '';
  filtros.medio = '';
  filtros.desde = '';
  filtros.hasta = '';
}

// --- Modales ---
const gastoAEditar = ref(null);
const gastoImagen = ref(null);
const gastoABorrar = ref(null);
const borrando = ref(false);

function onGuardado(actualizado) {
  const i = items.value.findIndex((g) => g.id === actualizado.id);
  if (i >= 0) items.value[i] = actualizado;
  gastoAEditar.value = null;
}

async function confirmarBorrado() {
  borrando.value = true;
  try {
    await api.delete(`/gastos/${gastoABorrar.value.id}`);
    if (items.value.length === 1 && page.value > 1) page.value -= 1;
    gastoABorrar.value = null;
    await recargar();
  } catch (e) {
    error.value = e.message || 'No se pudo borrar el gasto.';
  } finally {
    borrando.value = false;
  }
}

onMounted(async () => {
  await cats.cargar().catch(() => {});
  recargar();
});
</script>

<template>
  <div class="space-y-4">
    <!-- Filtros -->
    <div class="space-y-3 rounded-2xl border border-outline-variant/40 bg-surface-lowest p-4 shadow-sm">
      <div class="flex flex-wrap gap-3">
        <div class="relative min-w-[200px] flex-[2]">
          <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-on-surface-variant">search</span>
          <input v-model="filtros.q" type="search" placeholder="Buscar destinatario o nota…" :class="CAMPO" class="pl-10" />
        </div>
        <select v-model="filtros.categoria" :class="CAMPO" class="min-w-[160px] flex-1">
          <option value="">Todas las categorías</option>
          <option v-for="c in cats.items" :key="c.id" :value="c.id">{{ c.emoji }} {{ c.nombre }}</option>
        </select>
        <select v-model="filtros.medio" :class="CAMPO" class="min-w-[150px] flex-1">
          <option value="">Todos los medios</option>
          <option v-for="m in MEDIOS" :key="m.v" :value="m.v">{{ m.t }}</option>
        </select>
        <div class="flex min-w-[280px] flex-1 items-center gap-2">
          <input v-model="filtros.desde" type="date" :class="CAMPO" class="min-w-0 flex-1" aria-label="Desde" />
          <span class="shrink-0 text-on-surface-variant">–</span>
          <input v-model="filtros.hasta" type="date" :class="CAMPO" class="min-w-0 flex-1" aria-label="Hasta" />
        </div>
      </div>
      <div v-if="hayFiltros" class="flex justify-end">
        <button class="flex items-center gap-1 text-body-sm text-on-surface-variant transition-colors hover:text-primary" @click="limpiar">
          <span class="material-symbols-outlined text-[18px]">filter_alt_off</span>
          Limpiar filtros
        </button>
      </div>
    </div>

    <!-- Error -->
    <div
      v-if="error"
      class="flex items-center gap-3 rounded-xl border border-negativo/30 bg-negativo/5 p-4 text-body-sm text-negativo"
    >
      <span class="material-symbols-outlined">error</span>
      <span>{{ error }}</span>
      <button class="ml-auto font-semibold underline" @click="recargar">Reintentar</button>
    </div>

    <!-- Carga -->
    <div v-else-if="cargando" class="space-y-2">
      <div v-for="i in 6" :key="i" class="h-16 animate-pulse rounded-xl bg-surface-high"></div>
    </div>

    <!-- Vacío -->
    <div
      v-else-if="!items.length"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant/60 bg-surface-lowest py-16 text-center"
    >
      <span class="material-symbols-outlined mb-3 text-[44px] text-outline">receipt_long</span>
      <p class="text-headline-md font-semibold">Sin gastos</p>
      <p class="mt-1 text-body-sm text-on-surface-variant">
        {{ hayFiltros ? 'No hay gastos con esos filtros.' : 'Registra tus gastos desde el bot de Telegram.' }}
      </p>
    </div>

    <template v-else>
      <!-- Tabla (desktop) -->
      <div class="hidden overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-lowest shadow-sm md:block">
        <table class="w-full text-left">
          <thead>
            <tr class="border-b border-outline-variant/40 text-label-caps uppercase text-on-surface-variant">
              <th class="px-5 py-3 font-semibold">Categoría</th>
              <th class="px-5 py-3 font-semibold">Destinatario / Nota</th>
              <th class="px-5 py-3 font-semibold">Fecha</th>
              <th class="px-5 py-3 text-right font-semibold">Monto</th>
              <th class="px-5 py-3 font-semibold">Medio</th>
              <th class="px-5 py-3 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="g in items" :key="g.id" class="border-b border-outline-variant/20 last:border-0 hover:bg-surface-low/60">
              <td class="px-5 py-3">
                <div class="flex items-center gap-2">
                  <EmojiCategoria :emoji="g.categoria_emoji" size="sm" />
                  <span class="font-medium">{{ g.categoria_nombre || 'Sin categoría' }}</span>
                </div>
              </td>
              <td class="px-5 py-3">
                <p class="font-medium">{{ g.destinatario || '—' }}</p>
                <p v-if="g.nota" class="text-body-sm text-on-surface-variant">{{ g.nota }}</p>
              </td>
              <td class="whitespace-nowrap px-5 py-3 text-body-sm text-on-surface-variant">{{ fechaCorta(g.fecha_operacion) }}</td>
              <td class="whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums">
                <span class="text-body-sm font-medium text-on-surface-variant">S/</span> {{ monto(g.monto) }}
              </td>
              <td class="px-5 py-3"><BadgeMedio :medio="g.medio" /></td>
              <td class="px-5 py-3">
                <div class="flex items-center justify-end gap-1">
                  <button :class="BTN_ACCION" aria-label="Editar" @click="gastoAEditar = g">
                    <span class="material-symbols-outlined text-[19px]">edit</span>
                  </button>
                  <button v-if="g.telegram_file_id" :class="BTN_ACCION" aria-label="Ver comprobante" @click="gastoImagen = g">
                    <span class="material-symbols-outlined text-[19px]">image</span>
                  </button>
                  <button :class="BTN_ACCION" class="hover:!text-negativo" aria-label="Borrar" @click="gastoABorrar = g">
                    <span class="material-symbols-outlined text-[19px]">delete</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Cards (móvil) -->
      <div class="space-y-3 md:hidden">
        <div
          v-for="g in items"
          :key="g.id"
          class="rounded-xl border border-l-4 border-outline-variant/40 bg-surface-lowest p-4 shadow-sm"
          :style="{ borderLeftColor: COLOR_MEDIO[g.medio] || '#777587' }"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-2">
              <EmojiCategoria :emoji="g.categoria_emoji" size="sm" />
              <span class="font-medium">{{ g.categoria_nombre || 'Sin categoría' }}</span>
            </div>
            <span class="whitespace-nowrap font-semibold tabular-nums">
              <span class="text-body-sm font-medium text-on-surface-variant">S/</span> {{ monto(g.monto) }}
            </span>
          </div>
          <p v-if="g.destinatario || g.nota" class="mt-2 text-body-sm">
            <span v-if="g.destinatario" class="font-medium">{{ g.destinatario }}</span>
            <span v-if="g.nota" class="text-on-surface-variant">{{ g.destinatario ? ' · ' : '' }}{{ g.nota }}</span>
          </p>
          <div class="mt-3 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="text-body-sm text-on-surface-variant">{{ fechaCorta(g.fecha_operacion) }}</span>
              <BadgeMedio :medio="g.medio" />
            </div>
            <div class="flex items-center gap-1">
              <button :class="BTN_ACCION" aria-label="Editar" @click="gastoAEditar = g">
                <span class="material-symbols-outlined text-[19px]">edit</span>
              </button>
              <button v-if="g.telegram_file_id" :class="BTN_ACCION" aria-label="Ver comprobante" @click="gastoImagen = g">
                <span class="material-symbols-outlined text-[19px]">image</span>
              </button>
              <button :class="BTN_ACCION" class="hover:!text-negativo" aria-label="Borrar" @click="gastoABorrar = g">
                <span class="material-symbols-outlined text-[19px]">delete</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <Paginacion :page="page" :total="total" :limit="LIMIT" @page="irPagina" />
    </template>

    <!-- Modales -->
    <ModalEditarGasto
      v-if="gastoAEditar"
      :gasto="gastoAEditar"
      :categorias="cats.items"
      @cerrar="gastoAEditar = null"
      @guardado="onGuardado"
    />
    <ModalImagen v-if="gastoImagen" :gasto="gastoImagen" @cerrar="gastoImagen = null" />
    <Modal v-if="gastoABorrar" titulo="Borrar gasto" ancho="max-w-sm" @cerrar="gastoABorrar = null">
      <p class="text-body-lg">
        ¿Seguro que quieres borrar este gasto de
        <b class="tabular-nums">S/ {{ monto(gastoABorrar.monto) }}</b>? Esta acción no se puede deshacer.
      </p>
      <template #footer>
        <button
          type="button"
          class="rounded-lg border border-outline-variant px-4 py-2 text-body-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-high"
          @click="gastoABorrar = null"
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
