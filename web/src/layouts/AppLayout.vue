<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth.js';
import { useTemaStore } from '../stores/tema.js';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const tema = useTemaStore();

const NAV = [
  { name: 'resumen', etiqueta: 'Resumen', icono: 'dashboard' },
  { name: 'gastos', etiqueta: 'Gastos', icono: 'receipt_long' },
  { name: 'deudas', etiqueta: 'Deudas', icono: 'swap_horiz' },
  { name: 'categorias', etiqueta: 'Categorías', icono: 'category' },
];

const TITULOS = { resumen: 'Dashboard', gastos: 'Gastos', deudas: 'Deudas', categorias: 'Categorías' };
const titulo = computed(() => TITULOS[route.name] || 'GastApp');

function salir() {
  auth.cerrarSesion();
  router.push({ name: 'login' });
}
</script>

<template>
  <div class="min-h-dvh bg-surface text-on-surface">
    <!-- Sidebar (desktop) -->
    <aside
      class="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-outline-variant/40 bg-surface-lowest md:flex"
    >
      <div class="flex items-center gap-2 px-6 py-5">
        <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
          <span class="material-symbols-outlined text-[20px] text-on-primary">account_balance_wallet</span>
        </div>
        <span class="text-headline-md font-bold text-primary-accent">GastApp</span>
      </div>

      <nav class="flex-1 space-y-1 px-3 py-2">
        <RouterLink
          v-for="item in NAV"
          :key="item.name"
          :to="{ name: item.name }"
          class="flex items-center gap-3 rounded-lg px-3 py-2.5 text-body-lg font-medium transition-colors"
          :class="
            route.name === item.name
              ? 'bg-primary text-on-primary'
              : 'text-on-surface-variant hover:bg-surface-high hover:text-on-surface'
          "
        >
          <span class="material-symbols-outlined text-[22px]">{{ item.icono }}</span>
          {{ item.etiqueta }}
        </RouterLink>
      </nav>

      <div class="border-t border-outline-variant/40 p-3">
        <button
          class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-body-lg font-medium text-on-surface-variant transition-colors hover:bg-surface-high hover:text-negativo"
          @click="salir"
        >
          <span class="material-symbols-outlined text-[22px]">logout</span>
          Cerrar sesión
        </button>
      </div>
    </aside>

    <!-- Contenido -->
    <div class="md:pl-60">
      <!-- Header (sticky) -->
      <header
        class="sticky top-0 z-10 flex items-center justify-between border-b border-outline-variant/40 bg-surface/80 px-4 py-3 backdrop-blur md:px-8"
      >
        <div class="flex items-center gap-2">
          <span class="material-symbols-outlined text-[24px] text-primary-accent md:hidden">
            account_balance_wallet
          </span>
          <h1 class="text-headline-md font-semibold">{{ titulo }}</h1>
        </div>
        <button
          class="flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-high hover:text-primary"
          :aria-label="tema.oscuro ? 'Tema claro' : 'Tema oscuro'"
          @click="tema.alternar()"
        >
          <span class="material-symbols-outlined text-[22px]">
            {{ tema.oscuro ? 'dark_mode' : 'light_mode' }}
          </span>
        </button>
      </header>

      <!-- Vista, con espacio inferior para la bottom-nav en móvil -->
      <main class="mx-auto max-w-[1280px] px-4 py-6 pb-24 md:px-8 md:pb-8">
        <RouterView />
      </main>
    </div>

    <!-- Bottom-nav (móvil) -->
    <nav
      class="fixed inset-x-0 bottom-0 z-20 flex h-16 items-stretch border-t border-outline-variant/40 bg-surface/90 backdrop-blur md:hidden"
    >
      <RouterLink
        v-for="item in NAV"
        :key="item.name"
        :to="{ name: item.name }"
        class="flex flex-1 flex-col items-center justify-center gap-0.5 text-label-caps font-medium transition-colors"
        :class="route.name === item.name ? 'text-primary' : 'text-on-surface-variant'"
      >
        <span class="material-symbols-outlined text-[24px]">{{ item.icono }}</span>
        {{ item.etiqueta }}
      </RouterLink>
    </nav>
  </div>
</template>
