<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { api } from '../../lib/api.js';
import { montoConSimbolo, fechaSolo, hoyLima } from '../../lib/formato.js';
import Modal from '../ui/Modal.vue';

const props = defineProps({
  deudaId: { type: Number, required: true },
});
const emit = defineEmits(['cerrar', 'cambiado']);

const deuda = ref(null);
const cargando = ref(true);
const error = ref('');

const nuevoAbono = reactive({ monto: '', fecha: hoyLima(), nota: '' });
const guardando = ref(false);
const abonoError = ref('');
const quitandoId = ref(null);
const huboCambio = ref(false);

const CAMPO =
  'w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-body-sm outline-none transition-all focus:border-transparent focus:ring-2 focus:ring-primary';

const esCobrar = computed(() => deuda.value?.tipo === 'por_cobrar');
const saldado = computed(() => deuda.value && deuda.value.saldo <= 0);
const pctAbonado = computed(() => {
  if (!deuda.value || !deuda.value.monto) return 0;
  return Math.min(100, (deuda.value.abonado / deuda.value.monto) * 100);
});
const colorTipo = computed(() =>
  esCobrar.value ? 'var(--color-positivo)' : 'var(--color-negativo)',
);

async function cargar() {
  cargando.value = true;
  error.value = '';
  try {
    deuda.value = await api.get(`/deudas/${props.deudaId}`);
  } catch (e) {
    error.value = e.message || 'No se pudo cargar la deuda.';
  } finally {
    cargando.value = false;
  }
}
onMounted(cargar);

async function registrarAbono() {
  const m = Number(nuevoAbono.monto);
  if (!(m > 0)) {
    abonoError.value = 'El monto debe ser mayor a 0.';
    return;
  }
  if (m > deuda.value.saldo + 1e-9) {
    abonoError.value = `No puede exceder el saldo (${montoConSimbolo(deuda.value.saldo)}).`;
    return;
  }
  guardando.value = true;
  abonoError.value = '';
  try {
    deuda.value = await api.post(`/deudas/${props.deudaId}/abonos`, {
      monto: m,
      fecha: nuevoAbono.fecha,
      nota: nuevoAbono.nota.trim() || null,
    });
    nuevoAbono.monto = '';
    nuevoAbono.nota = '';
    huboCambio.value = true;
  } catch (e) {
    abonoError.value = e.message || 'No se pudo registrar el abono.';
  } finally {
    guardando.value = false;
  }
}

async function quitarAbono(abono) {
  quitandoId.value = abono.id;
  abonoError.value = '';
  try {
    deuda.value = await api.delete(`/deudas/${props.deudaId}/abonos/${abono.id}`);
    huboCambio.value = true;
  } catch (e) {
    abonoError.value = e.message || 'No se pudo quitar el abono.';
  } finally {
    quitandoId.value = null;
  }
}

function cerrar() {
  if (huboCambio.value) emit('cambiado');
  emit('cerrar');
}
</script>

