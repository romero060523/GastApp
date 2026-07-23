<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { api } from '../lib/api.js';
import { monto, montoConSimbolo, fechaSolo } from '../lib/formato.js';
import Modal from '../components/ui/Modal.vue';
import ModalDeuda from '../components/deudas/ModalDeuda.vue';
import ModalDetalleDeuda from '../components/deudas/ModalDetalleDeuda.vue';
import Avatar from '../components/deudas/Avatar.vue';

const tipoActivo = ref('por_cobrar');
const estado = ref('pendiente'); // 'pendiente' | '' (todas)
const q = ref('');
const items = ref([]);
const totales = ref({ por_cobrar: { saldo: 0, pendientes: 0 }, por_pagar: { saldo: 0, pendientes: 0 } });
const cargando = ref(true);
const error = ref('');

const neto = computed(() => totales.value.por_cobrar.saldo - totales.value.por_pagar.saldo);

const COLOR_TIPO = { por_cobrar: 'var(--color-positivo)', por_pagar: 'var(--color-negativo)' };
const BTN_ACCION =
  'flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-high';

function estadoBadge(d) {
  if (d.estado === 'pagada') return { texto: 'Pagada', clase: 'bg-positivo/10 text-positivo' };
  if (d.vencida) return { texto: 'Vencida', clase: 'bg-negativo/10 text-negativo' };
  return { texto: 'Pendiente', clase: 'bg-advertencia/10 text-advertencia' };
}
function pct(d) {
  return d.monto ? Math.min(100, (d.abonado / d.monto) * 100) : 0;
}

async function recargar() {
  cargando.value = true;
  error.value = '';
  try {
    const params = new URLSearchParams({ tipo: tipoActivo.value });
    if (estado.value) params.set('estado', estado.value);
    if (q.value.trim()) params.set('q', q.value.trim());
    const r = await api.get(`/deudas?${params.toString()}`);
    items.value = r.items;
    totales.value = r.totales;
  } catch (e) {
    error.value = e.message || 'No se pudieron cargar las deudas.';
    items.value = [];
  } finally {
    cargando.value = false;
  }
}

watch([tipoActivo, estado], recargar);
// El buscador va con debounce para no pegarle a la API en cada tecla.
let debounce;
watch(q, () => {
  clearTimeout(debounce);
  debounce = setTimeout(recargar, 300);
});
onMounted(recargar);

// --- Modales ---
const deudaModal = ref(null); // { deuda: null|Object }
const detalleId = ref(null);
const deudaABorrar = ref(null);
const borrando = ref(false);

function nuevaDeuda() {
  deudaModal.value = { deuda: null };
}
function editarDeuda(d) {
  deudaModal.value = { deuda: d };
}
function onGuardado() {
  deudaModal.value = null;
  recargar();
}
function onCambiado() {
  recargar();
}
async function confirmarBorrado() {
  borrando.value = true;
  try {
    await api.delete(`/deudas/${deudaABorrar.value.id}`);
    deudaABorrar.value = null;
    await recargar();
  } catch (e) {
    error.value = e.message || 'No se pudo borrar la deuda.';
  } finally {
    borrando.value = false;
  }
}
</script>

