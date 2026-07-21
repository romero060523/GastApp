<script setup>
import { useTemaStore } from './stores/tema.js';

// Inicializa el tema (aplica la clase .dark) al montar la app.
useTemaStore();
</script>

<template>
  <RouterView />
</template>
