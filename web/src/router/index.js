import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../stores/auth.js';

const rutas = [
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/Login.vue'),
    meta: { publica: true },
  },
  {
    path: '/',
    component: () => import('../layouts/AppLayout.vue'),
    children: [
      { path: '', name: 'resumen', component: () => import('../views/Resumen.vue') },
      { path: 'gastos', name: 'gastos', component: () => import('../views/Gastos.vue') },
      { path: 'deudas', name: 'deudas', component: () => import('../views/Deudas.vue') },
      { path: 'categorias', name: 'categorias', component: () => import('../views/Categorias.vue') },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

export const router = createRouter({
  history: createWebHistory(),
  routes: rutas,
});

// Guard: todo lo que no sea público exige sesión; si ya hay sesión, /login redirige.
router.beforeEach((to) => {
  const auth = useAuthStore();
  if (!to.meta.publica && !auth.isAutenticado) return { name: 'login' };
  if (to.name === 'login' && auth.isAutenticado) return { name: 'resumen' };
  return true;
});
