import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../lib/api.js';

// Categorías cacheadas: las usan el filtro/edición de Gastos y la vista Categorías.
export const useCategoriasStore = defineStore('categorias', () => {
  const items = ref([]);
  const cargado = ref(false);

  async function cargar(forzar = false) {
    if (cargado.value && !forzar) return;
    items.value = await api.get('/categorias');
    cargado.value = true;
  }

  async function crear(datos) {
    const nueva = await api.post('/categorias', datos);
    items.value = [...items.value, nueva].sort((a, b) => a.id - b.id);
    return nueva;
  }

  async function actualizar(id, datos) {
    const act = await api.patch(`/categorias/${id}`, datos);
    const i = items.value.findIndex((c) => c.id === id);
    if (i >= 0) items.value[i] = act;
    return act;
  }

  async function eliminar(id) {
    await api.delete(`/categorias/${id}`);
    items.value = items.value.filter((c) => c.id !== id);
  }

  return { items, cargado, cargar, crear, actualizar, eliminar };
});
