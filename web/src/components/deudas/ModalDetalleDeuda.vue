<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { api } from '../../lib/api.js';
import { montoConSimbolo, fechaSolo, hoyLima, venceTexto, NOMBRE_MEDIO } from '../../lib/formato.js';
import { COLOR_MEDIO } from '../../lib/paleta.js';
import Modal from '../ui/Modal.vue';
import BadgeMedio from '../BadgeMedio.vue';
import Avatar from './Avatar.vue';

const props = defineProps({
  deudaId: { type: Number, required: true },
});
const emit = defineEmits(['cerrar', 'cambiado']);

const deuda = ref(null);
const cargando = ref(true);
const error = ref('');

const MEDIOS = ['efectivo', 'yape', 'plin', 'bcp'];
const nuevoAbono = reactive({ monto: '', fecha: hoyLima(), nota: '', medio: 'efectivo' });
const guardando = ref(false);
const abonoError = ref('');
const quitandoId = ref(null);
const huboCambio = ref(false);

const CAMPO =
  'w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-body-sm outline-none transition-all focus:border-transparent focus:ring-2 focus:ring-primary';

const esCobrar = computed(() => deuda.value?.tipo === 'por_cobrar');
const saldado = computed(() => deuda.value && deuda.value.saldo <= 0);
const colorTipo = computed(() => (esCobrar.value ? 'var(--color-positivo)' : 'var(--color-negativo)'));
const badgeDir = computed(() =>
  esCobrar.value
    ? { texto: 'Te deben', clase: 'bg-positivo/10 text-positivo' }
    : { texto: 'Debes', clase: 'bg-negativo/10 text-negativo' },
);
const pctAbonado = computed(() => {
  if (!deuda.value || !deuda.value.monto) return 0;
  return Math.min(100, (deuda.value.abonado / deuda.value.monto) * 100);
});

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

