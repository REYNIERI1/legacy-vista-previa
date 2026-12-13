'use strict';
/* Interfaz del sistema de práctica. Todo el texto se inserta con textContent. */
const raiz = document.getElementById('app');
let vistas = [['vender', 'Vender'], ['ventas', 'Ventas'], ['inventario', 'Inventario'], ['compras', 'Compras'], ['gastos', 'Gastos'], ['fiado', 'Clientes'], ['caja', 'Caja'], ['fiscal', 'Facturación'], ['resumen', 'Resumen']];
let negocio = null;
let carrito = new Map();
let rebaja = null;
let categoria = 'Todos';
let busqueda = '';
let reloj = null;
let destino = null;      // a qué mesa u orden van los productos; null = venta directa
let notaCocina = '';
let menuAbierto = false;
let guiaAbierta = matchMedia('(min-width:1000px)').matches;
let mensaje = null;
let formato = '';         // cómo se ve la factura: 'ticket' o 'carta'
const esAutoimpresor = () => Boolean(negocio.rubro.esAutoimpresor);

function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) {
    if (k.startsWith('on')) nodo.addEventListener(k.slice(2), v);
    else if (v === true) nodo.setAttribute(k, '');
    else if (v !== false && v != null) nodo.setAttribute(k, v);
  }
  nodo.append(...hijos.flat().filter(h => h != null && h !== false));
  return nodo;
}
const boton = (texto, accion, extra = {}) => el('button', {type: 'button', onclick: accion, ...extra}, texto);
const centavos = input => input.value === '' || !input.validity.valid ? NaN : Math.round(input.valueAsNumber * 100);
const conRaton = matchMedia('(pointer:fine)').matches;
const corta = d => d ? d.split('-').reverse().join('/') : 'Sin fecha';
const hace = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'ahora mismo' : m < 60 ? 'hace ' + m + ' min' : 'hace ' + Math.floor(m / 60) + ' h ' + m % 60 + ' min'; };
const fecha = t => new Date(t).toLocaleString('es-HN', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
const vistaActual = () => vistas.some(v => v[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'vender';

function intentar(evento, exito) {
  try {
    negocio.registrar(evento);
    mensaje = {texto: exito, error: false};
    return true;
  } catch (e) {
    mensaje = {texto: e.message, error: true};
    return false;
  } finally {
    pintar();
  }
}

function tabla(titulos, filas, vacio) {
  if (!filas.length) return el('p', {class: 'vacio'}, vacio);
  return el('div', {class: 'tabla'}, el('table', {},
    el('thead', {}, el('tr', {}, titulos.map(t => el('th', {scope: 'col'}, t)))),
    el('tbody', {}, filas.map(f => el('tr', {}, f.map((c, i) => el('td', {'data-t': titulos[i]}, c)))))));
}
const campo = (texto, control) => el('label', {class: 'campo'}, el('span', {}, texto), control);
const opciones = (nombres, attrs = {}) => el('select', attrs, nombres.map((n, i) => el('option', {value: i}, n)));
const dato = (titulo, valor, nota) => el('div', {class: 'dato'}, el('span', {}, titulo), el('strong', {}, valor), nota && el('small', {}, nota));

/* ---------- Vender ---------- */
const productos = () => negocio.estado.productos;
const vivos = () => productos().map((p, i) => [p, i]).filter(([p]) => !p.quitado);
/* En la cuenta cada renglón se guarda como «producto» o «producto:talla». */
const llave = (i, v) => v == null ? i : i + ':' + v;
const partir = k => { const [i, v] = String(k).split(':').map(Number); return [i, v ?? null]; };
const lineasDe = () => [...carrito].map(([k, n]) => { const [i, v] = partir(k); return [i, n, v]; });
function enCuenta(i, v) {
  return lineasDe().reduce((s, [a, n, b]) => s + (a === i && (v == null || b === v) ? n : 0), 0);
}
/* Cuánto se puede agregar todavía. Los productos preparados comparten insumos. */
function libres(i, v) {
  const receta = productos()[i].receta;
  if (!receta) return negocio.hay(i, v) - enCuenta(i, v);
  const usado = k => lineasDe().reduce((s, [a, n]) => s + n * (productos()[a].receta?.find(x => x[0] === k)?.[1] || 0), 0);
  return Math.min(...receta.map(([k, q]) => Math.floor((negocio.estado.insumos[k].n - usado(k)) / q)));
}
const hayPoco = i => negocio.hay(i) <= MINIMO * (productos()[i].unidad ? 100 : 1);
const textoQueda = (p, n) => p.servicio ? 'Servicio' : n <= 0 ? 'Agotado' : (p.receta ? 'Alcanza para ' : 'Quedan ') + cantidad(n, p.unidad);
/* Cuenta en pantalla: líneas con su precio, descuento en centavos y total. */
function cuentaActual() {
  const lineas = lineasDe().map(([i, n, v]) => negocio.linea(i, n, v));
  const subtotal = brutoDe(lineas);
  const pedido = !rebaja || destino ? 0 : rebaja.tipo === '%' ? Math.round(subtotal * rebaja.valor / 100) : rebaja.valor;
  const descuento = pedido < subtotal ? pedido : 0;
  return {lineas, descuento, total: subtotal - descuento};
}
function vaciar() { carrito.clear(); rebaja = null; notaCocina = ''; }
function sumar(i, n, foco, v) {
  const k = llave(i, v);
  const antes = carrito.get(k) || 0;
  const ahora = antes + Math.min(n, libres(i, v));
  ahora > 0 ? carrito.set(k, ahora) : carrito.delete(k);
  if (!carrito.size) rebaja = null;
  if (ahora > antes) campana();
  mensaje = null;
  pintar(foco || (n > 0 ? 'p' + i : 't' + k));
  return ahora > antes;
}
/* Tocar un producto: con tallas pregunta cuál; por libra o metro pregunta cuánto. */
function tocar(i, foco) {
  const p = productos()[i];
  if (p.tallas) { elegirTalla(i); return true; }
  if (p.unidad) { pedirMedida(i); return true; }
  return sumar(i, 1, foco);
}
function elegirTalla(i) {
  const p = productos()[i];
  const d = ventana(p.nombre, el('div', {class: 'tallas'}, p.tallas.map((t, v) => {
    const quedan = libres(i, v);
    return boton([el('strong', {}, t.nombre), el('small', {}, quedan ? 'Quedan ' + quedan : 'Agotada')], () => { d.close(); sumar(i, 1, null, v); }, {disabled: !quedan});
  })));
  d.classList.add('chica');
}
function pedirMedida(i) {
  const p = productos()[i];
  const antes = carrito.get(i) || 0;
  const tope = libres(i) + antes;
  const nombre = UNIDADES[p.unidad] + 's';
  const medida = el('input', {type: 'number', min: 0.01, step: '0.01', max: tope / 100, inputmode: 'decimal', value: antes ? antes / 100 : null, placeholder: '0.00'});
  const plata = dinero(antes ? importe(p.precio, antes, p.unidad) : null);
  const queda = el('p', {class: 'cambio', 'aria-live': 'polite'});
  const leer = () => medida.value === '' ? 0 : Math.round(medida.valueAsNumber * 100);
  const mostrar = () => { const n = leer(); queda.textContent = n > 0 ? cantidad(n, p.unidad) + ' = ' + lempiras(importe(p.precio, n, p.unidad)) : lempiras(p.precio) + ' cada ' + UNIDADES[p.unidad] + ' · quedan ' + cantidad(tope, p.unidad); };
  const poner = n => { medida.value = n / 100; plata.value = (importe(p.precio, n, p.unidad) / 100).toFixed(2); mostrar(); };
  medida.addEventListener('input', () => { const n = leer(); plata.value = n ? (importe(p.precio, n, p.unidad) / 100).toFixed(2) : ''; mostrar(); });
  plata.addEventListener('input', () => { const c = centavos(plata); medida.value = c > 0 ? Math.round(c * 100 / p.precio) / 100 : ''; mostrar(); });
  mostrar();
  preguntar(p.nombre, [el('div', {class: 'pareja'}, campo((p.unidad === 'm' ? 'Cuántos ' : 'Cuántas ') + nombre, medida), campo('O cuánto dinero', plata)),
    el('div', {class: 'rapidos'}, (p.unidad === 'lb' ? [[25, '¼ lb'], [50, '½ lb'], [100, '1 lb'], [200, '2 lb']] : [[100, '1 m'], [500, '5 m'], [1000, '10 m'], [2000, '20 m']]).map(([n, t]) => boton(t, () => poner(n)))), queda],
  antes ? 'Cambiar' : 'Agregar', () => {
    const n = leer();
    if (!(n > 0)) throw Error('Escribe cuánto lleva.');
    if (n > tope) throw Error('Solo quedan ' + cantidad(tope, p.unidad) + '.');
    carrito.set(i, n);
    mensaje = null;
    campana();
  }, antes ? {otro: ['Quitar', () => { carrito.delete(i); if (!carrito.size) rebaja = null; }]} : {});
  medida.focus();
}
function pedirCantidad(l) {
  const tope = libres(l.i, l.v) + l.n;
  const n = el('input', {type: 'number', min: 1, max: tope, step: 1, inputmode: 'numeric', value: l.n});
  preguntar(l.nombre, [campo('Cuántos', n), productos()[l.i].servicio ? null : el('p', {class: 'ayuda'}, 'Tienes ' + tope + '.')].filter(Boolean), 'Cambiar', () => {
    const x = n.valueAsNumber;
    if (!Number.isInteger(x) || x < 1) throw Error('Escribe un número entero.');
    if (x > tope) throw Error('Solo tienes ' + tope + '.');
    carrito.set(llave(l.i, l.v), x);
  });
  n.select();
}
const sinTildes = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nombreDestino = () => destino.id ? negocio.estado.abiertas.find(c => c.id === destino.id)?.nombre || '' : destino.nombre;
function vender() {
  const cerrada = negocio.turno.arqueo !== null;
  const tarjetas = vivos().map(([p, i]) => {
    const quedan = libres(i);
    const b = boton([
      el('i', {class: 'emoji tono' + (i % 6 + 1), 'aria-hidden': 'true'}, p.emoji),
      el('strong', {}, p.nombre), el('span', {}, lempiras(p.precio) + (p.unidad ? ' / ' + p.unidad : '')),
      el('small', {class: quedan <= MINIMO * (p.unidad ? 100 : 1) ? 'poco' : ''}, textoQueda(p, quedan))
    ], () => tocar(i), {class: 'producto', id: 'p' + i, disabled: quedan <= 0 || cerrada});
    b.dataset.nombre = sinTildes(p.nombre) + ' ' + p.codigo;
    b.dataset.cat = p.categoria;
    return b;
  });
  const sinResultados = el('p', {class: 'vacio', hidden: true}, 'No hay productos con ese nombre.');
  const filtrar = () => {
    let visibles = 0;
    for (const t of tarjetas) {
      t.hidden = !(t.dataset.nombre.includes(sinTildes(busqueda)) && (categoria === 'Todos' || t.dataset.cat === categoria));
      if (!t.hidden) visibles++;
    }
    sinResultados.hidden = visibles > 0;
  };
  const buscar = el('input', {type: 'search', id: 'buscar', class: 'buscador', placeholder: 'Buscar o pasar el lector', 'aria-label': 'Buscar producto por nombre o código', autocomplete: 'off', value: busqueda,
    onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); leerCodigo(e.target.value); } },
    oninput: e => { busqueda = e.target.value; filtrar(); }});
  const chips = el('div', {class: 'chips', role: 'group', 'aria-label': 'Categorías'}, ['Todos', ...new Set(vivos().map(([p]) => p.categoria))].map((c, i) =>
    boton(c, () => { categoria = c; pintar('cat' + i); }, {id: 'cat' + i, 'aria-pressed': String(c === categoria)})));
  filtrar();

  const actual = cuentaActual();
  const total = actual.total;
  const d = desglose(actual.lineas, actual.descuento);
  const lineas = actual.lineas.map(l => {
    const k = llave(l.i, l.v);
    return el('li', {},
      el('span', {}, l.nombre),
      l.unidad ? el('span', {class: 'paso'}, boton(cantidad(l.n, l.unidad), () => pedirMedida(l.i), {id: 't' + k, class: 'medida', 'aria-label': 'Cambiar la cantidad de ' + l.nombre + ': ' + cantidad(l.n, l.unidad)}))
        : el('span', {class: 'paso'},
          boton('−', () => sumar(l.i, -1, null, l.v), {id: 't' + k, 'aria-label': 'Quitar uno de ' + l.nombre}),
          boton(String(l.n), () => pedirCantidad(l), {class: 'cuantos', 'aria-label': 'Escribir cuántos: ' + l.nombre}),
          boton('+', () => sumar(l.i, 1, null, l.v), {'aria-label': 'Agregar otro ' + l.nombre, disabled: libres(l.i, l.v) <= 0})),
      el('strong', {}, lempiras(importe(l.precio, l.n, l.unidad))));
  });
  const esperas = negocio.estado.esperas;
  const mesa = destino && (destino.clase === 'mesa' || negocio.estado.abiertas.find(c => c.id === destino.id)?.clase === 'mesa');
  const hacer = destino ? enviar : () => cobrar();
  const verbo = destino ? (mesa ? 'Enviar a cocina' : 'Agregar') : esAutoimpresor() ? 'Facturar' : 'Cobrar';
  const cuenta = el('aside', {class: 'cuenta', 'aria-label': 'Cuenta actual'},
    el('h2', {}, destino ? nombreDestino() : esAutoimpresor() ? 'Factura nueva' : 'Venta en proceso'),
    destino ? el('p', {class: 'num'}, mesa ? 'Lo que envíes sale en la cocina y queda en la mesa' : 'Se suma a la orden y sale del inventario') : el('p', {class: 'num'}, numeroFactura(negocio.autorizacion.sigue)),
    esperas.length && !destino ? el('div', {class: 'esperas', role: 'group', 'aria-label': 'Cuentas en espera'}, el('span', {}, 'En espera'), esperas.map(x =>
      boton('⏸ ' + x.nombre, () => retomar(x), {title: 'Seguir con esta cuenta'}))) : null,
    lineas.length ? el('ul', {}, lineas) : el('p', {class: 'vacio'}, 'Toca un producto para agregarlo.'),
    total && !destino ? el('div', {class: 'acciones-cuenta'}, boton(d.descuento ? 'Cambiar descuento' : 'Descuento', descontar, {id: 'descuento'}), boton('En espera', dejarEnEspera, {id: 'espera'}), boton('Cotizar', cotizar, {id: 'cotizar'}),
      negocio.rubro.apartados ? boton('Apartar', apartar, {id: 'apartar', disabled: cerrada}) : null) : null,
    mesa && total ? campo('Nota para la cocina', el('input', {type: 'text', id: 'nota-cocina', maxlength: 80, autocomplete: 'off', placeholder: 'Sin cebolla, bien cocido…', value: notaCocina, oninput: e => { notaCocina = e.target.value; }})) : null,
    el('dl', {class: 'impuestos'}, [...(d.descuento ? [['Subtotal', d.subtotal], ['Descuento' + (rebaja.tipo === '%' ? ' ' + rebaja.valor + ' %' : ''), -d.descuento]] : []), ['Exento', d.exento], ['Gravado 15 %', d.gravado], ['ISV 15 %', d.isv], ...(d.isv18 ? [['Gravado 18 %', d.gravado18], ['ISV 18 %', d.isv18]] : [])].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, lempiras(v))))),
    el('p', {class: 'total'}, el('span', {}, 'Total'), el('strong', {id: 'total'}, lempiras(total))),
    boton(total ? verbo + ' ' + lempiras(total) : verbo, hacer, {class: 'principal grande', id: 'cobrar', disabled: !total || cerrada, title: 'Tecla F2'}),
    total ? boton('Vaciar cuenta', () => { vaciar(); pintar(); }, {class: 'suave'}) : null,
    destino ? boton('Volver sin agregar', () => { destino = null; vaciar(); location.hash = negocio.rubro.propio[2]; }, {class: 'suave'}) : null);
  const piezas = actual.lineas.reduce((s, l) => s + (l.unidad ? 1 : l.n), 0);
  const atajo = total ? boton(verbo + ' ' + piezas + (piezas === 1 ? ' producto · ' : ' productos · ') + lempiras(total), hacer, {class: 'principal atajo', disabled: cerrada}) : null;
  return el('div', {class: 'venta'}, el('div', {}, destino ? el('p', {class: 'destino'}, 'Pedido para ', el('strong', {}, nombreDestino())) : null, el('div', {class: 'arriba'}, buscar, esAutoimpresor() ? boton(['+ Otro', el('span', {class: 'largo'}, ' concepto')], conceptoNuevo, {id: 'concepto'}) : null), chips, el('div', {class: 'productos'}, tarjetas), sinResultados), cuenta, atajo);
}
const tasas = valor => el('select', {}, [[15, 'Paga ISV 15 %'], [18, 'Paga ISV 18 %'], [0, 'Exento']].map(([v, t]) => el('option', {value: v, selected: v === valor}, t)));
/* Para facturar algo que no está en la lista: queda guardado como servicio y entra a la factura. */
function conceptoNuevo() {
  const nombre = el('input', {type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'Ej.: Reparación de una puerta'});
  const precio = dinero(null);
  const isv = tasas(15);
  preguntar('Otro concepto', [campo('Qué vas a cobrar', nombre), el('div', {class: 'pareja'}, campo('Precio con ISV', precio), campo('Impuesto', isv)), el('p', {class: 'ayuda'}, 'Descríbelo bien: así sale en la factura. Queda en Productos para la próxima vez.')], 'Agregar a la factura', () => {
    negocio.registrar({tipo: 'producto', nombre: nombre.value, precio: leerDinero(precio, 'Escribe el precio.'), costo: 0, existencia: 0, servicio: true, categoria: 'Servicios', isv: Number(isv.value), codigo: '', emoji: '🧾'});
    carrito.set(productos().length - 1, 1);
    categoria = 'Todos';
  });
  nombre.focus();
}
function enviar() {
  const {id, clase, nombre} = destino;
  try { negocio.registrar({tipo: id ? 'sumarCuenta' : 'abrirCuenta', id, clase, nombre, lineas: lineasDe(), nota: notaCocina}); }
  catch (e) { avisar('No se pudo', e.message, 'mal'); return; }
  const c = id ? negocio.estado.abiertas.find(x => x.id === id) : negocio.estado.abiertas.at(-1);
  destino = null;
  vaciar();
  mensaje = null;
  location.hash = negocio.rubro.propio[2];
  avisar(c.clase === 'mesa' ? 'Pedido en cocina' : 'Agregado', c.nombre + ' lleva ' + lempiras(brutoDe(c.lineas)));
  if (c.clase !== 'mesa') verCuenta(c.id);
}

