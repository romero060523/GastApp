<script setup>
import { ref, reactive, computed } from 'vue';
import { api } from '../../lib/api.js';
import { hoyLima } from '../../lib/formato.js';
import Modal from '../ui/Modal.vue';

const props = defineProps({
  deuda: { type: Object, default: null }, // null = nueva
  tipoInicial: { type: String, default: 'por_cobrar' },
});
const emit = defineEmits(['cerrar', 'guardado']);

const esEdicion = computed(() => !!props.deuda);

const form = reactive({
  tipo: props.deuda?.tipo ?? props.tipoInicial,
  contraparte: props.deuda?.contraparte ?? '',
  monto: props.deuda ? Number(props.deuda.monto) : '',
  fecha: props.deuda?.fecha ?? hoyLima(),
  fecha_vencimiento: props.deuda?.fecha_vencimiento ?? '',
  descripcion: props.deuda?.descripcion ?? '',
});
const guardando = ref(false);
const error = ref('');

const ETIQUETA = 'mb-1 block text-label-caps uppercase text-on-surface-variant';
const CAMPO =
  'w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-body-lg outline-none transition-all focus:border-transparent focus:ring-2 focus:ring-primary';

const TIPOS = [
  { v: 'por_cobrar', t: 'Me deben', icono: 'call_received' },
  { v: 'por_pagar', t: 'Yo debo', icono: 'call_made' },
];

async function guardar() {
  const contraparte = form.contraparte.trim();
  if (!contraparte) {
    error.value = 'Indica de quién es la deuda.';
    return;
  }
  if (!(Number(form.monto) > 0)) {
    error.value = 'El monto debe ser mayor a 0.';
    return;
  }
  guardando.value = true;
  error.value = '';
  const datos = {
    tipo: form.tipo,
    contraparte,
    monto: Number(form.monto),
    fecha: form.fecha,
    fecha_vencimiento: form.fecha_vencimiento || null,
    descripcion: form.descripcion.trim() || null,
  };
  try {
    const deuda = esEdicion.value
      ? await api.patch(`/deudas/${props.deuda.id}`, datos)
      : await api.post('/deudas', datos);
    emit('guardado', deuda);
  } catch (e) {
    error.value = e.message || 'No se pudo guardar la deuda.';
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <Modal :titulo="esEdicion ? 'Editar deuda' : 'Nueva deuda'" ancho="max-w-md" @cerrar="emit('cerrar')">
    <form id="formDeuda" class="space-y-4" @submit.prevent="guardar">
      <!-- Tipo -->
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="t in TIPOS"
          :key="t.v"
          type="button"
          class="flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-body-sm font-semibold transition-colors"
          :class="
            form.tipo === t.v
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-outline-variant text-on-surface-variant hover:bg-surface-high'
          "
          @click="form.tipo = t.v"
        >
          <span class="material-symbols-outlined text-[18px]">{{ t.icono }}</span>
          {{ t.t }}
        </button>
      </div>

      <div>
        <label :class="ETIQUETA" for="de-contra">
          {{ form.tipo === 'por_cobrar' ? 'Quién te debe' : 'A quién le debes' }}
        </label>
        <input id="de-contra" v-model="form.contraparte" type="text" :class="CAMPO" placeholder="Ej. Juan" />
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label :class="ETIQUETA" for="de-monto">Monto (S/)</label>
          <input id="de-monto" v-model="form.monto" type="number" step="0.01" min="0" inputmode="decimal" :class="CAMPO" placeholder="0.00" />
        </div>
        <div>
          <label :class="ETIQUETA" for="de-fecha">Fecha</label>
          <input id="de-fecha" v-model="form.fecha" type="date" :class="CAMPO" />
        </div>
      </div>

      <div>
        <label :class="ETIQUETA" for="de-venc">Vencimiento (opcional)</label>
        <input id="de-venc" v-model="form.fecha_vencimiento" type="date" :class="CAMPO" />
      </div>

      <div>
        <label :class="ETIQUETA" for="de-desc">Descripción (opcional)</label>
        <input id="de-desc" v-model="form.descripcion" type="text" :class="CAMPO" placeholder="Ej. préstamo para el almuerzo" />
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
        form="formDeuda"
        type="submit"
        :disabled="guardando"
        class="rounded-lg bg-primary px-4 py-2 text-body-sm font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
      >
        {{ guardando ? 'Guardando…' : 'Guardar' }}
      </button>
    </template>
  </Modal>
</template>