function ponerMonto(valor) {
  nuevoAbono.monto = Math.round(valor * 100) / 100;
}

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
      medio: nuevoAbono.medio,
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
      <div class="h-32 animate-pulse rounded-xl bg-surface-high"></div>
      <div class="h-24 animate-pulse rounded-xl bg-surface-high"></div>
    </div>

    <p v-else-if="error" class="text-body-sm text-negativo">{{ error }}</p>

    <div v-else-if="deuda" class="space-y-5">
      <!-- Banner de vencida -->
      <div
        v-if="deuda.vencida"
        class="flex items-center gap-2 rounded-lg bg-negativo/10 px-4 py-2.5 text-body-sm font-semibold text-negativo"
      >
        <span class="material-symbols-outlined text-[20px]">warning</span>
        {{ venceTexto(deuda.fecha_vencimiento) }}
      </div>

      <!-- Cabecera -->
      <section class="rounded-xl border border-outline-variant/40 bg-surface-low p-5">
        <div class="flex justify-center">
          <span class="inline-flex rounded-full px-2.5 py-1 text-label-caps font-semibold uppercase" :class="badgeDir.clase">
            {{ badgeDir.texto }}
          </span>
        </div>
        <div class="mt-3 flex flex-col items-center gap-1.5 text-center">
          <Avatar :nombre="deuda.contraparte" size="md" />
          <p class="text-headline-md font-semibold">{{ deuda.contraparte }}</p>
          <p v-if="deuda.descripcion" class="text-body-sm text-on-surface-variant">{{ deuda.descripcion }}</p>
        </div>

        <div class="mt-3 text-center">
          <p class="text-label-caps uppercase text-on-surface-variant">Saldo pendiente</p>
          <p class="text-display-amount-mobile font-bold tabular-nums" :style="{ color: saldado ? 'var(--color-positivo)' : colorTipo }">
            {{ montoConSimbolo(deuda.saldo) }}
          </p>
        </div>

        <div class="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-surface-high">
          <div class="h-full rounded-full transition-all" :style="{ width: pctAbonado + '%', backgroundColor: colorTipo }"></div>
        </div>

        <!-- Resumen en 3 columnas -->
        <div class="mt-4 grid grid-cols-3 divide-x divide-outline-variant/40 rounded-lg border border-outline-variant/40 text-center">
          <div class="px-2 py-2.5">
            <p class="text-label-caps uppercase text-on-surface-variant">Total</p>
            <p class="mt-0.5 font-semibold tabular-nums">{{ montoConSimbolo(deuda.monto) }}</p>
          </div>
          <div class="px-2 py-2.5">
            <p class="text-label-caps uppercase text-on-surface-variant">Abonado</p>
            <p class="mt-0.5 font-semibold tabular-nums text-positivo">{{ montoConSimbolo(deuda.abonado) }}</p>
          </div>
          <div class="px-2 py-2.5">
            <p class="text-label-caps uppercase text-on-surface-variant">Restante</p>
            <p class="mt-0.5 font-semibold tabular-nums">{{ montoConSimbolo(deuda.saldo) }}</p>
          </div>
        </div>

        <p v-if="deuda.fecha_vencimiento && !deuda.vencida" class="mt-3 flex items-center justify-center gap-1 text-body-sm text-on-surface-variant">
          <span class="material-symbols-outlined text-[18px]">event</span>
          {{ venceTexto(deuda.fecha_vencimiento) }}
        </p>
      </section>

      <!-- Registrar abono -->
      <div v-if="!saldado">
        <h4 class="mb-2 text-label-caps uppercase text-on-surface-variant">Registrar abono</h4>
        <form class="space-y-3" @submit.prevent="registrarAbono">
          <input v-model="nuevoAbono.monto" type="number" step="0.01" min="0" inputmode="decimal" :class="CAMPO" placeholder="Monto S/" />

          <!-- Chips de monto rápido -->
          <div class="flex gap-2">
            <button
              type="button"
              class="flex-1 rounded-lg border border-outline-variant px-3 py-2 text-body-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-high"
              @click="ponerMonto(deuda.saldo / 2)"
            >
              Mitad ({{ montoConSimbolo(Math.round((deuda.saldo / 2) * 100) / 100) }})
            </button>
            <button
              type="button"
              class="flex-1 rounded-lg border border-primary bg-primary/10 px-3 py-2 text-body-sm font-semibold text-primary transition-colors hover:bg-primary/20"
              @click="ponerMonto(deuda.saldo)"
            >
              Completo ({{ montoConSimbolo(deuda.saldo) }})
            </button>
          </div>

          <!-- Método de pago -->
          <div>
            <label class="mb-1 block text-label-caps uppercase text-on-surface-variant">Método de pago</label>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="m in MEDIOS"
                :key="m"
                type="button"
                class="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-body-sm font-medium transition-colors"
                :class="nuevoAbono.medio === m ? 'border-primary bg-primary/10 text-primary' : 'border-outline-variant text-on-surface-variant hover:bg-surface-high'"
                @click="nuevoAbono.medio = m"
              >
                <span class="h-2 w-2 rounded-full" :style="{ backgroundColor: COLOR_MEDIO[m] }"></span>
                {{ NOMBRE_MEDIO[m] }}
              </button>
            </div>
          </div>

          <div class="flex flex-wrap gap-2">
            <input v-model="nuevoAbono.fecha" type="date" :class="CAMPO" class="min-w-[140px] flex-1" />
            <input v-model="nuevoAbono.nota" type="text" :class="CAMPO" class="min-w-[140px] flex-[2]" placeholder="Nota (opcional)" />
          </div>

          <p v-if="abonoError" class="text-body-sm text-negativo">{{ abonoError }}</p>

          <button
            type="submit"
            :disabled="guardando"
            class="w-full rounded-lg bg-primary px-4 py-2.5 text-body-sm font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {{ guardando ? 'Registrando…' : 'Registrar abono' }}
          </button>
        </form>
      </div>
      <div v-else class="flex items-center gap-2 rounded-lg bg-positivo/10 px-4 py-3 text-body-sm font-medium text-positivo">
        <span class="material-symbols-outlined text-[20px]">check_circle</span>
        Deuda saldada por completo.
      </div>

      <!-- Historial de abonos -->
      <div>
        <h4 class="mb-2 text-label-caps uppercase text-on-surface-variant">
          Historial de abonos ({{ deuda.abonos.length }})
        </h4>
        <p v-if="!deuda.abonos.length" class="rounded-xl border border-dashed border-outline-variant/50 px-4 py-6 text-center text-body-sm text-on-surface-variant">
          Todavía no hay abonos registrados.
        </p>
        <ul v-else class="divide-y divide-outline-variant/30 rounded-xl border border-outline-variant/40">
          <li v-for="a in deuda.abonos" :key="a.id" class="flex items-center gap-3 px-4 py-3">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-positivo/10 text-positivo">
              <span class="material-symbols-outlined text-[18px]">payments</span>
            </span>
            <div class="min-w-0 flex-1">
              <p class="font-semibold tabular-nums text-positivo">+ {{ montoConSimbolo(a.monto) }}</p>
              <p class="truncate text-body-sm text-on-surface-variant">
                {{ fechaSolo(a.fecha) }}<span v-if="a.nota"> · {{ a.nota }}</span>
              </p>
            </div>
            <BadgeMedio v-if="a.medio" :medio="a.medio" />
            <button
              :disabled="quitandoId === a.id"
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-high hover:text-negativo disabled:opacity-50"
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