/* El lector de códigos escribe los números y manda Enter, igual que un teclado. */
function leerCodigo(texto) {
  const t = sinTildes(texto.trim());
  if (!t) return;
  const iguales = vivos().filter(([p]) => p.codigo && sinTildes(p.codigo) === t);
  const parecidos = iguales.length ? iguales : vivos().filter(([p]) => sinTildes(p.nombre).includes(t));
  if (parecidos.length > 1) return;
  if (!parecidos.length) avisar('No encontrado', 'Ningún producto con «' + texto.trim().slice(0, 30) + '». Agrégalo en Inventario.', 'ojo');
  else if (negocio.turno.arqueo !== null) avisar('Caja cerrada', 'Ábrela en la sección Caja para vender.', 'ojo');
  else {
    const [p, i] = parecidos[0];
    busqueda = '';
    if (libres(i) <= 0 || !tocar(i, 'buscar')) avisar('No hay más', 'Solo tienes ' + cantidad(negocio.hay(i), p.unidad) + ' de ' + p.nombre + '.', 'ojo');
    if (document.getElementById('buscar')) document.getElementById('buscar').value = '';
    return;
  }
  document.getElementById('buscar')?.select();
}
document.addEventListener('keydown', e => {
  if (!negocio || vistaActual() !== 'vender' || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
  if (e.key === 'F2') { e.preventDefault(); document.getElementById('cobrar')?.click(); return; }
  if (!/^[\p{L}\p{N}]$/u.test(e.key) || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
  document.getElementById('buscar')?.focus();
});

/* Ventana con formulario: los errores salen adentro, al lado del botón. */
function preguntar(titulo, campos, textoBoton, guardar, {listo, otro} = {}) {
  const error = el('p', {class: 'estado falta-dato', role: 'alert', hidden: true});
  const forma = el('form', {class: 'preguntas', novalidate: true, onsubmit: e => {
    e.preventDefault();
    try { guardar(); } catch (x) { error.textContent = x.message; error.hidden = false; return; }
    d.close();
    pintar();
    listo?.();
  }}, campos, error, el('footer', {}, boton('Cancelar', () => d.close()), otro ? boton(otro[0], () => { if (otro[1]() !== false) { d.close(); pintar(); } }) : null, el('button', {type: 'submit', class: 'principal'}, textoBoton)));
  const d = ventana(titulo, forma);
}
const dinero = (valor, extra = {}) => el('input', {type: 'number', min: 0, step: '0.01', max: 999999, inputmode: 'decimal', placeholder: '0.00', value: valor == null ? null : (valor / 100).toFixed(2), ...extra});
const leerDinero = (control, texto) => { const c = centavos(control); if (Number.isNaN(c)) throw Error(texto); return c; };

/* ---------- Descuento, espera y cotización ---------- */
function descontar() {
  const subtotal = brutoDe(cuentaActual().lineas);
  let tipo = rebaja?.tipo || '%';
  const valor = el('input', {type: 'number', min: 0, step: '0.01', inputmode: 'decimal', id: 'valor-descuento', value: rebaja ? (tipo === '%' ? rebaja.valor : rebaja.valor / 100) : null});
  const queda = el('p', {class: 'cambio', 'aria-live': 'polite'});
  const leer = () => {
    const n = valor.value === '' ? NaN : valor.valueAsNumber;
    if (!(n > 0)) throw Error('Escribe el descuento.');
    const monto = tipo === '%' ? Math.round(subtotal * n / 100) : Math.round(n * 100);
    if (monto >= subtotal) throw Error('El descuento tiene que ser menor que la cuenta.');
    if (!monto) throw Error('Ese descuento es de L 0.00.');
    return {monto, rebaja: {tipo, valor: tipo === '%' ? n : monto}};
  };
  const mostrar = () => { try { const x = leer(); queda.textContent = 'Rebajas ' + lempiras(x.monto) + ' · cobras ' + lempiras(subtotal - x.monto); } catch { queda.textContent = 'La cuenta es de ' + lempiras(subtotal); } };
  const rapidos = el('div', {class: 'rapidos', hidden: tipo !== '%'}, [5, 10, 15, 20].map(n => boton(n + ' %', () => { valor.value = n; mostrar(); })));
  const modo = el('div', {class: 'segmentos', role: 'group', 'aria-label': 'Tipo de descuento'}, [['%', 'Porcentaje'], ['L', 'Lempiras']].map(([v, t]) =>
    boton(t, e => { tipo = v; modo.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); rapidos.hidden = v !== '%'; mostrar(); }, {'aria-pressed': String(v === tipo)})));
  valor.addEventListener('input', mostrar);
  mostrar();
  preguntar('Descuento', [modo, campo('Cuánto rebajas', valor), rapidos, queda], 'Aplicar', () => { rebaja = leer().rebaja; }, rebaja ? {otro: ['Quitar', () => { rebaja = null; }]} : {});
  valor.focus();
}
function guardarEspera(nombre) {
  negocio.registrar({tipo: 'espera', nombre, lineas: lineasDe(), rebaja});
  vaciar();
}
function dejarEnEspera() {
  const nombre = el('input', {type: 'text', maxlength: 30, autocomplete: 'off', placeholder: 'Opcional: camisa roja, mesa 2…'});
  preguntar('Dejar en espera', [el('p', {class: 'ayuda'}, 'La cuenta se aparta y atiendes a otro. La existencia no baja hasta cobrar.'), campo('Cómo la reconoces', nombre)], 'Dejar en espera', () => guardarEspera(nombre.value));
  nombre.focus();
}
function retomar(x) {
  try {
    if (carrito.size) guardarEspera('');
    negocio.registrar({tipo: 'retomar', id: x.id});
  } catch (e) { avisar('No se pudo', e.message, 'mal'); return; }
  let falto = false;
  for (const [i, n, v] of x.lineas) {
    const queda = productos()[i].quitado ? 0 : Math.min(n, libres(i, v));
    if (queda < n) falto = true;
    if (queda > 0) carrito.set(llave(i, v), queda);
  }
  rebaja = carrito.size ? x.rebaja : null;
  pintar();
  if (falto) avisar('Revisa la cuenta', 'Mientras esperaba se vendió parte de esos productos.', 'ojo');
}
/* Ficha del cliente. El RTN o la identidad salen en la factura. */
const leerDocumento = d => d ? tipoDocumento(d) + ' ' + d : 'Sin RTN';
function editarCliente(i, listo) {
  const c = negocio.estado.clientes[i];
  const texto = (valor, extra) => el('input', {type: 'text', autocomplete: 'off', value: valor || null, ...extra});
  const nombre = texto(c?.nombre, {maxlength: 60, placeholder: 'Nombre o empresa, inventado'});
  const documento = texto(c?.documento, {maxlength: 20, inputmode: 'numeric', placeholder: 'RTN 14 números · identidad 13'});
  const telefono = texto(c?.telefono, {maxlength: 20, inputmode: 'tel', placeholder: 'Opcional'});
  const correo = texto(c?.correo, {maxlength: 60, inputmode: 'email', placeholder: 'Opcional'});
  preguntar(c ? 'Datos del cliente' : 'Cliente nuevo', [campo('Nombre', nombre), campo('RTN o identidad', documento), boton('Usar uno de ejemplo', () => { documento.value = 'X'.repeat(14); }, {class: 'enlace'}), el('div', {class: 'pareja'}, campo('Teléfono', telefono), campo('Correo', correo))], 'Guardar', () => {
    negocio.registrar({tipo: 'cliente', i, nombre: nombre.value, documento: documento.value, telefono: telefono.value, correo: correo.value});
    mensaje = {texto: c ? 'Datos guardados.' : 'Cliente agregado.', error: false};
  }, {listo});
  (c ? documento : nombre).focus();
}
/* Selector de cliente con alta ahí mismo. */
function pedirCliente(vacio = 'Consumidor final') {
  const quien = el('select', {id: 'quien'});
  const nombre = el('input', {type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'Nombre inventado', 'aria-label': 'Nombre del cliente nuevo'});
  const documento = el('input', {type: 'text', maxlength: 20, inputmode: 'numeric', autocomplete: 'off', placeholder: 'RTN (opcional)', 'aria-label': 'RTN o identidad del cliente nuevo'});
  const error = el('small', {class: 'mal', role: 'alert'});
  const suyo = el('p', {class: 'suyo'});
  const elegido = () => quien.value === '' || quien.value === '+' ? null : negocio.estado.clientes[quien.value];
  const mostrar = () => {
    const c = elegido();
    const i = Number(quien.value);
    suyo.hidden = !c;
    if (c) suyo.replaceChildren(leerDocumento(c.documento), boton(c.documento ? 'Cambiar' : 'Agregar RTN', () => editarCliente(i, () => { llenar(String(i)); quien.dispatchEvent(new Event('change')); }), {class: 'enlace'}));
  };
  const llenar = valor => {
    quien.replaceChildren(el('option', {value: ''}, vacio), ...negocio.estado.clientes.map((c, i) => el('option', {value: i}, c.nombre)), el('option', {value: '+'}, '+ Cliente nuevo'));
    quien.value = valor;
    mostrar();
  };
  const agregar = () => {
    try { negocio.registrar({tipo: 'cliente', nombre: nombre.value, documento: documento.value}); }
    catch (e) { error.textContent = e.message; return; }
    nombre.value = documento.value = error.textContent = '';
    llenar(String(negocio.estado.clientes.length - 1));
    quien.dispatchEvent(new Event('change'));
  };
  const nuevo = el('div', {class: 'en-linea', hidden: true}, nombre, documento, boton('Agregar', agregar));
  [nombre, documento].forEach(x => x.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } }));
  quien.addEventListener('change', () => { error.textContent = ''; nuevo.hidden = quien.value !== '+'; mostrar(); if (!nuevo.hidden) nombre.focus(); });
  llenar('');
  return {quien, llenar, caja: el('div', {class: 'cliente'}, campo('Cliente', quien), suyo, nuevo, error), indice: () => elegido() ? Number(quien.value) : null, documento: () => elegido()?.documento || ''};
}
function cotizar() {
  const actual = cuentaActual();
  const cliente = pedirCliente();
  preguntar('Cotización', [el('p', {class: 'ayuda'}, 'Das el precio por escrito y no baja la existencia. Cuando acepte, la ' + (esAutoimpresor() ? 'facturas desde Cotizaciones' : 'vendes desde Ventas') + ' con ese mismo precio.'), cliente.caja,
    el('p', {class: 'apagar'}, el('span', {}, 'Total cotizado'), el('strong', {}, lempiras(actual.total)))], 'Guardar cotización', () => {
    negocio.registrar({tipo: 'cotizacion', lineas: lineasDe(), descuento: actual.descuento, cliente: cliente.indice()});
    vaciar();
  }, {listo: () => verCotizacion(negocio.estado.cotizaciones.at(-1))});
}

