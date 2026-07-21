// Paleta categórica validada (skill dataviz) para el donut de categorías.
// Orden de slots = mecanismo de seguridad CVD: respetar el orden, no ciclar.
// Cada columna es el mismo hue escalonado para su superficie (claro/oscuro).
export const CATEGORICA_CLARO = [
  '#2a78d6', // azul
  '#eb6834', // naranja
  '#1baf7a', // aqua
  '#eda100', // amarillo
  '#e87ba4', // magenta
  '#008300', // verde
  '#4a3aa7', // violeta
  '#e34948', // rojo
];

export const CATEGORICA_OSCURO = [
  '#3987e5',
  '#d95926',
  '#199e70',
  '#c98500',
  '#d55181',
  '#008300',
  '#9085e9',
  '#e66767',
];

// Gris neutro para el segmento agregado "Otros" (mismo en ambos temas).
export const NEUTRO = '#898781';

// Acentos de marca de los medios de pago (solo identificación).
export const COLOR_MEDIO = { yape: '#7a2e8f', plin: '#0aa2b0', bcp: '#0b3a8c', efectivo: '#059669' };
