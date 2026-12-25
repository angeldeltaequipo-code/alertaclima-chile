// Íconos de las categorías de reporte (grilla 24 px, trazo de 2 px).
// Se guardan como texto SVG para usarlos igual en React y en los pines de Leaflet.

const T = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'

export const ICONOS_REPORTE = {
  // Agua acumulada sobre la calle
  anegamiento: `<g ${T}><path d="M3 8h18"/><path d="M3 14c1.5 0 1.5-1.2 3-1.2s1.5 1.2 3 1.2 1.5-1.2 3-1.2 1.5 1.2 3 1.2 1.5-1.2 3-1.2 1.5 1.2 3 1.2"/><path d="M3 19c1.5 0 1.5-1.2 3-1.2s1.5 1.2 3 1.2 1.5-1.2 3-1.2 1.5 1.2 3 1.2 1.5-1.2 3-1.2 1.5 1.2 3 1.2"/><path d="M6 8V4M18 8V4"/></g>`,
  // Río que sobrepasa su orilla
  desborde: `<g ${T}><path d="M2 9c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M2 15c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M12 22v-4M9 20l3 2 3-2"/></g>`,
  // Barrera de camino cortado
  corte_ruta: `<g ${T}><rect x="3" y="7" width="18" height="6" rx="1"/><path d="M7 7l-3 6M12 7l-3 6M17 7l-3 6M21 9l-2 4"/><path d="M6 13v7M18 13v7"/></g>`,
  // Ampolleta tachada
  corte_luz: `<g ${T}><path d="M9 18h6M10 21h4"/><path d="M8.5 14.5A6 6 0 1 1 15.5 14.5c-.6.6-1 1.4-1 2.3V18H9.5v-1.2c0-.9-.4-1.7-1-2.3z"/><path d="M3 3l18 18"/></g>`,
  // Árbol caído sobre el suelo
  arbol_caido: `<g ${T}><path d="M3 20h18"/><path d="M5 17l11-6"/><circle cx="17.5" cy="9" r="3.5"/><path d="M8 15.5l-1-3M11 14l1-3"/></g>`,
  // Triángulo de advertencia
  humo: `<g ${T}><path d="M12 22c-4 0-6.5-2.6-6.5-6.2 0-2.8 1.6-4.6 3-6.3.4 1.4 1.2 2.3 2.2 2.6-.6-2.7.2-5.9 3.3-8.1 0 3.2 1.4 4.6 2.8 6.3 1.3 1.6 1.7 3 1.7 4.8C18.5 19.4 16 22 12 22z"/><path d="M12 22c-1.6 0-2.8-1.2-2.8-2.9 0-1.5 1.1-2.4 1.6-3.6.7.8 1.6 1 2.4 1.8.7.7.8 1.3.8 2 0 1.5-1 2.7-2 2.7z"/></g>`,
  corte_agua: `<g ${T}><path d="M12 3s6 7 6 11.5a6 6 0 0 1-12 0C6 10 12 3 12 3z"/><path d="M4 4l16 16"/></g>`,
  animal: `<g ${T}><path d="M4 17c0-3 2-5 5-5h6c3 0 5 2 5 5v3H4z"/><path d="M7 20v-3M17 20v-3M10 20v-3M14 20v-3"/><path d="M15 12V8l3-3v7M9 12V9L6 6v6"/></g>`,
  // Auto detenido con sus luces de emergencia
  vehiculo_detenido: `<g ${T}><path d="M4 16v-3l2-5h12l2 5v3"/><path d="M3 16h18v3H3z"/><circle cx="7.5" cy="19" r="1.6"/><circle cx="16.5" cy="19" r="1.6"/><path d="M12 2v2.500M7.500 3.500l1 2M16.500 3.500l-1 2"/></g>`,
  // Dos autos que chocan
  accidente: `<g ${T}><path d="M2 17v-3l2-3h5l2 3v3z"/><path d="M22 17v-3l-2-3h-5"/><path d="M12 4l1 3M15.500 5l-1 2.500M9 5l.800 2.500"/><circle cx="5" cy="18" r="1.400"/><circle cx="19" cy="18" r="1.400"/></g>`,
  otro: `<g ${T}><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.6" r=".6" fill="currentColor"/></g>`,
}

export const svgReporte = (categoria, size = 24) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${ICONOS_REPORTE[categoria] ?? ICONOS_REPORTE.otro}</svg>`
