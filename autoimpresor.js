'use strict';
/* El nombre del negocio se ve en la factura de ejemplo y pasa a la demo en esta misma pestaña. No se envía a ningún servidor. */
const negocioMio = document.getElementById('mi-negocio');
const vistaNombre = document.getElementById('vista-nombre');
const guardarNombre = () => {
  const nombre = negocioMio.value.trim().replace(/\s+/g, ' ');
  vistaNombre.textContent = nombre || 'Tu negocio';
  try { nombre.length > 1 ? sessionStorage.setItem('legacy.negocio', nombre) : sessionStorage.removeItem('legacy.negocio'); } catch { /* sin almacenamiento: entra con el nombre de ejemplo */ }
};
negocioMio.addEventListener('input', guardarNombre);
negocioMio.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('practicar').click(); } });
if (negocioMio.value) guardarNombre();

const revision = document.getElementById('revision');
const resultado = document.getElementById('resultado');
const revisar = () => {
  const cajas = [...revision.querySelectorAll('input')];
  const faltan = cajas.filter(x => !x.checked);
  resultado.classList.toggle('falta-dato', faltan.length > 0);
  resultado.textContent = faltan.length === cajas.length ? 'Marca lo que ya tienes y te decimos por dónde empezar.'
    : faltan.length ? 'Tienes ' + (cajas.length - faltan.length) + ' de ' + cajas.length + '. Sigue con esto: ' + faltan[0].dataset.falta.toLowerCase().replace('rtn', 'RTN').replace('sar', 'SAR').replace('oficina virtual', 'Oficina Virtual') + '.'
    : 'Tienes todo para inscribirte. Habla con tu contador y empieza por el paso 2.';
};
revision.addEventListener('change', revisar);
revisar();

/* Ensayo del trámite: una pregunta a la vez. Sin JavaScript se leen las siete seguidas, con sus respuestas. */
const ensayar = document.getElementById('ensayar');
const escenas = [...ensayar.querySelectorAll('.escena')];
const marcas = [...ensayar.querySelectorAll('.avance i')];
const final = ensayar.querySelector('.final');
const mostrarEscena = (n, enfocar) => {
  escenas.forEach((e, i) => { e.hidden = i !== n; });
  marcas.forEach((m, i) => m.classList.toggle('hecho', i < n));
  final.hidden = n < escenas.length;
  if (enfocar) (escenas[n]?.querySelector('.opciones button') || final).focus({preventScroll: true});
};
const limpiar = () => {
  ensayar.querySelectorAll('.opciones button').forEach(b => { b.disabled = false; b.className = ''; b.nextElementSibling.hidden = true; });
  ensayar.querySelectorAll('.seguir').forEach(b => { b.hidden = true; });
};
escenas.forEach((escena, n) => {
  const seguir = escena.querySelector('.seguir');
  escena.querySelectorAll('.opciones button').forEach(b => b.addEventListener('click', () => {
    const bien = b.dataset.bien === '1';
    b.className = bien ? 'bien' : 'mal';
    b.nextElementSibling.hidden = false;
    if (!bien) return;
    escena.querySelectorAll('.opciones button').forEach(x => { x.disabled = true; });
    seguir.hidden = false;
    seguir.focus({preventScroll: true});
  }));
  seguir.addEventListener('click', () => mostrarEscena(n + 1, true));
});
document.getElementById('repetir').addEventListener('click', () => { limpiar(); mostrarEscena(0, true); });
ensayar.querySelectorAll('.porque').forEach(x => x.setAttribute('role', 'status'));
ensayar.classList.add('vivo');
limpiar();
mostrarEscena(0);
