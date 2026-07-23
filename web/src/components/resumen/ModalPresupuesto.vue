<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from '../../lib/api.js';
import { nombreMes } from '../../lib/formato.js';
import Modal from '../ui/Modal.vue';

const props = defineProps({
  mes: { type: String, required: true }, // 'YYYY-MM' del mes que se está viendo
});
const emit = defineEmits(['cerrar', 'guardado']);

const montoInput = ref('');
const propio = ref(null); // override propio del mes (null si es heredado)
const mesOrigen = ref(null); // mes del que proviene el valor efectivo
const cargando = ref(true);
const guardando = ref(false);
const quitando = ref(false);
const error = ref('');

const titulo = computed(() => `Presupuesto · ${nombreMes(props.mes)}`);
// El valor mostrado se hereda de otro mes (aún no hay override propio de este).
const heredado = computed(() => propio.value == null && mesOrigen.value && mesOrigen.value !== props.mes);

onMounted(async () => {
  try {
    const d = await api.get(`/presupuesto?mes=${props.mes}`);
    if (d.monto != null) montoInput.value = d.monto;
    propio.value = d.propio;
    mesOrigen.value = d.mes_origen;
  } catch (e) {
    error.value = e.message || 'No se pudo cargar el presupuesto.';
  } finally {
    cargando.value = false;
  }
});

const ETIQUETA = 'mb-1 block text-label-caps uppercase text-on-surface-variant';
const CAMPO =
  'w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-body-lg outline-none transition-all focus:border-transparent focus:ring-2 focus:ring-primary';

async function guardar() {
  const n = Number(montoInput.value);
  if (!(n > 0)) {
    error.value = 'El monto debe ser mayor a 0.';
    return;
  }
  guardando.value = true;
  error.value = '';
  try {
    await api.put('/presupuesto', { mes: props.mes, monto: n });
    emit('guardado');
  } catch (e) {
    error.value = e.message || 'No se pudo guardar el presupuesto.';
  } finally {
    guardando.value = false;
  }
}

async function quitar() {
  quitando.value = true;
  error.value = '';
  try {
    await api.delete(`/presupuesto?mes=${props.mes}`);
    emit('guardado');
  } catch (e) {
    error.value = e.message || 'No se pudo quitar el presupuesto.';
  } finally {
    quitando.value = false;
  }
}
</script>

<template>
  <Modal :titulo="titulo" ancho="max-w-md" @cerrar="emit('cerrar')">
    <form id="formPresupuesto" class="space-y-4" @submit.prevent="guardar">
      <div>
        <label :class="ETIQUETA" for="pre-monto">Monto del mes (S/)</label>
        <input
          id="pre-monto"
          v-model="montoInput"
          type="number"
          step="0.01"
          min="0"
          inputmode="decimal"
          placeholder="1500"
          :class="CAMPO"
        />
      </div>

      <p v-if="heredado" class="text-body-sm text-on-surface-variant">
        Heredado de {{ nombreMes(mesOrigen) }}. Al guardar, este mes tendrá su propio monto.
      </p>
      <p v-else class="text-body-sm text-on-surface-variant">
        Este monto también aplicará a los meses siguientes hasta que lo cambies.
      </p>

      <p v-if="error" class="text-body-sm text-negativo">{{ error }}</p>
    </form>

    <template #footer>
      <button
        v-if="propio != null"
        type="button"
        :disabled="quitando"
        class="mr-auto rounded-lg border border-outline-variant px-4 py-2 text-body-sm font-medium text-negativo transition-colors hover:bg-surface-high disabled:opacity-60"
        @click="quitar"
      >
        {{ quitando ? 'Quitando…' : 'Quitar' }}
      </button>
      <button
        type="button"
        class="rounded-lg border border-outline-variant px-4 py-2 text-body-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-high"
        @click="emit('cerrar')"
      >
        Cancelar
      </button>
      <button
        form="formPresupuesto"
        type="submit"
        :disabled="guardando || cargando"
        class="rounded-lg bg-primary px-4 py-2 text-body-sm font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
      >
        {{ guardando ? 'Guardando…' : 'Guardar' }}
      </button>
    </template>
  </Modal>
</template>