/* ---------- Cuentas abiertas: mesas, órdenes y apartados ---------- */
const abiertas = clase => negocio.estado.abiertas.filter(c => c.clase === clase);
const saldoDe = c => brutoDe(c.lineas) - c.pagado;
function pedirPara(d) { destino = d; mensaje = null; location.hash = 'vender'; pintar(); }
/* Detalle de una mesa, una orden o un apartado. Se vuelve a dibujar después de cada cambio. */
function verCuenta(id) {
  document.querySelector('dialog.de-cuenta')?.close();
  const c = negocio.estado.abiertas.find(x => x.id === id);
  if (!c) return;
  const cerrada = negocio.turno.arqueo !== null;
  const hacer = evento => {
    try { negocio.registrar(evento); } catch (e) { avisar('No se pudo', e.message, 'mal'); return; }
    pintar();
    verCuenta(id);
  };
  const total = brutoDe(c.lineas);
  const d = ventana(c.numero ? numeroOrden(c.numero) + ' · ' + c.nombre : c.nombre,
    el('div', {class: 'detalle'},
      el('p', {class: 'ayuda'}, c.clase === 'mesa' ? 'Abierta ' + hace(c.hora) : c.cliente + ' · ' + fecha(c.hora)),
      Object.entries(c.datos).some(x => x[1]) ? el('dl', {class: 'cuadre ficha'}, Object.entries(c.datos).filter(x => x[1]).map(([k, v]) => fila(k, /^\d{4}-/.test(v) ? corta(v) : v))) : null,
      c.lineas.length ? el('ul', {class: 'devueltos'}, c.lineas.map((l, k) => el('li', {}, el('span', {}, renglon(l)), el('span', {class: 'paso'}, el('strong', {}, lempiras(importe(l.precio, l.n, l.unidad))),
        boton('−', () => hacer({tipo: 'quitarDeCuenta', id, k, n: l.unidad ? l.n : 1}), {'aria-label': 'Quitar ' + (l.unidad ? '' : 'uno de ') + l.nombre, disabled: cerrada}))))) : el('p', {class: 'vacio'}, 'Todavía no tiene productos ni mano de obra.'),
      el('dl', {class: 'cuadre'}, fila('Total', lempiras(total)), c.pagado ? [fila('Ya pagó', lempiras(c.pagado)), fila('Falta', lempiras(total - c.pagado))] : null),
      el('div', {class: 'botones'},
        c.clase === 'apartado' ? null : boton('+ Agregar', () => { d.close(); pedirPara({id}); }, {disabled: cerrada}),
        c.clase === 'mesa' ? null : boton(c.clase === 'orden' ? 'Anticipo' : 'Recibir abono', () => { d.close(); anticipar(c); }, {disabled: cerrada || saldoDe(c) <= 0}),
        boton(c.clase === 'mesa' ? 'Ver cuenta' : c.clase === 'orden' ? 'Hoja de recepción' : 'Comprobante', () => documento(c.nombre, () => hojaCuenta(c), ['Listo', () => {}])),
        boton('Cancelar ' + {mesa: 'mesa', orden: 'orden', apartado: 'apartado'}[c.clase], () => {
          if (!confirm('¿Cancelar ' + c.nombre + '? Los productos vuelven al inventario' + (c.pagado ? ' y se devuelven ' + lempiras(c.pagado) : '') + '.')) return;
          hacer({tipo: 'cancelarCuenta', id});
        }, {disabled: cerrada}))),
    el('footer', {}, boton('Cerrar', () => d.close()), boton(c.clase === 'mesa' ? 'Cobrar ' + lempiras(total) : saldoDe(c) ? 'Entregar y cobrar ' + lempiras(saldoDe(c)) : 'Entregar', () => { d.close(); cobrar({cuenta: c}); }, {class: 'principal', disabled: cerrada || !total})));
  d.classList.add('de-cuenta', 'media');
}
const formaAnticipo = () => el('select', {}, [['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta'], ['transferencia', 'Transferencia']].map(([v, t]) => el('option', {value: v}, t)));
function anticipar(c) {
  const monto = dinero(null);
  const pago = formaAnticipo();
  preguntar(c.clase === 'orden' ? 'Anticipo' : 'Abono al apartado', [el('p', {class: 'apagar'}, el('span', {}, 'Falta'), el('strong', {}, lempiras(saldoDe(c)))), el('div', {class: 'pareja'}, campo('Cuánto paga', monto), campo('Con qué paga', pago))],
    'Recibir', () => negocio.registrar({tipo: 'anticipo', id: c.id, monto: leerDinero(monto, 'Escribe cuánto paga.'), pago: pago.value}), {listo: () => verCuenta(c.id)});
  monto.focus();
}
function mesas() {
  const enCocina = c => negocio.estado.comandas.filter(x => x.cuenta === c.id && !x.lista && !x.cancela).length;
  const cerrada = negocio.turno.arqueo !== null;
  const total = cuentaActual().total;
  const pendientes = negocio.estado.comandas.filter(x => !x.lista);
  return [carrito.size && !destino ? el('p', {class: 'destino'}, 'Tienes una cuenta de ' + lempiras(total) + ' sin cobrar: toca una mesa libre y se la pasas.') : null,
    el('div', {class: 'mesas'}, negocio.rubro.mesas.map((nombre, i) => {
      const c = abiertas('mesa').find(x => x.nombre === nombre);
      const k = c && enCocina(c);
      return boton([el('strong', {}, nombre), c ? el('span', {}, lempiras(brutoDe(c.lineas))) : el('span', {}, 'Libre'),
        c ? el('small', {}, k ? 'En cocina' : 'Servida') : el('small', {}, 'Tocar para atender')], () => c ? verCuenta(c.id) : pedirPara({clase: 'mesa', nombre}), {class: 'mesa' + (c ? k ? ' cocinando' : ' ocupada' : ''), id: 'm' + i, disabled: cerrada});
    })),
    el('h2', {}, 'Cocina'),
    pendientes.length ? el('div', {class: 'rejilla comandas'}, pendientes.map(x => el('article', {class: 'tarjeta comanda' + (x.cancela ? ' cancela' : '')},
      el('header', {}, el('strong', {}, x.nombre), el('small', {'data-desde': x.hora}, hace(x.hora))),
      x.cancela ? el('p', {class: 'mal'}, 'YA NO PREPARAR') : null,
      el('ul', {}, x.lineas.map(l => el('li', {}, el('b', {}, l.n + ' × '), l.nombre))),
      x.nota ? el('p', {class: 'nota-cocina'}, x.nota) : null,
      boton(x.cancela ? 'Enterado' : 'Listo para servir', () => intentar({tipo: 'comandaLista', id: x.id}, x.nombre + (x.cancela ? ': cambio visto.' : ': pedido listo.')), {class: 'principal'})))) : el('p', {class: 'vacio'}, 'Sin pedidos pendientes. Lo que envíes desde una mesa aparece aquí.')];
}
const ESTADOS = ['Recibido', 'En revisión', 'Esperando repuesto', 'Listo para entregar'];
function ordenes() {
  const cerrada = negocio.turno.arqueo !== null;
  const lista = abiertas('orden');
  return [el('div', {class: 'cabeza'}, el('p', {class: 'ayuda'}, 'Cada vehículo con su hoja: qué trae, qué se le pone y cuánto ha pagado.'), boton('+ Recibir vehículo', recibirVehiculo, {class: 'principal', disabled: cerrada})),
    lista.length ? el('div', {class: 'rejilla comandas'}, lista.map(c => {
      const estado = el('select', {'aria-label': 'Estado de ' + c.nombre, onchange: e => intentar({tipo: 'estadoCuenta', id: c.id, estado: e.target.value}, c.nombre + ': ' + e.target.value.toLowerCase() + '.')}, ESTADOS.map(x => el('option', {selected: x === c.estado}, x)));
      return el('article', {class: 'tarjeta orden'}, el('p', {class: 'num'}, numeroOrden(c.numero)), el('h2', {}, c.nombre), el('p', {}, c.cliente + (c.datos.Placa ? ' · ' + c.datos.Placa : '')), el('p', {class: 'ayuda'}, c.datos['Qué tiene'] || ''), campo('Cómo va', estado),
        el('p', {class: 'saldo'}, lempiras(brutoDe(c.lineas)) + (c.pagado ? ' · falta ' + lempiras(saldoDe(c)) : '')), boton('Abrir orden', () => verCuenta(c.id), {class: 'principal', 'aria-label': 'Abrir orden de ' + c.nombre}));
    })) : el('p', {class: 'vacio'}, 'No hay vehículos en el taller. Recibe el primero.')];
}
function recibirVehiculo() {
  const texto = (placeholder, max = 40) => el('input', {type: 'text', maxlength: max, autocomplete: 'off', placeholder});
  const vehiculo = texto('Pickup gris, doble cabina');
  const placa = texto('Inventada', 12);
  const km = el('input', {type: 'number', min: 0, max: 2000000, step: 1, inputmode: 'numeric', placeholder: 'Opcional'});
  const tanque = el('select', {}, ['Vacío', '¼', '½', '¾', 'Lleno'].map(x => el('option', {selected: x === '½'}, x)));
  const falla = texto('Suena al frenar', 120);
  const deja = texto('Opcional: llanta de repuesto, gata…', 120);
  const cliente = pedirCliente('Elige el cliente');
  preguntar('Recibir vehículo', [cliente.caja, campo('Vehículo', vehiculo), el('div', {class: 'pareja'}, campo('Placa', placa), campo('Kilometraje', km), campo('Combustible', tanque)), campo('Qué tiene', falla), campo('Qué deja adentro', deja)],
    'Recibir', () => negocio.registrar({tipo: 'abrirCuenta', clase: 'orden', nombre: vehiculo.value, cliente: cliente.indice(), datos: {Placa: placa.value, Kilometraje: km.value, Combustible: tanque.value, 'Qué tiene': falla.value, 'Deja adentro': deja.value}}),
    {listo: () => verCuenta(negocio.estado.abiertas.at(-1).id)});
}
function apartar() {
  const {descuento, total} = cuentaActual();
  if (descuento) { avisar('Quita el descuento', 'El apartado se guarda a precio normal.', 'ojo'); return; }
  const cliente = pedirCliente('Elige el cliente');
  const monto = dinero(null);
  const pago = formaAnticipo();
  const plazo = el('select', {}, [15, 30, 60].map(n => el('option', {value: n, selected: n === 30}, n + ' días')));
  preguntar('Apartar', [el('p', {class: 'ayuda'}, 'La prenda sale de la existencia y queda guardada a nombre del cliente.'), cliente.caja, el('p', {class: 'apagar'}, el('span', {}, 'Total'), el('strong', {}, lempiras(total))),
    el('div', {class: 'pareja'}, campo('Deja de prima', monto), campo('Con qué paga', pago), campo('Plazo', plazo))], 'Apartar', () => {
    const prima = leerDinero(monto, 'Escribe cuánto deja de prima.');
    if (!(prima > 0)) throw Error('Escribe cuánto deja de prima.');
    if (prima > total) throw Error('La prima no puede pasar de ' + lempiras(total) + '.');
    const nombres = cuentaActual().lineas.map(l => l.nombre).join(', ').slice(0, 40);
    negocio.registrar({tipo: 'abrirCuenta', clase: 'apartado', nombre: nombres, cliente: cliente.indice(), lineas: lineasDe(), datos: {'Guardado hasta': diaDe(Date.now(), Number(plazo.value))}});
    negocio.registrar({tipo: 'anticipo', id: negocio.estado.abiertas.at(-1).id, monto: prima, pago: pago.value});
    vaciar();
  }, {listo: () => { location.hash = 'apartados'; verCuenta(negocio.estado.abiertas.at(-1).id); }});
}
function apartados() {
  return [el('p', {class: 'ayuda'}, 'Para apartar: en Vender arma la cuenta y toca «Apartar».'),
    tabla(['Apartado', 'Cliente', 'Guardado hasta', 'Total', 'Pagado', 'Falta', ''], abiertas('apartado').map(c => [el('span', {class: 'nombre-producto'}, c.nombre, el('small', {}, numeroOrden(c.numero))), c.cliente, corta(c.datos['Guardado hasta']), lempiras(brutoDe(c.lineas)), lempiras(c.pagado), lempiras(saldoDe(c)),
      boton('Abrir', () => verCuenta(c.id), {'aria-label': 'Abrir apartado de ' + c.cliente})]), 'No hay prendas apartadas.')];
}

/* ---------- Vencimientos e insumos ---------- */
const vencidos = () => productos().flatMap(p => p.quitado ? [] : (p.lotes || []).filter(l => l.n && l.vence && l.vence < negocio.hoy));
function vencimientos() {
  const lotes = vivos().flatMap(([p, i]) => (p.lotes || []).filter(l => l.n).map(l => ({p, i, l, dias: l.vence ? diasEntre(negocio.hoy, l.vence) : 9999}))).sort((a, b) => a.dias - b.dias);
  const marca = d => el('span', {class: 'etiqueta' + (d < 0 ? ' grave' : d <= 60 ? ' alerta' : '')}, d < 0 ? 'Venció hace ' + -d + (d === -1 ? ' día' : ' días') : d === 0 ? 'Vence hoy' : d <= 60 ? 'Vence en ' + d + (d === 1 ? ' día' : ' días') : 'Bien');
  return [el('p', {class: 'ayuda'}, 'Al vender sale primero lo que vence primero. Lo vencido no se puede vender.'),
    tabla(['Producto', 'Lote', 'Quedan', 'Vence', 'Estado', ''], lotes.map(({p, i, l, dias}) => [p.emoji + ' ' + p.nombre, l.lote, String(l.n), corta(l.vence), marca(dias),
      dias <= 30 ? boton('Sacar lote', () => {
        if (dias >= 0 && !confirm('Este lote todavía no vence. ¿Sacarlo de todos modos?')) return;
        intentar({tipo: 'bajaLote', i, lote: l.lote}, 'Lote ' + l.lote + ' fuera del inventario. La pérdida quedó anotada.');
      }, {'aria-label': 'Sacar lote ' + l.lote + ' de ' + p.nombre, disabled: negocio.turno.arqueo !== null}) : '']))];
}
const deInsumo = x => x.unidad === 'u' ? String(x.n) : x.n >= 1000 ? (x.n / 1000).toLocaleString('en-US', {maximumFractionDigits: 2}) + (x.unidad === 'g' ? ' kg' : ' L') : x.n + ' ' + x.unidad;
function insumos() {
  const medida = x => x.unidad === 'u' ? '' : ' ' + x.unidad;
  return [el('p', {class: 'ayuda'}, 'Cada bebida que vendes descuenta su café, su leche y su vaso.'),
    tabla(['Insumo', 'Quedan', 'Estado', 'Se compra por', 'Precio', ''], negocio.estado.insumos.map((x, k) => [x.nombre, deInsumo(x), x.n <= x.minimo ? el('span', {class: 'etiqueta alerta'}, 'Pedir') : el('span', {class: 'etiqueta'}, 'Bien'), x.paquete, lempiras(x.precio),
      boton('Comprar 1', () => intentar({tipo: 'compraInsumo', k, n: 1}, 'Entró 1 ' + x.paquete.toLowerCase() + ' de ' + x.nombre.toLowerCase() + '. Se pagó de la caja.'), {'aria-label': 'Comprar ' + x.paquete + ' de ' + x.nombre, disabled: negocio.turno.arqueo !== null})])),
    el('h2', {}, 'Recetas'),
    tabla(['Bebida', 'Lleva', 'Alcanza para'], vivos().filter(([p]) => p.receta).map(([p, i]) => [p.emoji + ' ' + p.nombre, p.receta.map(([k, q]) => { const x = negocio.estado.insumos[k]; return x.unidad === 'u' ? q + ' vaso' : q + medida(x) + ' de ' + x.nombre.toLowerCase().replace(' molido', ''); }).join(' + '), String(negocio.hay(i))]))];
}

