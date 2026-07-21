<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { api } from '../lib/api.js';
import { monto, mesActualLima } from '../lib/formato.js';
import TarjetaKpi from '../components/resumen/TarjetaKpi.vue';
import GraficoDonut from '../components/resumen/GraficoDonut.vue';
import GraficoBarras from '../components/resumen/GraficoBarras.vue';
import MediosPago from '../components/resumen/MediosPago.vue';

const mes = ref(mesActualLima());
const resumen = ref(null);
const cargando = ref(true);
const error = ref('');

async function cargar() {
  cargando.value = true;
  error.value = '';
  try {
    resumen.value = await api.get(`/resumen?mes=${mes.value}`);
  } catch (e) {
    error.value = e.message || 'No se pudo cargar el resumen.';
    resumen.value = null;
  } finally {
    cargando.value = false;
  }
}

onMounted(cargar);
watch(mes, cargar);

// --- Derivados ---
function diasEnMes(mesStr) {
  const [y, m] = mesStr.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

const hoyLima = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Lima',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());

const promedioDiario = computed(() => {
  if (!resumen.value) return 0;
  const esMesActual = hoyLima.startsWith(mes.value);
  const base = esMesActual ? Number(hoyLima.slice(8, 10)) : diasEnMes(mes.value);
  return resumen.value.total / Math.max(1, base);
});

const topCategoria = computed(() => resumen.value?.por_categoria?.[0] || null);
const topPct = computed(() => {
  if (!topCategoria.value || !resumen.value?.total) return 0;
  return Math.round((topCategoria.value.total / resumen.value.total) * 100);
});

// por_dia solo trae días con gasto; se completa con ceros para el eje continuo.
const diasCompletos = computed(() => {
  if (!resumen.value) return [];
  const n = diasEnMes(mes.value);
  const mapa = new Map(resumen.value.por_dia.map((d) => [d.dia, Number(d.total)]));
  return Array.from({ length: n }, (_, i) => ({ dia: i + 1, total: mapa.get(i + 1) || 0 }));
});

const sinDatos = computed(() => resumen.value && resumen.value.cantidad === 0);

const nombreMes = computed(() => {
  const [y, m] = mes.value.split('-').map(Number);
  return new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
});
</script>

<template>
  <div class="space-y-6">
    <!-- Selector de mes -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-body-lg font-medium capitalize text-on-surface-variant">{{ nombreMes }}</p>
      <label class="flex items-center gap-2 rounded-lg border border-outline-variant/60 bg-surface-lowest px-3 py-2">
        <span class="material-symbols-outlined text-[20px] text-on-surface-variant">calendar_month</span>
        <input
          v-model="mes"
          type="month"
          :max="mesActualLima()"
          class="bg-transparent text-body-sm outline-none"
        />
      </label>
    </div>

    <!-- Error -->
    <div
      v-if="error"
      class="flex items-center gap-3 rounded-xl border border-negativo/30 bg-negativo/5 p-4 text-body-sm text-negativo"
    >
      <span class="material-symbols-outlined">error</span>
      <span>{{ error }}</span>
      <button class="ml-auto font-semibold underline" @click="cargar">Reintentar</button>
    </div>

    <!-- Carga -->
    <div v-else-if="cargando" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div v-for="i in 4" :key="i" class="h-28 animate-pulse rounded-2xl bg-surface-high"></div>
    </div>

    <template v-else-if="resumen">
      <!-- KPIs -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TarjetaKpi etiqueta="Total del mes" icono="account_balance_wallet" :sub="`${resumen.cantidad} transacciones`">
          <p class="text-display-amount-mobile font-bold tabular-nums">
            <span class="text-headline-md font-medium text-on-surface-variant">S/</span> {{ monto(resumen.total) }}
          </p>
        </TarjetaKpi>

        <TarjetaKpi etiqueta="N.º de gastos" icono="receipt_long" sub="Transacciones registradas">
          <p class="text-display-amount-mobile font-bold tabular-nums">{{ resumen.cantidad }}</p>
        </TarjetaKpi>

        <TarjetaKpi etiqueta="Promedio diario" icono="trending_up" sub="Gasto medio por día">
          <p class="text-display-amount-mobile font-bold tabular-nums">
            <span class="text-headline-md font-medium text-on-surface-variant">S/</span> {{ monto(promedioDiario) }}
          </p>
        </TarjetaKpi>

        <TarjetaKpi etiqueta="Top categoría" icono="leaderboard" :sub="topCategoria ? `${topPct}% del gasto` : ''">
          <p v-if="topCategoria" class="flex items-center gap-2 text-headline-lg font-bold">
            <span>{{ topCategoria.emoji }}</span>
            <span class="truncate">{{ topCategoria.nombre }}</span>
          </p>
          <p v-else class="text-headline-md text-on-surface-variant">—</p>
        </TarjetaKpi>
      </div>

      <!-- Estado vacío -->
      <div
        v-if="sinDatos"
        class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant/60 bg-surface-lowest py-16 text-center"
      >
        <span class="material-symbols-outlined mb-3 text-[44px] text-outline">savings</span>
        <p class="text-headline-md font-semibold">Sin gastos este mes</p>
        <p class="mt-1 text-body-sm text-on-surface-variant">Registra tus gastos desde el bot de Telegram.</p>
      </div>

      <template v-else>
        <!-- Charts -->
        <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section class="flex flex-col rounded-2xl border border-outline-variant/40 bg-surface-lowest p-6 shadow-sm">
            <h2 class="mb-4 text-headline-md font-semibold">Gasto por categoría</h2>
            <div class="flex flex-1 items-center">
              <GraficoDonut :datos="resumen.por_categoria" class="w-full" />
            </div>
          </section>

          <section class="flex flex-col rounded-2xl border border-outline-variant/40 bg-surface-lowest p-6 shadow-sm">
            <h2 class="mb-4 text-headline-md font-semibold">Gasto diario del mes</h2>
            <GraficoBarras :datos="diasCompletos" />
          </section>
        </div>

        <!-- Medios de pago -->
        <section class="rounded-2xl border border-outline-variant/40 bg-surface-lowest p-6 shadow-sm">
          <h2 class="mb-4 text-headline-md font-semibold">Distribución por medio de pago</h2>
          <MediosPago :datos="resumen.por_medio" />
        </section>
      </template>
    </template>
  </div>
</template>
