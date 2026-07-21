<script setup>
import { ref, reactive } from 'vue';
import { api } from '../../lib/api.js';
import { fechaInputLocal, limaLocalAIso } from '../../lib/formato.js';
import Modal from '../ui/Modal.vue';

const props = defineProps({
  gasto: { type: Object, required: true },
  categorias: { type: Array, default: () => [] },
});
const emit = defineEmits(['cerrar', 'guardado']);

const form = reactive({
  monto: Number(props.gasto.monto),
  fecha: fechaInputLocal(props.gasto.fecha_operacion),
  categoria_id: props.gasto.categoria_id ?? '',
  destinatario: props.gasto.destinatario ?? '',
  nota: props.gasto.nota ?? '',
});
const guardando = ref(false);
const error = ref('');

const ETIQUETA = 'mb-1 block text-label-caps uppercase text-on-surface-variant';
const CAMPO =
  'w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-body-lg outline-none transition-all focus:border-transparent focus:ring-2 focus:ring-primary';

async function guardar() {
  if (!(Number(form.monto) > 0)) {
    error.value = 'El monto debe ser mayor a 0.';
    return;
  }
  guardando.value = true;
  error.value = '';
  try {
    const actualizado = await api.patch(`/gastos/${props.gasto.id}`, {
      monto: Number(form.monto),
      fecha_operacion: limaLocalAIso(form.fecha),
      categoria_id: form.categoria_id === '' ? null : Number(form.categoria_id),
      destinatario: form.destinatario.trim() || null,
      nota: form.nota.trim() || null,
    });
    emit('guardado', actualizado);
  } catch (e) {
    error.value = e.message || 'No se pudo guardar el gasto.';
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <Modal titulo="Editar gasto" @cerrar="emit('cerrar')">
    <form id="formEditarGasto" class="space-y-4" @submit.prevent="guardar">
      <div>
        <label :class="ETIQUETA" for="ed-monto">Monto (S/)</label>
        <input id="ed-monto" v-model="form.monto" type="number" step="0.01" min="0" :class="CAMPO" />
      </div>
      <div>
        <label :class="ETIQUETA" for="ed-fecha">Fecha y hora</label>
        <input id="ed-fecha" v-model="form.fecha" type="datetime-local" :class="CAMPO" />
      </div>
      <div>
        <label :class="ETIQUETA" for="ed-cat">Categoría</label>
        <select id="ed-cat" v-model="form.categoria_id" :class="CAMPO">
          <option value="">Sin categoría</option>
          <option v-for="c in categorias" :key="c.id" :value="c.id">{{ c.emoji }} {{ c.nombre }}</option>
        </select>
      </div>
      <div>
        <label :class="ETIQUETA" for="ed-dest">Destinatario</label>
        <input id="ed-dest" v-model="form.destinatario" type="text" :class="CAMPO" placeholder="—" />
      </div>
      <div>
        <label :class="ETIQUETA" for="ed-nota">Nota</label>
        <input id="ed-nota" v-model="form.nota" type="text" :class="CAMPO" placeholder="—" />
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
        form="formEditarGasto"
        type="submit"
        :disabled="guardando"
        class="rounded-lg bg-primary px-4 py-2 text-body-sm font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
      >
        {{ guardando ? 'Guardando…' : 'Guardar' }}
      </button>
    </template>
  </Modal>
</template>