/* ---------- Ventanas, avisos y sonido ---------- */
function ventana(titulo, ...contenido) {
  const d = el('dialog', {class: 'ventana', 'aria-label': titulo});
  d.append(el('header', {}, el('h2', {}, titulo), boton('✕', () => d.close(), {class: 'cerrar', 'aria-label': 'Cerrar'})), ...contenido.flat().filter(Boolean));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
function avisar(titulo, texto, tipo = 'bien') {
  let zona = document.getElementById('avisos');
  if (!zona) { zona = el('div', {id: 'avisos', role: 'status', 'aria-live': 'polite'}); document.body.append(zona); }
  const nota = el('div', {class: 'emergente ' + tipo});
  nota.append(el('i', {'aria-hidden': 'true'}, tipo === 'bien' ? '✓' : '!'), el('p', {}, el('strong', {}, titulo), el('span', {}, texto)),
    boton('✕', () => nota.remove(), {'aria-label': 'Cerrar aviso'}));
  zona.append(nota);
  while (zona.children.length > 3) zona.firstChild.remove();
  setTimeout(() => nota.remove(), 6000);
}
let audio = null;
const conSonido = () => { try { return sessionStorage.getItem('legacy.sonido') !== 'no'; } catch { return true; } };
function campana() {
  if (!conSonido()) return;
  try {
    audio ||= new AudioContext();
    audio.resume();
    const t = audio.currentTime;
    for (const [frecuencia, volumen] of [[1318, .16], [1976, .08], [2637, .04]]) {
      const tono = audio.createOscillator();
      const nivel = audio.createGain();
      tono.frequency.value = frecuencia;
      nivel.gain.setValueAtTime(volumen, t);
      nivel.gain.exponentialRampToValueAtTime(.0001, t + .55);
      tono.connect(nivel).connect(audio.destination);
      tono.start(t);
      tono.stop(t + .6);
    }
  } catch { /* sin audio en este equipo */ }
}

/* ---------- Cobro ---------- */
/* Cobra la cuenta en pantalla, una cotización o una cuenta abierta. */
function cobrar({cotizacion, cuenta} = {}) {
  const normal = cuenta ? {lineas: cuenta.lineas, descuento: 0, total: brutoDe(cuenta.lineas)} : cotizacion || cuentaActual();
  if (!normal.total) return;
  const {descuento} = normal;
  let {lineas, total} = normal;
  let exonerado = false;
  const anticipo = cuenta?.pagado || 0;
  let pago = 'efectivo';
  let porcentaje = 0;
  const propina = () => pago === 'fiado' ? 0 : Math.round(total * porcentaje / 100);
  const aPagar = () => total - anticipo + propina();
  const recibido = el('input', {type: 'number', min: 0, step: '0.01', max: 9999999, inputmode: 'decimal', id: 'recibido', placeholder: '0.00'});
  const referencia = el('input', {type: 'text', maxlength: 30, autocomplete: 'off', placeholder: 'Opcional, inventada'});
  const parte = dinero(null, {id: 'parte'});
  const resto = el('select', {}, el('option', {value: 'tarjeta'}, 'Tarjeta'), el('option', {value: 'transferencia'}, 'Transferencia'));
  const cliente = pedirCliente();
  /* Lo que casi nadie usa va plegado: una nota y los datos del cliente exonerado del ISV. */
  const escrito = (max, placeholder) => el('input', {type: 'text', maxlength: max, autocomplete: 'off', placeholder, oninput: () => validar()});
  const orden = escrito(30, 'Inventado');
  const constancia = escrito(30, 'Inventado');
  const sag = escrito(30, 'Solo sector agrícola');
  const nota = escrito(120, 'Ej.: entregar el viernes');
  const deExonerado = el('div', {hidden: true}, el('p', {class: 'ayuda'}, 'No se le cobra el ISV. La factura lleva estos números.'), el('div', {class: 'pareja'}, campo('Orden de compra exenta', orden), campo('Constancia de exonerado', constancia)), campo('Registro de la SAG', sag));
  const marcaExonerado = el('input', {type: 'checkbox', onchange: e => {
    exonerado = e.target.checked;
    deExonerado.hidden = !exonerado;
    lineas = exonerado ? normal.lineas.map(sinImpuesto) : normal.lineas;
    total = exonerado ? brutoDe(lineas) : normal.total;
    recibido.value = '';
    elegirPago(pago);
  }});
  const masDatos = el('details', {class: 'mas-datos'}, el('summary', {}, 'Más datos para la factura'), campo('Nota', nota),
    cuenta || descuento ? el('p', {class: 'ayuda'}, 'Para un cliente exonerado del ISV, hazla desde ' + (esAutoimpresor() ? 'Facturar' : 'Vender') + ' y sin descuento.') : el('label', {class: 'marcar'}, marcaExonerado, 'Cliente exonerado del ISV'), deExonerado);
  const suyo = cuenta ? cuenta.clienteI : cotizacion ? cotizacion.clienteI : null;
  if (suyo !== null) cliente.llenar(String(suyo));
  const estado = el('p', {class: 'estado', 'aria-live': 'polite'});
  const extra = el('div', {class: 'extra'});
  const grande = el('strong', {});
  const resumen = el('ul', {});
  const totalResumen = el('strong', {});
  const confirmar = boton('', () => {
    const antes = new Set(vivos().filter(([, i]) => hayPoco(i)).map(x => x[1]));
    const insumosAntes = negocio.estado.insumos.map(x => x.n <= x.minimo);
    const evento = {tipo: 'venta', pago, cliente: cliente.indice(), recibido: aPagar() ? centavos(recibido) : 0, referencia: referencia.value, efectivo: centavos(parte), resto: resto.value, propina: propina(), nota: nota.value, exonerado: exonerado ? {orden: orden.value, constancia: constancia.value, sag: sag.value} : null,
      ...(cuenta ? {cuenta: cuenta.id} : cotizacion ? {cotizacion: cotizacion.numero} : {lineas: normal.lineas.map(l => [l.i, l.n, l.v]), descuento})};
    try { negocio.registrar(evento); }
    catch (e) { estado.textContent = e.message; estado.classList.add('falta-dato'); return; }
    if (!cotizacion && !cuenta) vaciar();
    mensaje = null;
    d.close();
    pintar();
    const venta = negocio.estado.ventas.at(-1);
    avisar(esAutoimpresor() ? '¡Factura lista!' : '¡Venta completada!', numeroFactura(venta.numero) + ' · ' + lempiras(venta.total));
    /* Solo avisa lo que se acaba de poner en poco, para no repetir lo mismo en cada venta. */
    vivos().filter(([p, i]) => !p.receta && hayPoco(i) && !antes.has(i)).forEach(([p, i]) => avisar('Hay que pedir', p.nombre + ': quedan ' + cantidad(negocio.hay(i), p.unidad), 'ojo'));
    negocio.estado.insumos.forEach((x, k) => { if (x.n <= x.minimo && !insumosAntes[k]) avisar('Hay que pedir', x.nombre + ': quedan ' + deInsumo(x), 'ojo'); });
    factura(venta);
  }, {class: 'principal grande'});
  const validar = () => {
    const monto = aPagar();
    let falta = '';
    if (!monto) estado.textContent = 'Ya está pagado. Solo falta entregar.';
    else if (pago === 'efectivo') {
      const r = centavos(recibido);
      if (Number.isNaN(r)) falta = 'Escribe o toca con cuánto paga';
      else if (r < monto) falta = 'Faltan ' + lempiras(monto - r);
      estado.textContent = falta || 'Cambio ' + lempiras(r - monto);
    } else if (pago === 'mixto') {
      const r = centavos(parte);
      if (!(r > 0)) falta = 'Escribe cuánto da en efectivo';
      else if (r >= monto) falta = 'Tiene que ser menos de ' + lempiras(monto);
      estado.textContent = falta || 'Quedan ' + lempiras(monto - r) + (resto.value === 'tarjeta' ? ' para cobrar con tarjeta' : ' por transferencia');
    } else if (pago === 'fiado') {
      if (cliente.indice() === null) falta = esAutoimpresor() ? 'Elige a quién le das crédito' : 'Elige a quién le fías';
      estado.textContent = falta || 'Queda debiendo ' + lempiras(monto);
    } else estado.textContent = pago === 'tarjeta' ? 'Cobra en el datáfono y confirma' : 'Verifica la transferencia y confirma';
    if (total > TOPE_SIN_DATOS && !cliente.documento()) estado.textContent = falta = 'Pasa de L 10,000: elige el cliente y agrega su RTN o identidad';
    else if (exonerado && !cliente.documento()) estado.textContent = falta = 'Elige el cliente exonerado, con su RTN';
    else if (exonerado && !orden.value.trim() && !sag.value.trim()) estado.textContent = falta = 'Escribe la orden de compra exenta';
    estado.classList.toggle('falta-dato', Boolean(falta));
    confirmar.disabled = Boolean(falta);
    confirmar.textContent = !monto ? 'Entregar' : (esAutoimpresor() ? 'Facturar ' : pago === 'fiado' ? 'Anotar al fiado ' : 'Cobrar ') + lempiras(monto);
    grande.textContent = totalResumen.textContent = lempiras(monto);
    resumen.replaceChildren(...lineas.map(l => el('li', {}, el('span', {}, renglon(l)), el('strong', {}, lempiras(importe(l.precio, l.n, l.unidad))))),
      ...[['Descuento', -descuento], ['Ya pagó', -anticipo], ['Propina', propina()]].filter(x => x[1]).map(([k, v]) => el('li', {}, el('span', {}, k), el('strong', {}, lempiras(v)))));
  };
  const rapidos = () => { const m = aPagar(); return el('div', {class: 'rapidos'}, [...new Set([m, Math.ceil(m / 10000) * 10000, 50000, 100000])].filter(v => v >= m).slice(0, 4).map((v, i) =>
    boton(i === 0 ? 'Exacto' : lempiras(v).replace('.00', ''), () => { recibido.value = (v / 100).toFixed(2); validar(); }))); };
  const elegirPago = (v, enfocar) => {
    pago = v;
    metodos.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    if (zonaPropina) zonaPropina.hidden = v === 'fiado';
    const nada = !aPagar();
    metodos.hidden = nada;
    extra.replaceChildren(...(nada ? [] : v === 'efectivo' ? [campo('Monto recibido', recibido), rapidos()] : v === 'transferencia' || v === 'tarjeta' ? [campo('Referencia', referencia)] : v === 'mixto' ? [el('div', {class: 'pareja'}, campo('Parte en efectivo', parte), campo('El resto con', resto))] : []));
    validar();
    if (enfocar && conRaton) ({efectivo: recibido, mixto: parte, fiado: cliente.quien}[v])?.focus();
  };
  const zonaPropina = negocio.rubro.propina ? el('div', {class: 'propina', role: 'group', 'aria-label': 'Propina'}, el('span', {}, 'Propina'), [[0, 'Sin'], [5, '5 %'], [10, '10 %'], [15, '15 %']].map(([n, t]) => boton(t, e => {
    porcentaje = n;
    recibido.value = '';
    zonaPropina.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    elegirPago(pago);
  }, {'aria-pressed': String(n === 0)}))) : null;
  const metodos = el('div', {class: 'metodos', role: 'group', 'aria-label': 'Forma de pago'},
    [['efectivo', '💵', 'Efectivo'], ['tarjeta', '💳', 'Tarjeta'], ['transferencia', '🏦', 'Transfer.'], ['mixto', '🔀', 'Mixto'], ['fiado', '📒', esAutoimpresor() ? 'Crédito' : 'Fiado']].map(([v, icono, t]) => {
      const b = boton([el('i', {'aria-hidden': 'true'}, icono), t], () => elegirPago(v, true));
      b.dataset.v = v;
      return b;
    }));
  recibido.addEventListener('input', validar);
  recibido.addEventListener('keydown', e => { if (e.key === 'Enter' && !confirmar.disabled) { e.preventDefault(); confirmar.click(); } });
  parte.addEventListener('input', validar);
  resto.addEventListener('change', validar);
  cliente.quien.addEventListener('change', validar);
  const d = ventana((esAutoimpresor() ? 'Facturar' : 'Cobrar') + (cuenta ? ' · ' + cuenta.nombre : ''),
    el('div', {class: 'cobro'},
      el('div', {},
        el('p', {class: 'apagar'}, el('span', {}, 'Total a pagar'), grande),
        esAutoimpresor() ? [cliente.caja, metodos] : [zonaPropina, metodos, cliente.caja], extra, masDatos, estado),
      el('div', {class: 'resumen-venta'}, el('h3', {}, 'Resumen'), resumen,
        el('p', {class: 'total'}, el('span', {}, 'Total'), totalResumen))),
    el('footer', {}, boton('Cancelar', () => d.close()), confirmar));
  elegirPago('efectivo', true);
}

/* ---------- Factura de práctica ---------- */
const PAGOS = {efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', fiado: 'Fiado', mixto: 'Mixto'};
const fila = (k, v, clase) => el('div', {class: clase || ''}, el('dt', {}, k), el('dd', {}, v));
const nombrePago = p => p === 'fiado' && esAutoimpresor() ? 'Crédito' : PAGOS[p];
const encabezado = e => el('header', {class: 'emisor'}, el('i', {'aria-hidden': 'true'}, e.logo), el('h3', {}, e.nombre), el('p', {}, 'RTN XXXXXXXXXXXXXX'), el('p', {}, e.direccion), el('p', {}, 'Tel. ' + e.telefono + ' · ' + e.correo));
/* Hoja para imprimir. Si trae `autorizado`, lleva todo lo que el reglamento pide en una factura. */
function papel(sello, datos, doc, sumas, despedida, autorizado) {
  const d = desglose(doc.lineas, doc.descuento);
  const letra = l => l.isv === 18 ? ' (18 %)' : l.isv ? '' : l.exonerado ? ' (Exo.)' : ' (E)';
  return el('article', {class: 'recibo'},
    doc.anulada ? el('p', {class: 'anulada'}, 'ANULADA') : null,
    encabezado(doc.emisor || negocio.estado.emisor),
    el('p', {class: 'sello-recibo'}, sello),
    el('dl', {class: 'generales'}, datos[0], fila('Fecha', new Date(doc.hora).toLocaleString('es-HN', {dateStyle: 'medium', timeStyle: 'short'})), datos.slice(1)),
    el('table', {},
      el('thead', {}, el('tr', {}, ['Cant.', 'Descripción', 'Precio', 'Importe'].map(t => el('th', {scope: 'col'}, t)))),
      el('tbody', {}, doc.lineas.map(l => el('tr', {}, el('td', {}, cantidad(l.n, l.unidad)), el('td', {}, l.nombre + letra(l) + (l.lotes?.length ? ' · lote ' + l.lotes.map(x => x[0]).join(', ') : '')), el('td', {}, lempiras(l.precio).slice(2)), el('td', {}, lempiras(importe(l.precio, l.n, l.unidad)).slice(2)))))),
    el('dl', {class: 'sumas'}, d.descuento || autorizado ? [fila('Subtotal', lempiras(d.subtotal)), fila('Descuentos y rebajas', lempiras(d.descuento ? -d.descuento : 0))] : null,
      autorizado ? fila('Importe exonerado', lempiras(d.exonerado)) : null,
      fila('Importe exento', lempiras(d.exento)), fila('Importe gravado 15 %', lempiras(d.gravado)), d.isv18 || autorizado ? fila('Importe gravado 18 %', lempiras(d.gravado18)) : null,
      fila('ISV 15 %', lempiras(d.isv)), d.isv18 || autorizado ? fila('ISV 18 %', lempiras(d.isv18)) : null,
      fila('TOTAL', lempiras(d.total), 'gran'), sumas.filter(Boolean)),
    autorizado ? el('p', {class: 'letras'}, 'Son: ' + enLetras(d.total)) : null,
    autorizado ? el('dl', {class: 'legal'}, autorizado) : null,
    el('p', {class: 'centrado'}, d.exonerado ? '(Exo.) exonerado: sin ISV' : '(E) exento · Los precios incluyen ISV'),
    el('p', {class: 'centrado'}, despedida));
}
const pagado = v => [v.anticipo && fila('Ya había pagado', lempiras(v.anticipo)), v.propina && fila('Propina para el personal', lempiras(v.propina)),
  ...(v.pago === 'fiado' ? [fila(esAutoimpresor() ? 'Saldo al crédito' : 'Saldo al fiado', lempiras(v.total - v.anticipo))]
    : !v.aPagar ? []
    : v.pago === 'mixto' ? [fila('En efectivo', lempiras(v.parte)), fila('Con ' + v.resto, lempiras(v.aPagar - v.parte))]
    : [fila('Recibido', lempiras(v.recibido)), v.pago === 'efectivo' && fila('Cambio', lempiras(v.recibido - v.aPagar))])];
const rotulo = documento => documento ? tipoDocumento(documento) : 'RTN';
const autorizacionDe = (v, tipo) => [fila('CAI', CAI), fila('Rango autorizado', tipo(v.rango[0]) + ' al ' + tipo(v.rango[1]).slice(-8)), fila('Fecha límite de emisión', corta(v.limite))];
const diaCorto = t => new Date(t).toLocaleDateString('es-HN', {dateStyle: 'medium'});
const hoja = v => papel(v.anulada ? 'FACTURA ANULADA · SIN VALIDEZ FISCAL' : 'FACTURA DE PRÁCTICA · SIN VALIDEZ FISCAL',
  [fila('Factura N.º', numeroFactura(v.numero)), fila('Cliente', v.cliente), fila(rotulo(v.documento), v.documento || '—'), v.origen ? fila('Cuenta', v.origen) : null, fila('Condición', v.pago === 'fiado' ? 'Crédito' : 'Contado'), fila('Pago', nombrePago(v.pago) + (v.referencia ? ' · Ref. ' + v.referencia : '')), v.nota ? fila('Nota', v.nota) : null, v.anulada ? fila('Por qué se anuló', v.anulada.motivo) : null].filter(Boolean), v,
  [...pagado(v), v.devuelto && fila(v.anulada ? 'Devuelto al anular' : 'Ya devuelto', lempiras(v.devuelto))], v.emisor.pie,
  [...autorizacionDe(v, numeroFactura), fila('Orden de compra exenta', v.exonerado?.orden || '—'), fila('Constancia de exonerado', v.exonerado?.constancia || '—'), fila('Registro de la SAG', v.exonerado?.sag || '—'), fila('Original', 'Cliente'), fila('Copia', 'Emisor')]);
const hojaCuenta = c => papel({mesa: 'CUENTA · NO ES FACTURA', orden: 'HOJA DE RECEPCIÓN · NO ES FACTURA', apartado: 'COMPROBANTE DE APARTADO · NO ES FACTURA'}[c.clase],
  [fila(c.numero ? 'Número' : 'Mesa', c.numero ? numeroOrden(c.numero) : c.nombre), c.numero ? fila(c.clase === 'orden' ? 'Vehículo' : 'Apartado', c.nombre) : null, fila('Cliente', c.cliente), ...Object.entries(c.datos).filter(x => x[1]).map(([k, v]) => fila(k, /^\d{4}-/.test(v) ? corta(v) : v))].filter(Boolean),
  {...c, descuento: 0}, c.pagado ? [fila('Ya pagó', lempiras(c.pagado)), fila('Falta', lempiras(saldoDe(c)))] : [], c.clase === 'mesa' ? 'La propina es voluntaria.' : 'Guarda esta hoja para retirar.');
const hojaNota = n => papel('NOTA DE CRÉDITO DE PRÁCTICA · SIN VALIDEZ FISCAL',
  [fila('Nota N.º', numeroNota(n.numero)), fila('Cliente', n.cliente), fila(rotulo(n.documento), n.documento || '—'), fila('Por la factura', numeroFactura(n.factura)), fila('Fecha de la factura', diaCorto(n.horaFactura)), fila('Motivo', n.motivo), fila('Producto', n.danado ? 'No vuelve al inventario' : 'Vuelve al inventario')], n,
  [n.efectivo && fila('Devuelto en efectivo', lempiras(n.efectivo)), n.otros && fila('Devuelto por tarjeta o banco', lempiras(n.otros)), n.deuda && fila(esAutoimpresor() ? 'Rebajado del crédito' : 'Rebajado del fiado', lempiras(n.deuda))], 'Guarda esta nota con la factura.',
  [...autorizacionDe({rango: [1, 100], limite: n.limite}, numeroNota), fila('CAI de la factura', CAI), fila('Original', 'Cliente'), fila('Copia', 'Emisor'), fila('Recibe (nombre y firma)', '______________')]);
const hojaCotizacion = c => papel('COTIZACIÓN DE PRÁCTICA · NO ES FACTURA',
  [fila('Cotización N.º', numeroCotizacion(c.numero)), fila('Cliente', c.cliente), c.documento ? fila(rotulo(c.documento), c.documento) : null, fila('Vale hasta', new Date(c.hora + 15 * 864e5).toLocaleDateString('es-HN', {dateStyle: 'medium'}))].filter(Boolean), c, [], 'Precios sujetos a existencia.');
/* El mismo documento se ve como ticket (80 mm) o como hoja carta. */
function documento(titulo, crear, [texto, accion, extra]) {
  formato ||= esAutoimpresor() && innerWidth > 800 ? 'carta' : 'ticket';
  const poner = nodo => { nodo.classList.toggle('carta', formato === 'carta'); return nodo; };
  const caja = el('div', {class: 'visor'}, poner(crear()));
  const modo = el('div', {class: 'segmentos papel', role: 'group', 'aria-label': 'Tamaño del papel'}, [['ticket', 'Ticket'], ['carta', 'Carta']].map(([v, t]) => boton(t, e => {
    formato = v;
    modo.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    d.classList.toggle('hoja-carta', v === 'carta');
    poner(caja.firstChild);
  }, {'aria-pressed': String(v === formato)})));
  const d = ventana(titulo, modo, caja, el('footer', {}, boton('Imprimir', () => {
    const copia = el('div', {id: 'impresion', class: formato}, poner(crear()));
    document.body.append(copia);
    window.addEventListener('afterprint', () => copia.remove(), {once: true});
    window.print();
  }), boton(texto, () => { d.close(); accion(); }, {class: 'principal', ...extra})));
  d.classList.add('de-documento');
  d.classList.toggle('hoja-carta', formato === 'carta');
}
const factura = v => documento('Factura', () => hoja(v), v.anulada ? ['Hacerla de nuevo', () => repetir(v), {disabled: negocio.turno.arqueo !== null}] : [esAutoimpresor() ? 'Otra factura' : 'Nueva venta', () => { location.hash = 'vender'; }]);
const verNota = n => documento('Nota de crédito', () => hojaNota(n), ['Listo', () => {}]);
const verCotizacion = c => documento('Cotización ' + numeroCotizacion(c.numero), () => hojaCotizacion(c),
  c.factura ? ['Listo', () => {}] : [esAutoimpresor() ? 'Facturar' : 'Vender', () => venderCotizacion(c), {disabled: negocio.turno.arqueo !== null}]);
/* Pone en la cuenta lo mismo que llevaba una factura anulada, para corregirla. */
function repetir(v) {
  destino = null;
  vaciar();
  let falto = false;
  for (const l of v.lineas) {
    const n = productos()[l.i].quitado ? 0 : Math.min(l.n, libres(l.i, l.v));
    if (n < l.n) falto = true;
    if (n > 0) carrito.set(llave(l.i, l.v), (carrito.get(llave(l.i, l.v)) || 0) + n);
  }
  location.hash = 'vender';
  pintar();
  avisar(falto ? 'Revisa la cuenta' : 'Corrígela y vuelve a facturar', falto ? 'No alcanzó la existencia para todo.' : 'Sale con otro número. La anulada queda guardada.', falto ? 'ojo' : 'bien');
}
function venderCotizacion(c) {
  const corto = c.lineas.find(l => l.n > negocio.hay(l.i, l.v));
  if (corto) avisar('No alcanza', 'Solo quedan ' + cantidad(negocio.hay(corto.i, corto.v), corto.unidad) + ' de ' + corto.nombre + '. Compra más para vender esta cotización.', 'ojo');
  else cobrar({cotizacion: c});
}

/* ---------- Ventas y devoluciones ---------- */
const acciones = (numero, ver, ...otras) => el('span', {class: 'botones'}, boton('Ver', ver, {'aria-label': 'Ver ' + numero}), otras.filter(Boolean).map(([t, f]) => boton(t, f, {disabled: negocio.turno.arqueo !== null, 'aria-label': t + ' ' + numero})));
const marca = (texto, alerta) => el('span', {class: 'etiqueta' + (alerta ? ' alerta' : '')}, texto);
const tablaCotizaciones = () => tabla(['Cotización', 'Hora', 'Cliente', 'Total', 'Estado', ''], [...negocio.estado.cotizaciones].reverse().map(c => [numeroCotizacion(c.numero), fecha(c.hora), c.cliente, lempiras(c.total),
  c.factura ? marca(esAutoimpresor() ? 'Facturada' : 'Vendida') : marca('Pendiente', true),
  acciones(numeroCotizacion(c.numero), () => verCotizacion(c), !c.factura && [esAutoimpresor() ? 'Facturar' : 'Vender', () => venderCotizacion(c)])]), 'En ' + (esAutoimpresor() ? 'Facturar' : 'Vender') + ', arma la cuenta y toca «Cotizar».');
const cotizaciones = () => [el('p', {class: 'ayuda'}, 'Das el precio por escrito. Si el cliente acepta, la facturas aquí con un toque y con el mismo precio.'), tablaCotizaciones()];
function ventas() {
  const facturas = [...negocio.estado.ventas].reverse().map(v => [numeroFactura(v.numero), fecha(v.hora), el('span', {class: 'nombre-producto'}, v.cliente, v.documento ? el('small', {}, leerDocumento(v.documento)) : null), nombrePago(v.pago), lempiras(v.total),
    v.anulada ? el('span', {class: 'etiqueta grave'}, 'Anulada') : v.devuelto ? marca('Devuelto ' + lempiras(v.devuelto), true) : marca('Completa'),
    acciones(numeroFactura(v.numero), () => factura(v), v.lineas.some((l, k) => v.devueltas[k] < l.n) && ['Devolver', () => devolver(v)], !v.devuelto && ['Anular', () => anular(v)])]);
  const notas = [...negocio.estado.notas].reverse().map(n => [numeroNota(n.numero), fecha(n.hora), numeroFactura(n.factura), lempiras(n.total), acciones(numeroNota(n.numero), () => verNota(n))]);
  return [esAutoimpresor() ? null : el('h2', {}, 'Facturas'), facturas.length ? el('p', {class: 'ayuda'}, el('b', {}, 'Devolver'), ': el cliente regresa algo y le haces una nota de crédito. ', el('b', {}, 'Anular'), ': la factura salió con un error.') : null,
    tabla(['Factura', 'Hora', 'Cliente', 'Pago', 'Total', 'Estado', ''], facturas, (esAutoimpresor() ? 'Haz una factura' : 'Cobra una venta') + ' y aparecerá aquí. Desde aquí se devuelve y se anula.'),
    ...(esAutoimpresor() ? [] : [el('h2', {}, 'Cotizaciones'), tablaCotizaciones()]),
    ...(notas.length ? [el('h2', {}, 'Notas de crédito'), tabla(['Nota', 'Hora', 'Factura', 'Total', ''], notas)] : [])].filter(Boolean);
}
function anular(v) {
  const motivo = el('select', {}, ['Error en los datos del cliente', 'Error en los productos o el precio', 'La venta no se hizo', 'Factura repetida', 'Otro'].map(x => el('option', {}, x)));
  const detalle = el('input', {type: 'text', maxlength: 24, autocomplete: 'off', placeholder: 'Opcional'});
  const entregado = el('select', {}, el('option', {value: ''}, 'Vuelven al inventario'), el('option', {value: '1'}, 'Ya no vuelven'));
  const d = negocio.devolucion(v.numero, v.lineas.map((l, k) => [k, l.n]));
  const vuelve = [d.efectivo && lempiras(d.efectivo) + ' en efectivo', d.otros && lempiras(d.otros) + ' por tarjeta o banco', d.deuda && lempiras(d.deuda) + ' de lo que te debe'].filter(Boolean).join(' y ');
  preguntar('Anular factura', [el('p', {class: 'num'}, numeroFactura(v.numero) + ' · ' + lempiras(v.total)), campo('Por qué', motivo), campo('Detalle', detalle), campo('Los productos', entregado),
    el('p', {class: 'estado falta-dato'}, 'Se deshacen ' + vuelve + '. La factura no se borra: conserva su número y queda marcada ANULADA.' + (v.propina ? ' La propina no se toca.' : ''))], 'Anular', () => {
    negocio.registrar({tipo: 'anular', numero: v.numero, motivo: motivo.value + (detalle.value.trim() ? ': ' + detalle.value.trim() : ''), entregado: Boolean(entregado.value)});
  }, {listo: () => factura(negocio.venta(v.numero))});
}
function devolver(v) {
  const cuantos = v.lineas.map(() => 0);
  const aviso = el('p', {class: 'estado', 'aria-live': 'polite'});
  const danado = el('select', {}, el('option', {value: ''}, 'Está bueno: vuelve al inventario'), el('option', {value: '1'}, 'Está dañado: no se vuelve a vender'));
  const elegidas = () => cuantos.map((n, k) => [k, n]).filter(x => x[1]);
  const mostrar = () => {
    const sel = elegidas();
    aviso.classList.toggle('falta-dato', !sel.length);
    if (!sel.length) { aviso.textContent = 'Marca qué te devuelven.'; return; }
    const d = negocio.devolucion(v.numero, sel);
    aviso.textContent = [d.efectivo && 'Entregas ' + lempiras(d.efectivo) + ' de la caja', d.otros && 'Devuelves ' + lempiras(d.otros) + ' por tarjeta o banco', d.deuda && 'Le bajas ' + lempiras(d.deuda) + ' a su fiado'].filter(Boolean).join(' · ');
  };
  const lista = el('ul', {class: 'devueltos'}, v.lineas.map((l, k) => {
    const max = l.n - v.devueltas[k];
    if (!max) return null;
    const n = el('b', {}, '0');
    const mover = x => { cuantos[k] = Math.max(0, Math.min(max, cuantos[k] + x * (l.unidad ? max : 1))); n.textContent = cantidad(cuantos[k], l.unidad); mostrar(); };
    return el('li', {}, el('span', {}, l.nombre, el('small', {}, 'Se llevó ' + cantidad(l.n, l.unidad) + (v.devueltas[k] ? ' · ya devolvió ' + cantidad(v.devueltas[k], l.unidad) : ''))),
      el('span', {class: 'paso'}, boton('−', () => mover(-1), {'aria-label': 'Devolver uno menos de ' + l.nombre}), n, boton('+', () => mover(1), {'aria-label': 'Devolver uno más de ' + l.nombre})));
  }));
  mostrar();
  preguntar('Devolución de ' + numeroFactura(v.numero), [lista, campo('Cómo viene', danado), aviso], 'Devolver', () => {
    negocio.registrar({tipo: 'devolucion', numero: v.numero, lineas: elegidas(), danado: Boolean(danado.value)});
  }, {listo: () => verNota(negocio.estado.notas.at(-1))});
}

/* ---------- Hora de demo ---------- */
const DURACION = 60 * 60 * 1000;
function inicioDemo(renovar) {
  const clave = 'legacy.inicio.' + negocio.id;
  try {
    let t = Number(sessionStorage.getItem(clave));
    if (renovar || !t) { t = Date.now(); sessionStorage.setItem(clave, t); }
    return t;
  } catch { return renovar ? (reloj = Date.now()) : (reloj ||= Date.now()); }
}
function restante() {
  return Math.max(0, DURACION - (Date.now() - inicioDemo()));
}
const cronometro = ms => String(Math.floor(ms / 60000)).padStart(2, '0') + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
function reiniciarDemo(titulo, texto) {
  try { negocio.reiniciar(); inicioDemo(true); vaciar(); destino = null; busqueda = ''; categoria = 'Todos'; mensaje = null; }
  catch (e) { avisar('No se pudo reiniciar', e.message, 'mal'); return; }
  document.querySelectorAll('dialog').forEach(x => x.close());
  pintar();
  avisar(titulo, texto);
}
function tic() {
  const ms = restante();
  if (!ms) return reiniciarDemo('Se cumplió la hora', 'La demo se borró y empezó de nuevo.');
  const marca = document.getElementById('cuenta-atras');
  if (marca) marca.textContent = cronometro(ms);
  document.querySelectorAll('[data-desde]').forEach(x => { x.textContent = hace(Number(x.dataset.desde)); });
}

/* ---------- Inventario ---------- */
const EMOJIS = ['📦', '☕', '🥤', '🍞', '🍗', '🍎', '🥛', '🧂', '🍬', '🧼', '💊', '🩹', '🔩', '🔧', '🎨', '💡', '🔋', '🛞', '👕', '👗', '👟', '👜', '📱', '✂️', '🧸', '📚'];
function editarProducto(i) {
  const p = productos()[i];
  const {apartados: conTallas, conLotes, propio} = negocio.rubro;
  const texto = (valor, extra) => el('input', {type: 'text', autocomplete: 'off', value: valor ?? null, ...extra});
  const nombre = texto(p?.nombre, {maxlength: 60, placeholder: 'Ej.: Café molido 1 lb'});
  const precio = dinero(p?.precio);
  const costo = dinero(p?.costo);
  const hay = el('input', {type: 'number', min: 0, max: 999, step: 'any', inputmode: 'decimal', value: 10});
  const categorias = [...new Set(vivos().map(([x]) => x.categoria))];
  const cat = texto(p?.categoria ?? categorias[0], {maxlength: 24, list: 'categorias'});
  const isv = tasas(p ? p.isv : 15);
  const deExistencia = el('div', {}, campo(conTallas ? 'Cuántos de cada uno' : 'Cuántos tienes', hay));
  const tipo = el('select', {onchange: () => { deExistencia.hidden = Boolean(tipo.value); }}, el('option', {value: ''}, 'Producto: se cuenta'), el('option', {value: '1'}, 'Servicio: no se cuenta'));
  const codigo = texto(p?.codigo, {maxlength: 30, placeholder: 'Pasa el lector o escríbelo', onkeydown: e => { if (e.key === 'Enter') e.preventDefault(); }});
  const unidad = el('select', {}, [['', 'Por unidad'], ['lb', 'Por libra'], ['m', 'Por metro']].map(([v, t]) => el('option', {value: v}, t)));
  const tallas = texto(null, {maxlength: 120, placeholder: 'Opcional: S, M, L'});
  const lote = texto(null, {maxlength: 20, placeholder: 'Está en la caja'});
  const vence = el('input', {type: 'date', min: negocio.hoy});
  let emoji = p?.emoji || '📦';
  const dibujos = el('div', {class: 'dibujos', role: 'group', 'aria-label': 'Dibujo'}, [...new Set([emoji, ...EMOJIS])].map(x =>
    boton(x, e => { emoji = x; dibujos.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); }, {'aria-pressed': String(x === emoji), 'aria-label': 'Dibujo ' + x})));
  const gana = el('p', {class: 'cambio', 'aria-live': 'polite'});
  const calcular = () => {
    const [a, b] = [centavos(precio), centavos(costo)];
    gana.classList.toggle('mal', a < b);
    gana.textContent = !(a > 0) || Number.isNaN(b) ? '' : a < b ? 'Ojo: pierdes ' + lempiras(b - a) + ' en cada uno.' : 'Ganas ' + lempiras(a - b) + ' en cada uno (' + Math.round((a - b) / a * 100) + ' %).';
  };
  precio.addEventListener('input', calcular);
  costo.addEventListener('input', calcular);
  calcular();
  preguntar(p ? 'Editar producto' : 'Producto nuevo', [campo('Nombre', nombre), el('div', {class: 'pareja'}, campo('Precio con ISV', precio), campo('Te cuesta', costo)), gana,
    p ? null : el('div', {class: 'pareja'}, conTallas || conLotes || propio[0] === 'medida' ? null : campo('Qué es', tipo), propio[0] === 'medida' ? campo('Cómo se vende', unidad) : null, conTallas ? campo('Tallas o colores', tallas) : null, deExistencia, conLotes ? [campo('Lote', lote), campo('Vence', vence)] : null),
    el('div', {class: 'pareja'}, campo('Categoría', cat), campo('Impuesto', isv)), campo('Código de barras', codigo), dibujos,
    el('datalist', {id: 'categorias'}, categorias.map(c => el('option', {value: c})))],
  p ? 'Guardar' : 'Agregar producto', () => {
    const n = hay.value === '' ? NaN : hay.valueAsNumber;
    if (!p && !tipo.value && !unidad.value && !Number.isInteger(n)) throw Error('Escribe cuántos tienes, sin decimales.');
    negocio.registrar({tipo: 'producto', i, nombre: nombre.value, precio: leerDinero(precio, 'Escribe el precio de venta.'), costo: leerDinero(costo, 'Escribe cuánto te cuesta.'),
      existencia: unidad.value ? Math.round(n * 100) : n, categoria: cat.value, isv: Number(isv.value), servicio: Boolean(tipo.value), codigo: codigo.value, emoji, unidad: unidad.value, tallas: tallas.value.split(',').filter(x => x.trim()), lote: lote.value, vence: vence.value});
    categoria = 'Todos';
    mensaje = {texto: p ? 'Producto actualizado.' : 'Producto agregado. Ya lo puedes vender.', error: false};
  }, p ? {otro: ['Quitar', () => {
    if (!confirm('¿Quitar ' + p.nombre + '? Las ventas que ya hiciste no cambian.')) return false;
    try {
      negocio.registrar({tipo: 'quitar', i});
      for (const k of [...carrito.keys()]) if (partir(k)[0] === i) carrito.delete(k);
      categoria = 'Todos';
      mensaje = {texto: p.nombre + ' ya no aparece.', error: false};
    } catch (e) { mensaje = {texto: e.message, error: true}; }
  }]} : {});
  if (!p) nombre.focus();
}
function darDeBaja(i) {
  const p = productos()[i];
  if (!p.tallas && !p.unidad) { intentar({tipo: 'merma', lineas: [[i, 1]]}, 'Merma registrada: 1 ' + p.nombre + '.'); return; }
  const talla = p.tallas ? opciones(p.tallas.map(t => t.nombre + ' — quedan ' + t.n)) : null;
  const n = el('input', {type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: 1});
  preguntar('Dar de baja ' + p.nombre, [talla ? campo('Cuál', talla) : null, campo(p.unidad ? (p.unidad === 'm' ? 'Cuántos ' : 'Cuántas ') + UNIDADES[p.unidad] + 's' : 'Cuántos', n)].filter(Boolean), 'Dar de baja', () => {
    negocio.registrar({tipo: 'merma', lineas: [[i, Math.round(n.valueAsNumber * (p.unidad ? 100 : 1)), talla ? Number(talla.value) : null]]});
    mensaje = {texto: 'Merma registrada: ' + p.nombre + '.', error: false};
  });
}
function recibir(i) {
  const n = el('input', {type: 'number', min: 1, max: 999, step: 1, inputmode: 'numeric', value: 10});
  preguntar('Entró más ' + productos()[i].nombre, [campo('Cuántos entraron', n)], 'Sumar', () => {
    negocio.registrar({tipo: 'entrada', i, n: n.valueAsNumber});
    mensaje = {texto: 'Existencia actualizada.', error: false};
  });
  n.select();
}
function inventario() {
  const filas = vivos().map(([p, i]) => {
    const n = negocio.hay(i);
    const detalle = p.tallas ? p.tallas.map(t => t.nombre + ': ' + t.n).join(' · ') : p.receta ? 'Se prepara con insumos' : p.servicio ? 'Servicio' : p.codigo ? 'Código ' + p.codigo : 'Sin código';
    return [el('span', {class: 'nombre-producto'}, p.emoji + ' ' + p.nombre, el('small', {}, detalle)), p.servicio ? '—' : p.receta ? 'Para ' + n : cantidad(n, p.unidad), p.servicio ? el('span', {class: 'etiqueta'}, 'Siempre') : hayPoco(i) ? el('span', {class: 'etiqueta alerta'}, 'Pedir') : el('span', {class: 'etiqueta'}, 'Bien'),
      lempiras(p.costo), lempiras(p.precio) + (p.unidad ? ' / ' + p.unidad : ''),
      el('span', {class: 'botones'}, boton('Editar', () => editarProducto(i), {'aria-label': 'Editar ' + p.nombre}),
        esAutoimpresor() && !p.servicio ? boton('Entró más', () => recibir(i), {'aria-label': 'Entró más ' + p.nombre}) : null,
        p.receta || p.servicio ? null : boton(p.tallas || p.unidad ? 'Dar de baja' : 'Dar de baja 1', () => darDeBaja(i),
          {disabled: !n || negocio.turno.arqueo !== null, 'aria-label': 'Dar de baja ' + p.nombre + ' por daño o vencimiento'}))];
  });
  return [el('div', {class: 'cabeza'}, el('p', {class: 'ayuda'}, '«Pedir» aparece cuando quedan ' + MINIMO + ' o menos. «Dar de baja» es para producto dañado o vencido.'),
    boton('+ Producto nuevo', () => editarProducto(), {class: 'principal', id: 'producto-nuevo'})),
    tabla(['Producto', 'Quedan', 'Estado', 'Costo', 'Precio', ''], filas)];
}

/* ---------- Compras ---------- */
function compras() {
  const prov = opciones(negocio.estado.proveedores);
  const prod = el('select', {}, vivos().filter(([p]) => !p.receta && !p.servicio).map(([p, i]) => el('option', {value: i}, p.nombre + ' — quedan ' + cantidad(negocio.hay(i), p.unidad) + ' · costo ' + lempiras(p.costo))));
  const cant = el('input', {type: 'number', min: 1, max: 999, step: 1, value: 6, required: true, inputmode: 'numeric'});
  const total = el('output', {class: 'cambio', 'aria-live': 'polite'});
  const extras = el('div', {});
  let talla, forma, lote, vence;
  const elegido = () => productos()[prod.value];
  const piezas = () => cant.valueAsNumber * (forma?.value ? elegido().caja.trae : elegido().unidad ? 100 : 1);
  const calcular = () => {
    const p = elegido();
    total.textContent = !cant.validity.valid ? 'Cantidad de 1 a 999.' : 'Vas a pagar ' + lempiras(importe(p.costo, piezas(), p.unidad)) + (forma?.value ? ' · entran ' + cantidad(piezas(), p.unidad) : '');
  };
  const armar = () => {
    const p = elegido();
    talla = p.tallas ? opciones(p.tallas.map(t => t.nombre + ' — quedan ' + t.n)) : null;
    forma = p.caja ? el('select', {onchange: calcular}, el('option', {value: '1'}, p.caja.nombre), el('option', {value: ''}, p.unidad ? 'Por ' + UNIDADES[p.unidad] : 'Por unidad')) : null;
    lote = p.lotes ? el('input', {type: 'text', maxlength: 20, required: true, autocomplete: 'off', placeholder: 'Está impreso en la caja'}) : null;
    vence = p.lotes ? el('input', {type: 'date', min: negocio.hoy, required: true}) : null;
    cant.value = p.caja ? 1 : 6;
    extras.replaceChildren(...[talla && campo('Talla o color', talla), forma && campo('Cómo la compras', forma), lote && el('div', {class: 'pareja'}, campo('Lote', lote), campo('Vence', vence))].filter(Boolean));
    calcular();
  };
  cant.addEventListener('input', calcular);
  prod.addEventListener('change', armar);
  armar();
  return el('div', {class: 'dos'}, el('form', {class: 'tarjeta formulario', onsubmit: e => {
    e.preventDefault();
    intentar({tipo: 'compra', proveedor: Number(prov.value), lineas: [[Number(prod.value), piezas(), talla ? Number(talla.value) : null]], lote: lote?.value, vence: vence?.value}, 'Compra registrada. Subió la existencia y bajó el efectivo.');
  }}, el('h2', {}, 'Comprar mercadería de contado'), campo('Proveedor', prov), campo('Producto', prod), extras, campo('Cantidad', cant), total,
    el('button', {type: 'submit', class: 'principal', disabled: negocio.turno.arqueo !== null}, 'Registrar compra'),
    negocio.estado.insumos.length ? el('p', {class: 'ayuda'}, 'El café, la leche y los vasos se compran en ', el('a', {href: '#insumos'}, 'Insumos'), '.') : null),
    el('section', {}, el('h2', {}, 'Compras del turno · ' + lempiras(negocio.turno.compras)), tabla(['Hora', 'Detalle', 'Pagado'], [...negocio.turno.movimientos].reverse().filter(m => m.tipo === 'Compra').map(m => [fecha(m.hora), m.detalle, lempiras(m.total)]), 'Lo que compres sale del efectivo de la caja.')));
}

/* ---------- Gastos ---------- */
function gastos() {
  const concepto = el('select', {}, ['Luz', 'Agua', 'Alquiler', 'Internet y teléfono', 'Sueldo', 'Transporte', 'Limpieza', 'Otro'].map(x => el('option', {}, x)));
  const detalle = el('input', {type: 'text', maxlength: 18, autocomplete: 'off', placeholder: 'Opcional'});
  const monto = dinero(null, {min: '0.01', required: true, id: 'monto-gasto'});
  const deCaja = el('select', {}, el('option', {value: '1'}, 'Del efectivo de la caja'), el('option', {value: ''}, 'Aparte: banco o tu bolsillo'));
  const t = negocio.turno;
  const filas = [...t.movimientos].reverse().filter(m => m.tipo === 'Gasto').map(m => [fecha(m.hora), m.concepto, m.deCaja ? 'Caja' : 'Aparte', lempiras(m.total)]);
  return el('div', {class: 'dos'},
    el('form', {class: 'tarjeta formulario', onsubmit: e => {
      e.preventDefault();
      intentar({tipo: 'gasto', concepto: concepto.value + (detalle.value.trim() ? ': ' + detalle.value : ''), monto: centavos(monto), deCaja: Boolean(deCaja.value)}, 'Gasto anotado. Ya se restó de lo que te queda.');
    }}, el('h2', {}, 'Anotar un gasto'), campo('En qué', concepto), campo('Detalle', detalle), campo('Cuánto', monto), campo('De dónde salió', deCaja),
      el('button', {type: 'submit', class: 'principal', disabled: t.arqueo !== null}, 'Anotar gasto')),
    el('section', {}, el('h2', {}, 'Gastos del turno · ' + lempiras(t.gastos)), tabla(['Hora', 'En qué', 'Salió de', 'Monto'], filas, 'Luz, alquiler, sueldos… Lo que pagas y no es mercadería.')));
}

/* ---------- Clientes y lo que deben ---------- */
function fiado() {
  const clientes = negocio.estado.clientes.map((c, i) => {
    const monto = el('input', {type: 'number', min: '0.01', step: '0.01', max: (c.saldo / 100).toFixed(2), inputmode: 'decimal', 'aria-label': 'Cuánto abona ' + c.nombre, placeholder: 'Monto'});
    const suyas = negocio.estado.ventas.filter(v => v.clienteI === i && !v.anulada).length;
    return el('article', {class: 'tarjeta deudor'},
      el('header', {}, el('h2', {}, c.nombre), boton('Editar', () => editarCliente(i), {class: 'enlace', 'aria-label': 'Editar ' + c.nombre})),
      el('p', {class: 'ayuda'}, leerDocumento(c.documento) + (suyas ? ' · ' + suyas + (suyas === 1 ? ' factura' : ' facturas') : '')),
      el('p', {class: 'saldo'}, c.saldo ? 'Debe ' + lempiras(c.saldo) : 'No debe nada'),
      c.saldo ? el('form', {onsubmit: e => { e.preventDefault(); intentar({tipo: 'abono', cliente: i, monto: centavos(monto)}, 'Abono recibido de ' + c.nombre + '.'); }},
        monto, el('button', {type: 'submit', disabled: negocio.turno.arqueo !== null}, 'Recibir abono')) : null);
  });
  return [el('div', {class: 'cabeza'}, el('p', {class: 'ayuda'}, 'Guarda el RTN una vez y sale solo en cada factura. Lo que vendes al ' + (esAutoimpresor() ? 'crédito' : 'fiado') + ' queda aquí hasta que te paguen. Usa datos inventados.'), boton('+ Cliente nuevo', () => editarCliente(), {class: 'principal', id: 'cliente-nuevo'})),
    el('div', {class: 'rejilla'}, clientes)];
}

/* ---------- Facturación: autorización, datos del negocio y libro de ventas ---------- */
function editarEmisor() {
  const e = negocio.estado.emisor;
  const texto = (valor, max) => el('input', {type: 'text', maxlength: max, autocomplete: 'off', value: valor});
  const nombre = texto(e.nombre, 50);
  const direccion = texto(e.direccion, 80);
  const telefono = texto(e.telefono, 20);
  const correo = texto(e.correo, 60);
  const pie = texto(e.pie, 80);
  let {logo} = e;
  const dibujos = el('div', {class: 'dibujos', role: 'group', 'aria-label': 'Logo de práctica'}, [...new Set([logo, '🎀', '🏪', '🍰', '🪴', '💐', '💇', '📸', '🧵', '🛠️', '🚚', '🐾', '📐', ...EMOJIS])].map(x =>
    boton(x, ev => { logo = x; dibujos.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === ev.currentTarget))); }, {'aria-pressed': String(x === logo), 'aria-label': 'Logo ' + x})));
  preguntar('Datos de tu negocio', [el('p', {class: 'ayuda'}, 'Así salen arriba en tu factura. En la práctica el RTN va en equis: no escribas el tuyo.'), campo('Nombre del negocio', nombre), campo('Dirección', direccion), el('div', {class: 'pareja'}, campo('Teléfono', telefono), campo('Correo', correo)), campo('Mensaje al final', pie), dibujos], 'Guardar', () => {
    negocio.registrar({tipo: 'emisor', nombre: nombre.value, direccion: direccion.value, telefono: telefono.value, correo: correo.value, pie: pie.value, logo});
    mensaje = {texto: 'Listo. Tus próximas facturas salen así.', error: false};
  });
  nombre.select();
}
/* Lista para el contador: se arma en el navegador y no pasa por ningún servidor. */
function libroCSV() {
  const {filas, totales} = negocio.libro;
  const plata = c => (c / 100).toFixed(2);
  const texto = t => '"' + String(t).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
  const claves = Object.keys(totales);
  return [['Fecha', 'Documento', 'Número', 'Cliente', 'RTN o identidad', 'Estado', 'Exento', 'Exonerado', 'Gravado 15 %', 'ISV 15 %', 'Gravado 18 %', 'ISV 18 %', 'Total'].map(texto).join(','),
    ...filas.map(f => [fecha(f.hora), f.tipo, f.numero, f.cliente, f.documento || '', f.estado].map(texto).concat(claves.map(k => plata(f[k]))).join(',')),
    ['PRÁCTICA · SIN VALIDEZ FISCAL', '', '', '', '', 'TOTAL'].map(texto).concat(claves.map(k => plata(totales[k]))).join(',')].join('\r\n');
}
function descargarLibro() {
  const url = URL.createObjectURL(new Blob(['\ufeff' + libroCSV()], {type: 'text/csv;charset=utf-8'}));
  el('a', {href: url, download: 'libro-de-ventas-practica.csv'}).click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  avisar('Libro descargado', 'Se abre en Excel. Es lo que le mandarías a tu contador.');
}
function facturacion() {
  const a = negocio.autorizacion;
  const {filas, totales} = negocio.libro;
  const total = a.hasta - a.desde + 1;
  const pedible = !a.siguiente && (!a.vigente || a.dias <= 60);
  const [bien, texto] = !a.vigente ? [false, a.dias < 0 ? 'Venció el ' + corta(a.limite) + '. No puedes facturar hasta tener otro.' : 'Usaste todo el rango. No puedes facturar hasta tener otro.']
    : a.siguiente ? [true, 'Ya tienes el siguiente rango: del ' + a.siguiente.desde + ' al ' + a.siguiente.hasta + '. Entra solo cuando este se acabe o venza.']
    : a.dias <= 60 ? [false, 'Vence en ' + a.dias + ' días. Ya puedes pedir el siguiente.'] : [true, 'Vence en ' + a.dias + ' días.'];
  const barra = el('div', {class: 'medidor', role: 'img', 'aria-label': 'Usadas ' + a.usadas + ' de ' + total}, el('i', {}));
  barra.firstChild.style.width = Math.max(2, a.usadas / total * 100) + '%';
  return [el('div', {class: 'dos'},
    el('section', {class: 'tarjeta'}, el('h2', {}, 'Tu autorización para facturar'),
      el('p', {class: 'estado' + (bien ? '' : ' falta-dato')}, texto),
      el('dl', {class: 'cuadre ficha'}, fila('CAI', CAI), fila('Sigue la factura', a.vigente ? String(a.sigue) : '—'), fila('Rango autorizado', 'Del ' + a.desde + ' al ' + a.hasta), fila('Fecha límite', corta(a.limite)), a.sinUsar ? fila('Quedaron sin usar', a.sinUsar + ' · se avisan al SAR') : null),
      barra, el('p', {class: 'ayuda'}, 'Usadas ' + a.usadas + ' de ' + total + '.'),
      el('div', {class: 'botones'}, boton('Pedir el siguiente rango', () => intentar({tipo: 'rango'}, 'Rango de práctica listo. De verdad se pide en la Oficina Virtual del SAR.'), {class: 'principal', id: 'pedir-rango', disabled: !pedible}),
        a.vigente ? boton('¿Y si se vence?', () => intentar({tipo: 'vencerRango'}, 'Hicimos como si el CAI hubiera vencido. Intenta facturar y después pide otro rango.')) : null),
      el('p', {class: 'ayuda'}, el('a', {href: 'autoimpresor.html', target: '_blank', rel: 'noopener'}, 'Cómo se saca el CAI de verdad'))),
    el('section', {class: 'tarjeta'}, el('h2', {}, 'Datos de tu negocio'),
      el('div', {class: 'muestra-emisor'}, encabezado(negocio.estado.emisor)),
      boton('Cambiar datos y logo', editarEmisor, {class: 'principal', id: 'emisor'}))),
    el('h2', {}, 'Libro de ventas'),
    el('div', {class: 'datos'}, dato('Facturado', lempiras(totales.total), filas.length + (filas.length === 1 ? ' documento' : ' documentos')), dato('ISV que cobraste', lempiras(totales.isv + totales.isv18), '15 %: ' + lempiras(totales.isv) + (totales.isv18 ? ' · 18 %: ' + lempiras(totales.isv18) : '')), dato('Exento y exonerado', lempiras(totales.exento + totales.exonerado))),
    el('div', {class: 'cabeza'}, el('p', {class: 'ayuda'}, 'Las anuladas salen en cero y las notas de crédito restan.'), boton('Descargar para el contador', descargarLibro, {class: 'principal', disabled: !filas.length})),
    tabla(['Documento', 'Fecha', 'Cliente', 'Estado', 'Exento', 'Gravado', 'ISV', 'Total'], [...filas].reverse().map(f => [el('span', {class: 'nombre-producto'}, f.numero, el('small', {}, f.tipo)), fecha(f.hora), f.cliente, f.estado === 'Anulada' ? el('span', {class: 'etiqueta grave'}, 'Anulada') : marca(f.estado), lempiras(f.exento + f.exonerado), lempiras(f.gravado + f.gravado18), lempiras(f.isv + f.isv18), lempiras(f.total)]), 'Cada factura, nota y anulación aparece aquí sola.')];
}

