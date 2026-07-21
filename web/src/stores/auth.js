import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api } from '../lib/api.js';

const CLAVE = 'gastapp_token';

// Un solo usuario: el token JWT (24 h) vive en localStorage.
export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem(CLAVE) || null);
  const isAutenticado = computed(() => !!token.value);

  async function iniciarSesion(password) {
    const { token: nuevo } = await api.post('/auth/login', { password });
    token.value = nuevo;
    localStorage.setItem(CLAVE, nuevo);
  }

  function cerrarSesion() {
    token.value = null;
    localStorage.removeItem(CLAVE);
  }

  return { token, isAutenticado, iniciarSesion, cerrarSesion };
});
