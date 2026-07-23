// Wrapper de fetch para la API del dashboard: base URL, Bearer, manejo de 401
// (fuerza logout) y de la forma { error } que devuelve el server.
import { useAuthStore } from '../stores/auth.js';

const BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  constructor(mensaje, status) {
    super(mensaje);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function pedir(ruta, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const auth = useAuthStore();
  const opciones = { method, headers: { ...headers } };

  if (body !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(body);
  }
  if (auth.token) opciones.headers.Authorization = `Bearer ${auth.token}`;

  let res;
  try {
    res = await fetch(`${BASE}${ruta}`, opciones);
  } catch {
    throw new ApiError('No se pudo conectar con el servidor.', 0);
  }

  // Token vencido/ausente en cualquier ruta protegida → cerrar sesión.
  if (res.status === 401) {
    auth.cerrarSesion();
    throw new ApiError('Sesión expirada. Vuelve a iniciar sesión.', 401);
  }

  if (raw) {
    if (!res.ok) throw new ApiError('No se pudo obtener el recurso.', res.status);
    return res;
  }
  if (res.status === 204) return null;

  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(datos.error || 'Ocurrió un error inesperado.', res.status);
  return datos;
}

export const api = {
  get: (ruta, opts) => pedir(ruta, { ...opts, method: 'GET' }),
  post: (ruta, body, opts) => pedir(ruta, { ...opts, method: 'POST', body }),
  put: (ruta, body, opts) => pedir(ruta, { ...opts, method: 'PUT', body }),
  patch: (ruta, body, opts) => pedir(ruta, { ...opts, method: 'PATCH', body }),
  delete: (ruta, opts) => pedir(ruta, { ...opts, method: 'DELETE' }),
  // Devuelve la Response cruda (para blobs: proxy de imagen).
  raw: (ruta, opts) => pedir(ruta, { ...opts, raw: true }),
};