/* ---------- Caja ---------- */
function caja() {
  const t = negocio.turno;
  const cuadre = el('dl', {class: 'cuadre gaveta'}, [['Con lo que abriste', t.fondo], ['+ Ventas en efectivo', t.contado], ['+ Abonos de fiado', t.abonos], ...(t.anticipos ? [['+ Anticipos y primas', t.anticipos]] : []), ...(t.propinasCaja ? [['+ Propinas en efectivo', t.propinasCaja]] : []), ['− Compras pagadas', t.compras], ...(t.gastosCaja ? [['− Gastos de la caja', t.gastosCaja]] : []), ...(t.devueltoCaja ? [['− Devoluciones en efectivo', t.devueltoCaja]] : []), ...(t.anticiposDevueltos ? [['− Anticipos devueltos', t.anticiposDevueltos]] : []),
    ['= Debe haber en la gaveta', t.efectivo], ['Aparte: tarjeta y transferencia', t.otros + t.anticiposOtros + t.propinas - t.propinasCaja - t.devueltoOtros]]
    .map(([k, v]) => el('div', {class: k[0] === '=' ? 'suma' : null}, el('dt', {}, k), el('dd', {}, lempiras(v)))));
  const monto = el('input', {type: 'number', min: 0, step: '0.01', max: 999999, required: true, inputmode: 'decimal'});
  const dif = el('output', {class: 'cambio', 'aria-live': 'polite'});
  const cerrado = t.arqueo !== null;
  monto.addEventListener('input', () => {
    const c = centavos(monto);
    dif.classList.toggle('mal', !cerrado && !Number.isNaN(c) && c !== t.efectivo);
    dif.textContent = cerrado || Number.isNaN(c) ? '' : c === t.efectivo ? 'La caja cuadra.' : (c < t.efectivo ? 'Faltan ' : 'Sobran ') + lempiras(Math.abs(c - t.efectivo));
  });
  const form = el('form', {class: 'tarjeta formulario', onsubmit: e => {
    e.preventDefault();
    intentar({tipo: cerrado ? 'abrir' : 'cerrar', monto: centavos(monto)}, cerrado ? 'Caja abierta.' : 'Caja cerrada. El resultado quedó guardado abajo.');
  }}, el('h2', {}, cerrado ? 'Abrir la caja de nuevo' : 'Cerrar la caja'),
    campo(cerrado ? 'Efectivo con que abres' : 'Cuenta los billetes y escribe cuánto hay', monto), dif,
    el('button', {type: 'submit', class: 'principal'}, cerrado ? 'Abrir caja' : 'Cerrar caja'));
  const historial = negocio.estado.turnos.map((x, i) => x.arqueo && [String(i + 1), fecha(x.arqueo.hora), lempiras(x.efectivo), lempiras(x.arqueo.contado),
    x.arqueo.diferencia ? (x.arqueo.diferencia < 0 ? 'Faltó ' : 'Sobró ') + lempiras(Math.abs(x.arqueo.diferencia)) : 'Cuadró']).filter(Boolean).reverse();
  return [el('div', {class: 'dos'}, el('section', {class: 'tarjeta'}, el('h2', {}, 'Cuadre del turno ' + negocio.estado.turnos.length), cuadre), form),
    el('h2', {}, 'Cierres anteriores'), tabla(['Turno', 'Cerrado', 'Esperado', 'Contado', 'Resultado'], historial, 'Todavía no has cerrado ninguna caja.')];
}