<template>
  <div class="space-y-5">
    <!-- Resumen: tarjetas que además seleccionan la dirección -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <button
        v-for="t in ['por_cobrar', 'por_pagar']"
        :key="t"
        type="button"
        class="rounded-2xl border-2 bg-surface-lowest p-5 text-left shadow-sm transition-colors"
        :class="tipoActivo === t ? '' : 'border-outline-variant/40 hover:bg-surface-low'"
        :style="tipoActivo === t ? { borderColor: COLOR_TIPO[t] } : {}"
        @click="tipoActivo = t"
      >
        <div class="flex items-center justify-between">
          <span class="text-label-caps uppercase text-on-surface-variant">
            {{ t === 'por_cobrar' ? 'Te deben' : 'Debes' }}
          </span>
          <span class="material-symbols-outlined text-[20px]" :style="{ color: COLOR_TIPO[t] }">
            {{ t === 'por_cobrar' ? 'call_received' : 'call_made' }}
          </span>
        </div>
        <p class="mt-2 text-display-amount-mobile font-bold tabular-nums" :style="{ color: COLOR_TIPO[t] }">
          <span class="text-headline-md font-medium text-on-surface-variant">S/</span> {{ monto(totales[t].saldo) }}
        </p>
        <p class="mt-1 text-body-sm text-on-surface-variant">
          {{ totales[t].pendientes }} pendiente{{ totales[t].pendientes === 1 ? '' : 's' }}
        </p>
      </button>
    </div>

    <!-- Balance neto -->
    <p class="text-body-sm text-on-surface-variant">
      Balance neto:
      <b class="tabular-nums" :style="{ color: neto >= 0 ? 'var(--color-positivo)' : 'var(--color-negativo)' }">
        {{ neto >= 0 ? '+' : '−' }}{{ montoConSimbolo(Math.abs(neto)) }}
      </b>
    </p>

    <!-- Controles: filtro estado + buscador + nueva -->
    <div class="flex flex-wrap items-center gap-3">
      <div class="inline-flex rounded-lg border border-outline-variant/60 bg-surface-lowest p-0.5">
        <button
          v-for="opt in [{ v: 'pendiente', t: 'Pendientes' }, { v: '', t: 'Todas' }]"
          :key="opt.v"
          type="button"
          class="rounded-md px-3 py-1.5 text-body-sm font-medium transition-colors"
          :class="estado === opt.v ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:bg-surface-high'"
          @click="estado = opt.v"
        >
          {{ opt.t }}
        </button>
      </div>
      <div class="relative min-w-[180px] flex-1">
        <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-on-surface-variant">search</span>
        <input
          v-model="q"
          type="search"
          placeholder="Buscar contraparte…"
          class="w-full rounded-lg border border-outline-variant bg-surface-lowest py-2 pl-10 pr-3 text-body-sm outline-none transition-all focus:border-transparent focus:ring-2 focus:ring-primary"
        />
      </div>
      <button
        class="flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-body-sm font-semibold text-on-primary transition-colors hover:bg-primary/90"
        @click="nuevaDeuda"
      >
        <span class="material-symbols-outlined text-[19px]">add</span>
        Nueva deuda
      </button>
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
      <div v-for="i in 4" :key="i" class="h-16 animate-pulse rounded-xl bg-surface-high"></div>
    </div>

    <!-- Vacío -->
    <div
      v-else-if="!items.length"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant/60 bg-surface-lowest py-16 text-center"
    >
      <span class="material-symbols-outlined mb-3 text-[44px] text-outline">handshake</span>
      <p class="text-headline-md font-semibold">
        {{ tipoActivo === 'por_cobrar' ? 'Nadie te debe' : 'No debes nada' }}
      </p>
      <p class="mt-1 text-body-sm text-on-surface-variant">
        {{ estado === 'pendiente' ? 'No hay deudas pendientes aquí.' : 'Registra una con “Nueva deuda”.' }}
      </p>
    </div>

    <template v-else>
      <!-- Tabla (desktop) -->
      <div class="hidden overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-lowest shadow-sm md:block">
        <table class="w-full text-left">
          <thead>
            <tr class="border-b border-outline-variant/40 text-label-caps uppercase text-on-surface-variant">
              <th class="px-5 py-3 font-semibold">Contraparte</th>
              <th class="px-5 py-3 font-semibold">Saldo</th>
              <th class="px-5 py-3 font-semibold">Vence</th>
              <th class="px-5 py-3 font-semibold">Estado</th>
              <th class="px-5 py-3 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="d in items" :key="d.id" class="border-b border-outline-variant/20 last:border-0 hover:bg-surface-low/60">
              <td class="px-5 py-3">
                <div class="flex items-center gap-3">
                  <Avatar :nombre="d.contraparte" size="sm" />
                  <div>
                    <p class="font-medium">{{ d.contraparte }}</p>
                    <p v-if="d.descripcion" class="text-body-sm text-on-surface-variant">{{ d.descripcion }}</p>
                  </div>
                </div>
              </td>
              <td class="px-5 py-3">
                <p class="font-semibold tabular-nums">{{ montoConSimbolo(d.saldo) }}</p>
                <div class="mt-1 flex items-center gap-2">
                  <div class="h-1.5 w-24 overflow-hidden rounded-full bg-surface-high">
                    <div class="h-full rounded-full" :style="{ width: pct(d) + '%', backgroundColor: COLOR_TIPO[d.tipo] }"></div>
                  </div>
                  <span class="text-body-sm text-on-surface-variant tabular-nums">de {{ montoConSimbolo(d.monto) }}</span>
                </div>
              </td>
              <td class="whitespace-nowrap px-5 py-3 text-body-sm" :class="d.vencida ? 'font-semibold text-negativo' : 'text-on-surface-variant'">
                {{ d.fecha_vencimiento ? fechaSolo(d.fecha_vencimiento) : '—' }}
              </td>
              <td class="px-5 py-3">
                <span class="inline-flex rounded-full px-2.5 py-1 text-label-caps font-semibold uppercase" :class="estadoBadge(d).clase">
                  {{ estadoBadge(d).texto }}
                </span>
              </td>
              <td class="px-5 py-3">
                <div class="flex items-center justify-end gap-1">
                  <button :class="BTN_ACCION" aria-label="Abonos" @click="detalleId = d.id">
                    <span class="material-symbols-outlined text-[19px]">payments</span>
                  </button>
                  <button :class="BTN_ACCION" aria-label="Editar" @click="editarDeuda(d)">
                    <span class="material-symbols-outlined text-[19px]">edit</span>
                  </button>
                  <button :class="BTN_ACCION" class="hover:!text-negativo" aria-label="Borrar" @click="deudaABorrar = d">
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
          v-for="d in items"
          :key="d.id"
          class="rounded-xl border border-l-4 border-outline-variant/40 bg-surface-lowest p-4 shadow-sm"
          :style="{ borderLeftColor: COLOR_TIPO[d.tipo] }"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <Avatar :nombre="d.contraparte" size="sm" />
              <div>
                <p class="font-medium">{{ d.contraparte }}</p>
                <p v-if="d.descripcion" class="text-body-sm text-on-surface-variant">{{ d.descripcion }}</p>
              </div>
            </div>
            <span class="whitespace-nowrap font-semibold tabular-nums">{{ montoConSimbolo(d.saldo) }}</span>
          </div>
          <div class="mt-2 flex items-center gap-2">
            <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-high">
              <div class="h-full rounded-full" :style="{ width: pct(d) + '%', backgroundColor: COLOR_TIPO[d.tipo] }"></div>
            </div>
            <span class="text-body-sm text-on-surface-variant tabular-nums">de {{ montoConSimbolo(d.monto) }}</span>
          </div>
          <div class="mt-3 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="inline-flex rounded-full px-2.5 py-1 text-label-caps font-semibold uppercase" :class="estadoBadge(d).clase">
                {{ estadoBadge(d).texto }}
              </span>
              <span v-if="d.fecha_vencimiento" class="text-body-sm" :class="d.vencida ? 'font-semibold text-negativo' : 'text-on-surface-variant'">
                Vence {{ fechaSolo(d.fecha_vencimiento) }}
              </span>
            </div>
            <div class="flex items-center gap-1">
              <button :class="BTN_ACCION" aria-label="Abonos" @click="detalleId = d.id">
                <span class="material-symbols-outlined text-[19px]">payments</span>
              </button>
              <button :class="BTN_ACCION" aria-label="Editar" @click="editarDeuda(d)">
                <span class="material-symbols-outlined text-[19px]">edit</span>
              </button>
              <button :class="BTN_ACCION" class="hover:!text-negativo" aria-label="Borrar" @click="deudaABorrar = d">
                <span class="material-symbols-outlined text-[19px]">delete</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Modales -->
    <ModalDeuda
      v-if="deudaModal"
      :deuda="deudaModal.deuda"
      :tipo-inicial="tipoActivo"
      @cerrar="deudaModal = null"
      @guardado="onGuardado"
    />
    <ModalDetalleDeuda
      v-if="detalleId"
      :deuda-id="detalleId"
      @cerrar="detalleId = null"
      @cambiado="onCambiado"
    />
    <Modal v-if="deudaABorrar" titulo="Borrar deuda" ancho="max-w-sm" @cerrar="deudaABorrar = null">
      <p class="text-body-lg">
        ¿Seguro que quieres borrar la deuda de
        <b>{{ deudaABorrar.contraparte }}</b> ({{ montoConSimbolo(deudaABorrar.monto) }})? Se borrarán también sus abonos.
      </p>
      <template #footer>
        <button
          type="button"
          class="rounded-lg border border-outline-variant px-4 py-2 text-body-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-high"
          @click="deudaABorrar = null"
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
