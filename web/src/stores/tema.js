import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

const CLAVE = 'gastapp_tema';

// Tema claro/oscuro persistido. El valor inicial ya lo aplicó el script inline
// de index.html (para evitar parpadeo); aquí solo lo sincronizamos.
export const useTemaStore = defineStore('tema', () => {
  const guardado = localStorage.getItem(CLAVE);
  const oscuro = ref(
    guardado ? guardado === 'oscuro' : window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  function aplicar() {
    document.documentElement.classList.toggle('dark', oscuro.value);
  }

  watch(oscuro, (v) => {
    localStorage.setItem(CLAVE, v ? 'oscuro' : 'claro');
    aplicar();
  });

  function alternar() {
    oscuro.value = !oscuro.value;
  }

  aplicar();
  return { oscuro, alternar };
});