/* ---------- Resumen ---------- */
function resumen() {
  const t = negocio.turno;
  const ventas = t.contado + t.fiado + t.otros + t.anticiposUsados - t.devoluciones;
  const pendiente = negocio.estado.clientes.reduce((s, c) => s + c.saldo, 0);
  const pedir = [...vivos().filter(([p, i]) => !p.receta && hayPoco(i)).map(([p, i]) => [p.nombre, cantidad(negocio.hay(i), p.unidad)]), ...negocio.estado.insumos.filter(x => x.n <= x.minimo).map(x => [x.nombre, deInsumo(x)])];
  return [el('div', {class: 'datos'}, dato('Vendido en este turno', lempiras(ventas), t.ventas + (t.ventas === 1 ? ' venta' : ' ventas') + (t.devoluciones ? ' · ya restado ' + lempiras(t.devoluciones) + ' devuelto' : '')),
    dato('Te queda', lempiras(ventas - t.costo - t.mermas - t.gastos), 'Ya restados costo, mermas y ' + lempiras(t.gastos) + ' de gastos'),
    dato('En la gaveta', lempiras(t.efectivo)), dato('Te deben', lempiras(pendiente), 'Todos los turnos'), t.propinas ? dato('Propinas', lempiras(t.propinas), 'Son del personal: no cuentan como venta') : null),
    el('h2', {}, 'Qué pedir'), pedir.length ? el('ul', {class: 'pedir'}, pedir.map(([n, q]) => el('li', {}, n + ' — quedan ' + q))) : el('p', {class: 'vacio'}, 'Nada urgente.'),
    el('h2', {}, 'Ventas del turno'), grafica(t),
    el('h2', {}, 'Movimientos del turno'),
    tabla(['Hora', 'Tipo', 'Detalle', 'Importe', 'Documento'], [...t.movimientos].reverse().map(m => [fecha(m.hora), m.tipo, m.detalle, lempiras(m.total),
      m.venta ? boton('Ver factura', () => factura(m.venta), {'aria-label': 'Ver ' + numeroFactura(m.venta.numero)}) : m.nota ? boton('Ver nota', () => verNota(m.nota), {'aria-label': 'Ver ' + numeroNota(m.nota.numero)}) : '—']), 'Sin movimientos todavía.'),
    boton('Imprimir resumen', () => window.print())];
}