<template>
  <Modal titulo="Detalle de la deuda" ancho="max-w-lg" @cerrar="cerrar">
    <div v-if="cargando" class="space-y-3">
      <div class="h-20 animate-pulse rounded-xl bg-surface-high"></div>
      <div class="h-24 animate-pulse rounded-xl bg-surface-high"></div>
    </div>

    <p v-else-if="error" class="text-body-sm text-negativo">{{ error }}</p>

    <div v-else-if="deuda" class="space-y-5">
      <!-- Cabecera: contraparte + saldo -->
      <div class="rounded-xl border border-outline-variant/40 bg-surface-low p-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-body-sm text-on-surface-variant">
              {{ esCobrar ? 'Te debe' : 'Le debes a' }}
            </p>
            <p class="text-headline-md font-semibold">{{ deuda.contraparte }}</p>
            <p v-if="deuda.descripcion" class="mt-0.5 text-body-sm text-on-surface-variant">
              {{ deuda.descripcion }}
            </p>
          </div>
          <div class="text-right">
            <p class="text-body-sm text-on-surface-variant">Saldo</p>
            <p class="text-headline-lg font-bold tabular-nums" :style="{ color: saldado ? 'var(--color-positivo)' : colorTipo }">
              {{ montoConSimbolo(deuda.saldo) }}
            </p>
          </div>
        </div>

        <!-- Progreso abonado -->
        <div class="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-surface-high">
          <div class="h-full rounded-full transition-all" :style="{ width: pctAbonado + '%', backgroundColor: colorTipo }"></div>
        </div>
        <p class="mt-1.5 text-body-sm text-on-surface-variant tabular-nums">
          Abonado {{ montoConSimbolo(deuda.abonado) }} de {{ montoConSimbolo(deuda.monto) }}
          <span v-if="deuda.fecha_vencimiento"> · vence {{ fechaSolo(deuda.fecha_vencimiento) }}</span>
        </p>
      </div>

      <!-- Registrar abono -->
      <div v-if="!saldado">
        <h4 class="mb-2 text-label-caps uppercase text-on-surface-variant">Registrar abono</h4>
        <form class="flex flex-wrap items-end gap-2" @submit.prevent="registrarAbono">
          <div class="flex min-w-[160px] flex-1 items-stretch gap-1">
            <input v-model="nuevoAbono.monto" type="number" step="0.01" min="0" inputmode="decimal" :class="CAMPO" placeholder="Monto S/" />
            <button
              type="button"
              class="shrink-0 rounded-lg border border-outline-variant px-2.5 text-label-caps font-semibold uppercase text-primary transition-colors hover:bg-primary/10"
              :title="`Abonar el saldo completo (${montoConSimbolo(deuda.saldo)})`"
              @click="nuevoAbono.monto = deuda.saldo"
            >
              Completo
            </button>
          </div>
          <div class="min-w-[140px] flex-1">
            <input v-model="nuevoAbono.fecha" type="date" :class="CAMPO" />
          </div>
          <div class="min-w-[140px] flex-[2]">
            <input v-model="nuevoAbono.nota" type="text" :class="CAMPO" placeholder="Nota (opcional)" />
          </div>
          <button
            type="submit"
            :disabled="guardando"
            class="rounded-lg bg-primary px-4 py-2 text-body-sm font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {{ guardando ? '…' : 'Abonar' }}
          </button>
        </form>
        <p v-if="abonoError" class="mt-1.5 text-body-sm text-negativo">{{ abonoError }}</p>
      </div>
      <div v-else class="flex items-center gap-2 rounded-lg bg-positivo/10 px-4 py-3 text-body-sm font-medium text-positivo">
        <span class="material-symbols-outlined text-[20px]">check_circle</span>
        Deuda saldada por completo.
      </div>

      <!-- Historial de abonos -->
      <div>
        <h4 class="mb-2 text-label-caps uppercase text-on-surface-variant">
          Abonos ({{ deuda.abonos.length }})
        </h4>
        <p v-if="!deuda.abonos.length" class="text-body-sm text-on-surface-variant">
          Todavía no hay abonos registrados.
        </p>
        <ul v-else class="divide-y divide-outline-variant/30 rounded-xl border border-outline-variant/40">
          <li v-for="a in deuda.abonos" :key="a.id" class="flex items-center justify-between gap-3 px-4 py-2.5">
            <div>
              <p class="font-semibold tabular-nums">{{ montoConSimbolo(a.monto) }}</p>
              <p class="text-body-sm text-on-surface-variant">
                {{ fechaSolo(a.fecha) }}<span v-if="a.nota"> · {{ a.nota }}</span>
              </p>
            </div>
            <button
              :disabled="quitandoId === a.id"
              class="flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-high hover:text-negativo disabled:opacity-50"
              aria-label="Quitar abono"
              @click="quitarAbono(a)"
            >
              <span class="material-symbols-outlined text-[19px]">delete</span>
            </button>
          </li>
        </ul>
      </div>
    </div>

    <template #footer>
      <button
        type="button"
        class="rounded-lg border border-outline-variant px-4 py-2 text-body-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-high"
        @click="cerrar"
      >
        Cerrar
      </button>
    </template>
  </Modal>
</template>
