'use strict';
/* Cambia los tres precios entre mes y año. Sin este archivo la página muestra el precio por mes. */
(() => {
  const anual = document.getElementById('anual');
  const pintar = () => { for (const n of document.querySelectorAll('[data-mes]')) n.textContent = n.dataset[anual.checked ? 'ano' : 'mes']; };
  anual.addEventListener('change', pintar);
  pintar();
})();