/* ---------- Gráfica ---------- */
function grafica(turno) {
  const ventas = turno.movimientos.filter(m => m.tipo === 'Venta' || m.tipo === 'Fiado').slice(-10);
  if (!ventas.length) return el('p', {class: 'vacio'}, 'Cobra una venta y aparecerá aquí.');
  const mayor = Math.max(...ventas.map(v => v.total));
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 500 130');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Últimas ventas: ' + ventas.map(v => lempiras(v.total)).join(', '));
  ventas.forEach((v, i) => {
    const alto = Math.max(6, Math.round(v.total / mayor * 120));
    const barra = document.createElementNS(ns, 'rect');
    for (const [k, x] of Object.entries({x: 8 + i * 49, y: 128 - alto, width: 34, height: alto, rx: 8, class: v.tipo === 'Fiado' ? 'fiada' : ''})) barra.setAttribute(k, x);
    svg.append(barra);
  });
  return el('figure', {class: 'tarjeta barras'}, svg, el('figcaption', {}, 'Últimas ' + ventas.length + ' ventas · oro: al fiado'));
}

/* ---------- Armazón ---------- */
const pantallas = {vender, mesas, ordenes, apartados, vencimientos, insumos, ventas, cotizaciones, inventario, compras, gastos, fiado, caja, fiscal: facturacion, resumen};
const MANUAL = {cafeteria: 'cafeterias', pulperia: 'pulperias', ferreteria: 'ferreterias', comedor: 'comedores', farmacia: 'farmacias', taller: 'talleres', boutique: 'boutiques', autoimpresor: 'autoimpresor'};
function guia() {
  const h = negocio.estado.hechos;
  const pasos = esAutoimpresor() ? [negocio.rubro.propio, ['cliente', 'Guarda un cliente con su RTN', 'fiado'], ['cotizacion', 'Haz una cotización', 'vender'], ['venta', 'Haz una factura', 'vender'], ['anulada', 'Anula una y corrígela', 'ventas'], ['rango', 'Pide el siguiente rango', 'fiscal']]
    : [['venta', 'Cobra una venta', 'vender'], negocio.rubro.propio, ['fiado', 'Vende algo al fiado', 'vender'], ['abono', 'Recibe un abono', 'fiado'], ['compra', 'Compra mercadería', 'compras'], ['cierre', 'Cierra la caja', 'caja']];
  const listos = pasos.filter(p => h[p[0]]).length;
  return el('details', {class: 'guia', open: guiaAbierta, ontoggle: e => { guiaAbierta = e.target.open; }},
    el('summary', {}, el('strong', {}, (esAutoimpresor() ? 'Ser autoimpresor' : 'Un día') + ' en ' + pasos.length + ' pasos'), ' · ' + listos + ' de ' + pasos.length),
    el('a', {class: 'manual', href: 'manual-' + MANUAL[negocio.id] + '.html', target: '_blank', rel: 'noopener'}, 'Ver el manual con imágenes'),
    el('ol', {}, pasos.map(([k, t, v]) => el('li', {class: h[k] ? 'hecho' : ''}, el('a', {href: '#' + v}, t), h[k] ? el('span', {class: 'solo-lector'}, ' (hecho)') : null))),
    listos === pasos.length ? el('p', {class: 'final'}, '¿Te serviría en tu negocio? ', el('a', {href: 'contacto.html'}, 'Cuéntanos qué le falta.')) : null);
}
/* En el teléfono se ven cuatro secciones y el resto queda en «Más». El número avisa lo pendiente. */
function menu(vista) {
  const pendientes = {cotizaciones: negocio.estado.cotizaciones.filter(c => !c.factura).length, mesas: abiertas('mesa').length, ordenes: abiertas('orden').length, apartados: abiertas('apartado').length, vencimientos: vencidos().length, insumos: negocio.estado.insumos.filter(x => x.n <= x.minimo).length};
  const a = negocio.autorizacion;
  const aviso = !a.vigente || a.dias <= 60 && !a.siguiente;
  const oculta = vistas.slice(4).find(v => v[0] === vista);
  return el('nav', {class: 'menu-app' + (menuAbierto ? ' abierto' : ''), 'aria-label': 'Secciones del sistema'},
    vistas.map(([v, t], i) => el('a', {href: '#' + v, class: i > 3 ? 'extra' : null, 'aria-current': v === vista ? 'page' : false}, t, pendientes[v] ? el('b', {class: 'globo'}, String(pendientes[v])) : v === 'fiscal' && aviso ? el('b', {class: 'globo', title: 'Pide atención'}, '!') : null)),
    boton((oculta ? oculta[1] : 'Más') + (menuAbierto ? ' ▴' : ' ▾'), () => { menuAbierto = !menuAbierto; pintar('mas'); }, {id: 'mas', class: 'mas' + (oculta ? ' activa' : ''), 'aria-expanded': String(menuAbierto)}));
}

