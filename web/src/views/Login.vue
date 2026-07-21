<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth.js';
import { useTemaStore } from '../stores/tema.js';

const router = useRouter();
const auth = useAuthStore();
const tema = useTemaStore();

const password = ref('');
const verPassword = ref(false);
const cargando = ref(false);
const error = ref('');

async function entrar() {
  if (!password.value || cargando.value) return;
  cargando.value = true;
  error.value = '';
  try {
    await auth.iniciarSesion(password.value);
    router.push({ name: 'resumen' });
  } catch (e) {
    error.value = e.message || 'No se pudo iniciar sesión.';
  } finally {
    cargando.value = false;
  }
}
</script>

<template>
  <div
    class="relative flex min-h-dvh items-center justify-center overflow-hidden bg-surface p-4 text-on-surface"
  >
    <!-- Halos de fondo -->
    <div class="pointer-events-none fixed inset-0 overflow-hidden">
      <div class="absolute -left-[10%] -top-[10%] h-[40%] w-[40%] rounded-full bg-primary/10 blur-[100px]"></div>
      <div class="absolute -bottom-[10%] -right-[10%] h-[40%] w-[40%] rounded-full bg-plin/10 blur-[100px]"></div>
    </div>

    <main class="relative z-10 w-full max-w-[390px]">
      <div class="rounded-2xl border border-outline-variant/40 bg-surface-lowest p-8 shadow-sm">
        <!-- Logo -->
        <div class="mb-8 flex flex-col items-center">
          <div class="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary shadow-md shadow-primary/20">
            <span class="material-symbols-outlined text-[28px] text-on-primary">account_balance_wallet</span>
          </div>
          <h1 class="text-headline-lg font-bold tracking-tight text-primary-accent">GastApp</h1>
          <p class="mt-1 text-body-sm text-on-surface-variant">Bienvenido de nuevo</p>
        </div>

        <!-- Formulario -->
        <form class="space-y-6" @submit.prevent="entrar">
          <div class="flex flex-col gap-1">
            <label class="px-1 text-label-caps uppercase text-on-surface-variant" for="password">
              Contraseña
            </label>
            <div class="relative">
              <input
                id="password"
                v-model="password"
                :type="verPassword ? 'text' : 'password'"
                placeholder="••••••••"
                autocomplete="current-password"
                required
                class="w-full rounded-lg border border-outline-variant bg-surface-low px-4 py-3 text-body-lg outline-none transition-all placeholder:text-outline-variant focus:border-transparent focus:ring-2 focus:ring-primary"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant transition-colors hover:text-primary"
                :aria-label="verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                @click="verPassword = !verPassword"
              >
                <span class="material-symbols-outlined text-[20px]">
                  {{ verPassword ? 'visibility_off' : 'visibility' }}
                </span>
              </button>
            </div>
          </div>

          <p v-if="error" class="text-body-sm text-negativo" role="alert">{{ error }}</p>

          <button
            type="submit"
            :disabled="cargando"
            class="flex h-14 w-full items-center justify-center gap-2 rounded-lg bg-primary font-bold text-on-primary shadow-lg shadow-primary/25 transition-all active:scale-[0.98] disabled:opacity-70"
          >
            <template v-if="cargando">
              <span class="h-5 w-5 animate-spin rounded-full border-2 border-on-primary/30 border-t-on-primary"></span>
            </template>
            <template v-else>
              <span class="text-body-lg">Entrar</span>
              <span class="material-symbols-outlined text-[20px]">login</span>
            </template>
          </button>
        </form>

        <div class="mt-8 text-center">
          <p class="text-label-caps uppercase tracking-widest text-outline opacity-60">
            Control financiero preciso
          </p>
        </div>
      </div>

      <!-- Toggle de tema -->
      <div class="mt-6 flex justify-center">
        <button
          class="flex items-center gap-2 rounded-full border border-outline-variant bg-surface-high px-4 py-2 text-on-surface-variant transition-all hover:text-primary"
          @click="tema.alternar()"
        >
          <span class="material-symbols-outlined text-[18px]">
            {{ tema.oscuro ? 'dark_mode' : 'light_mode' }}
          </span>
          <span class="text-label-caps">Cambiar tema</span>
        </button>
      </div>
    </main>
  </div>
</template>
