'use strict';
/* Arma el mensaje y lo abre en WhatsApp o en el correo del visitante. No envía nada a un servidor. */
const formulario = document.getElementById('mensaje');
if (formulario) formulario.addEventListener('submit', e => {
  e.preventDefault();
  const d = new FormData(formulario);
  const texto = 'Hola, soy ' + d.get('nombre') + '. Mi negocio: ' + d.get('rubro') + '. ' + d.get('detalle');
  const {whatsapp, correo} = formulario.dataset;
  if (whatsapp) window.open('https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(texto), '_blank', 'noopener');
  else if (correo) location.href = 'mailto:' + correo + '?subject=' + encodeURIComponent('Consulta LEGACY') + '&body=' + encodeURIComponent(texto);
});