function pintar(foco) {
  const activo = foco || document.activeElement?.id;
  const vista = vistaActual();
  const cerrado = negocio.turno.arqueo !== null;
  raiz.replaceChildren(
    el('header', {class: 'barra'},
      el('a', {href: 'index.html', class: 'marca'}, 'LEGACY'),
      el('p', {}, el('strong', {}, negocio.estado.emisor.nombre), el('span', {class: 'largo'}, ' · '), el('span', {}, esAutoimpresor() ? (negocio.autorizacion.vigente ? 'Quedan ' + negocio.autorizacion.quedan + ' facturas' : 'CAI vencido') : cerrado ? 'Caja cerrada' : 'Caja abierta')),
      boton([conSonido() ? '🔔' : '🔕', el('span', {class: 'largo'}, conSonido() ? ' Sonido' : ' Silencio')], () => {
        try { sessionStorage.setItem('legacy.sonido', conSonido() ? 'no' : 'si'); } catch { /* sin almacenamiento */ }
        campana();
        pintar('sonido');
      }, {id: 'sonido', 'aria-label': 'Sonido', 'aria-pressed': String(conSonido())}),
      boton([el('span', {class: 'largo'}, 'Cambiar rubro'), el('span', {class: 'corto'}, 'Rubros')], () => { location.href = 'demo.html'; }),
      boton([el('span', {class: 'largo'}, 'Empezar de cero'), el('span', {class: 'corto'}, 'Reiniciar')], () => {
        if (confirm('Se borran las ventas de práctica de este rubro. ¿Continuar?')) reiniciarDemo('Práctica reiniciada', 'Tienes otra hora completa.');
      })),
    el('p', {class: 'practica'}, 'Demo · ', el('span', {class: 'largo'}, 'se borra en '), el('b', {id: 'cuenta-atras'}, cronometro(restante())), ' · Datos inventados · SIN VALIDEZ FISCAL'),
    menu(vista),
    el('main', {id: 'contenido'},
      guia(),
      el('h1', {class: vista === 'vender' ? 'solo-lector' : null}, vistas.find(v => v[0] === vista)[1]),
      el('p', {class: 'aviso' + (mensaje?.error ? ' error' : ''), role: 'status'}, mensaje?.texto || negocio.aviso || ''),
      cerrado && vista !== 'caja' && vista !== 'resumen' ? el('p', {class: 'aviso error'}, 'La caja está cerrada. ', el('a', {href: '#caja'}, 'Abrirla')) : null,
      !negocio.autorizacion.vigente && vista !== 'fiscal' ? el('p', {class: 'aviso error'}, 'Tu CAI de práctica venció o se acabó: no puedes facturar. ', el('a', {href: '#fiscal'}, 'Pedir otro rango')) : null,
      pantallas[vista]()));
  if (activo) document.getElementById(activo)?.focus();
}

function elegir() {
  raiz.replaceChildren(
    el('header', {class: 'barra'}, el('a', {href: 'index.html', class: 'marca'}, 'LEGACY'), el('a', {href: 'index.html'}, 'Volver al sitio')),
    el('main', {id: 'contenido', class: 'elegir'},
      el('h1', {}, '¿Qué negocio quieres atender hoy?'),
      el('p', {}, 'Elige tu rubro y entra a una tienda con productos, precios en lempiras y todo listo. Sin registro. Se borra sola en 1 hora.'),
      el('a', {class: 'ser-autoimpresor', href: 'demo.html?rubro=autoimpresor'}, el('i', {'aria-hidden': 'true'}, '🧾'), el('div', {}, el('h2', {}, 'Practica ser autoimpresor'), el('p', {}, '¿Hoy llenas talonario? Aprende a facturar con sistema antes de que sea obligatorio.')), el('span', {}, 'Entrar →')),
      el('div', {class: 'rejilla'}, Object.entries(RUBROS).filter(x => !x[1].esAutoimpresor).map(([id, r]) => el('a', {class: 'tarjeta rubro', href: 'demo.html?rubro=' + id},
        el('img', {src: id + '.jpg', alt: '', width: 547, height: 303}), el('h2', {}, r.nombre), el('p', {}, r.resumen), el('span', {}, 'Entrar →'))),
        document.body.dataset.transporte === 'si' && el('a', {class: 'tarjeta rubro', href: 'transporte.html'},
          el('img', {src: 'transporte.jpg', alt: '', width: 547, height: 303}), el('h2', {}, 'Transporte'), el('p', {}, 'Viajes · Cotizaciones · Factura'), el('span', {}, 'Entrar →')))));
}

const pedido = new URLSearchParams(location.search).get('rubro');
if (Object.hasOwn(RUBROS, pedido)) {
  negocio = crearNegocio(pedido);
  if (esAutoimpresor()) {
    vistas = [['vender', 'Facturar'], ['ventas', 'Facturas'], ['fiado', 'Clientes'], ['inventario', 'Productos'], ['cotizaciones', 'Cotizaciones'], ['fiscal', 'Mi CAI']];
    /* El nombre que escribió en la página «Autoimpresor» ya sale en su factura. */
    try {
      const nombre = sessionStorage.getItem('legacy.negocio');
      if (nombre && !negocio.estado.hechos.emisor) negocio.registrar({tipo: 'emisor', nombre});
      sessionStorage.removeItem('legacy.negocio');
    } catch { /* sigue con el nombre de ejemplo */ }
  }
  const propia = {mesas: 'Mesas', ordenes: 'Órdenes', apartados: 'Apartados', vencimientos: 'Lotes', insumos: 'Insumos'}[negocio.rubro.propio[2]];
  if (propia) vistas.splice(1, 0, [negocio.rubro.propio[2], propia]);
  window.addEventListener('hashchange', () => { mensaje = null; menuAbierto = false; pintar(); });
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  if (!restante()) reiniciarDemo('Se cumplió la hora', 'La demo se borró y empezó de nuevo.');
  else pintar();
  setInterval(tic, 1000);
} else elegir();
