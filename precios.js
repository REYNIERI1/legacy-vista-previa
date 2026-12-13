'use strict';
/* Cambia los precios entre mes y año. Sin este archivo la página muestra el precio por mes. */
(() => {
  const grupo = document.querySelector('.periodo');
  grupo.classList.add('vivo');
  grupo.addEventListener('click', e => {
    const boton = e.target.closest('button');
    if (!boton) return;
    const ver = boton.dataset.ver;
    for (const b of grupo.children) b.setAttribute('aria-pressed', String(b === boton));
    for (const n of document.querySelectorAll('.plan [data-mes]')) n.textContent = n.dataset[ver];
  });
})();
