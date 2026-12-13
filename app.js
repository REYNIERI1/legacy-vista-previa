'use strict';
/* Interfaz del sistema de práctica. Todo el texto se inserta con textContent. */
const raiz = document.getElementById('app');
const vistas = [['vender', 'Vender'], ['ventas', 'Ventas'], ['inventario', 'Inventario'], ['compras', 'Compras'], ['gastos', 'Gastos'], ['fiado', 'Fiado'], ['caja', 'Caja'], ['resumen', 'Resumen']];
let negocio = null;
let carrito = new Map();
let rebaja = null;
let categoria = 'Todos';
let busqueda = '';
let reloj = null;
let mensaje = null;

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
/* Cuenta en pantalla: líneas con su precio, descuento en centavos y total. */
function cuentaActual() {
  const lineas = [...carrito].map(([i, n]) => negocio.linea(i, n));
  const subtotal = brutoDe(lineas);
  const pedido = !rebaja ? 0 : rebaja.tipo === '%' ? Math.round(subtotal * rebaja.valor / 100) : rebaja.valor;
  const descuento = pedido < subtotal ? pedido : 0;
  return {lineas, descuento, total: subtotal - descuento};
}
function vaciar() { carrito.clear(); rebaja = null; }
function sumar(i, n, foco) {
  const antes = carrito.get(i) || 0;
  const cantidad = Math.min(antes + n, negocio.estado.existencias[i]);
  cantidad > 0 ? carrito.set(i, cantidad) : carrito.delete(i);
  if (!carrito.size) rebaja = null;
  if (cantidad > antes) campana();
  mensaje = null;
  pintar(foco || (n > 0 ? 'p' + i : 't' + i));
  return cantidad > antes;
}
const sinTildes = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function vender() {
  const lista = productos();
  const tarjetas = lista.map(([nombre, precio, , , emoji, cat, , codigo, quitado], i) => {
    if (quitado) return null;
    const quedan = negocio.estado.existencias[i] - (carrito.get(i) || 0);
    const b = boton([
      el('i', {class: 'emoji tono' + (i % 6 + 1), 'aria-hidden': 'true'}, emoji),
      el('strong', {}, nombre), el('span', {}, lempiras(precio)),
      el('small', {class: quedan <= MINIMO ? 'poco' : ''}, quedan ? 'Quedan ' + quedan : 'Agotado')
    ], () => sumar(i, 1), {class: 'producto', id: 'p' + i, disabled: !quedan || negocio.turno.arqueo !== null});
    b.dataset.nombre = sinTildes(nombre) + ' ' + codigo;
    b.dataset.cat = cat;
    return b;
  }).filter(Boolean);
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
  const chips = el('div', {class: 'chips', role: 'group', 'aria-label': 'Categorías'}, ['Todos', ...new Set(lista.filter(p => !p[8]).map(p => p[5]))].map((c, i) =>
    boton(c, () => { categoria = c; pintar('cat' + i); }, {id: 'cat' + i, 'aria-pressed': String(c === categoria)})));
  filtrar();

  const actual = cuentaActual();
  const total = actual.total;
  const d = desglose(actual.lineas, actual.descuento);
  const lineas = actual.lineas.map(({i, n, nombre, precio}) => el('li', {},
    el('span', {}, nombre),
    el('span', {class: 'paso'},
      boton('−', () => sumar(i, -1), {id: 't' + i, 'aria-label': 'Quitar uno de ' + nombre}),
      el('b', {}, String(n)),
      boton('+', () => sumar(i, 1), {'aria-label': 'Agregar otro ' + nombre, disabled: n >= negocio.estado.existencias[i]})),
    el('strong', {}, lempiras(precio * n))));
  const cerrada = negocio.turno.arqueo !== null;
  const esperas = negocio.estado.esperas;
  const cuenta = el('aside', {class: 'cuenta', 'aria-label': 'Cuenta actual'},
    el('h2', {}, 'Venta en proceso'),
    el('p', {class: 'num'}, numeroFactura(negocio.estado.factura + 1)),
    esperas.length ? el('div', {class: 'esperas', role: 'group', 'aria-label': 'Cuentas en espera'}, el('span', {}, 'En espera'), esperas.map(x =>
      boton('⏸ ' + x.nombre, () => retomar(x), {title: 'Seguir con esta cuenta'}))) : null,
    lineas.length ? el('ul', {}, lineas) : el('p', {class: 'vacio'}, 'Toca un producto para agregarlo.'),
    total ? el('div', {class: 'acciones-cuenta'}, boton(d.descuento ? 'Cambiar descuento' : 'Descuento', descontar, {id: 'descuento'}), boton('En espera', dejarEnEspera, {id: 'espera'}), boton('Cotizar', cotizar, {id: 'cotizar'})) : null,
    el('dl', {class: 'impuestos'}, [...(d.descuento ? [['Subtotal', d.subtotal], ['Descuento' + (rebaja.tipo === '%' ? ' ' + rebaja.valor + ' %' : ''), -d.descuento]] : []), ['Exento', d.exento], ['Gravado 15 %', d.gravado], ['ISV 15 %', d.isv]].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, lempiras(v))))),
    el('p', {class: 'total'}, el('span', {}, 'Total'), el('strong', {id: 'total'}, lempiras(total))),
    boton(total ? 'Cobrar ' + lempiras(total) : 'Cobrar', () => cobrar(), {class: 'principal grande', id: 'cobrar', disabled: !total || cerrada}),
    total ? boton('Vaciar cuenta', () => { vaciar(); pintar(); }, {class: 'suave'}) : null);
  const piezas = [...carrito.values()].reduce((s, n) => s + n, 0);
  const atajo = total ? boton('Cobrar ' + piezas + (piezas === 1 ? ' producto · ' : ' productos · ') + lempiras(total), () => cobrar(), {class: 'principal atajo', disabled: cerrada}) : null;
  return el('div', {class: 'venta'}, el('div', {}, buscar, chips, el('div', {class: 'productos'}, tarjetas), sinResultados), cuenta, atajo);
}

/* El lector de códigos escribe los números y manda Enter, igual que un teclado. */
function leerCodigo(texto) {
  const t = sinTildes(texto.trim());
  if (!t) return;
  const vivos = productos().map((p, i) => [p, i]).filter(([p]) => !p[8]);
  const iguales = vivos.filter(([p]) => p[7] && sinTildes(p[7]) === t);
  const parecidos = iguales.length ? iguales : vivos.filter(([p]) => sinTildes(p[0]).includes(t));
  if (parecidos.length > 1) return;
  if (!parecidos.length) avisar('No encontrado', 'Ningún producto con «' + texto.trim().slice(0, 30) + '». Agrégalo en Inventario.', 'ojo');
  else if (negocio.turno.arqueo !== null) avisar('Caja cerrada', 'Ábrela en la sección Caja para vender.', 'ojo');
  else {
    const [p, i] = parecidos[0];
    busqueda = '';
    if (!sumar(i, 1, 'buscar')) avisar('No hay más', 'Solo tienes ' + negocio.estado.existencias[i] + ' de ' + p[0] + '.', 'ojo');
    return;
  }
  document.getElementById('buscar')?.select();
}
document.addEventListener('keydown', e => {
  if (!negocio || vistaActual() !== 'vender' || e.ctrlKey || e.altKey || e.metaKey || !/^[\p{L}\p{N}]$/u.test(e.key)) return;
  if (document.querySelector('dialog[open]') || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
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
  negocio.registrar({tipo: 'espera', nombre, lineas: [...carrito], rebaja});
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
  for (const [i, n] of x.lineas) {
    const hay = productos()[i][8] ? 0 : Math.min(n, negocio.estado.existencias[i]);
    if (hay < n) falto = true;
    if (hay) carrito.set(i, hay);
  }
  rebaja = carrito.size ? x.rebaja : null;
  pintar();
  if (falto) avisar('Revisa la cuenta', 'Mientras esperaba se vendió parte de esos productos.', 'ojo');
}
/* Selector de cliente con alta ahí mismo. */
function pedirCliente() {
  const quien = el('select', {id: 'quien'});
  const nombre = el('input', {type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Nombre inventado', 'aria-label': 'Nombre del cliente nuevo'});
  const error = el('small', {class: 'mal', role: 'alert'});
  const llenar = valor => {
    quien.replaceChildren(el('option', {value: ''}, 'Consumidor final'), ...negocio.estado.clientes.map((c, i) => el('option', {value: i}, c.nombre)), el('option', {value: '+'}, '+ Cliente nuevo'));
    quien.value = valor;
  };
  const agregar = () => {
    try { negocio.registrar({tipo: 'cliente', nombre: nombre.value}); }
    catch (e) { error.textContent = e.message; return; }
    nombre.value = error.textContent = '';
    llenar(String(negocio.estado.clientes.length - 1));
    quien.dispatchEvent(new Event('change'));
  };
  const nuevo = el('div', {class: 'en-linea', hidden: true}, nombre, boton('Agregar', agregar));
  nombre.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } });
  quien.addEventListener('change', () => { error.textContent = ''; nuevo.hidden = quien.value !== '+'; if (!nuevo.hidden) nombre.focus(); });
  llenar('');
  return {quien, llenar, caja: el('div', {}, campo('Cliente', quien), nuevo, error), indice: () => quien.value === '' || quien.value === '+' ? null : Number(quien.value)};
}
function cotizar() {
  const actual = cuentaActual();
  const cliente = pedirCliente();
  preguntar('Cotización', [el('p', {class: 'ayuda'}, 'Das el precio por escrito y no baja la existencia. Cuando acepte, la vendes desde Ventas con ese mismo precio.'), cliente.caja,
    el('p', {class: 'apagar'}, el('span', {}, 'Total cotizado'), el('strong', {}, lempiras(actual.total)))], 'Guardar cotización', () => {
    negocio.registrar({tipo: 'cotizacion', lineas: [...carrito], descuento: actual.descuento, cliente: cliente.indice()});
    vaciar();
  }, {listo: () => verCotizacion(negocio.estado.cotizaciones.at(-1))});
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
function cobrar(cotizacion) {
  const {lineas, descuento, total} = cotizacion || cuentaActual();
  if (!total) return;
  let pago = 'efectivo';
  const recibido = el('input', {type: 'number', min: 0, step: '0.01', max: 9999999, inputmode: 'decimal', id: 'recibido', placeholder: '0.00'});
  const referencia = el('input', {type: 'text', maxlength: 30, autocomplete: 'off', placeholder: 'Opcional, inventada'});
  const parte = dinero(null, {id: 'parte'});
  const resto = el('select', {}, el('option', {value: 'tarjeta'}, 'Tarjeta'), el('option', {value: 'transferencia'}, 'Transferencia'));
  const cliente = pedirCliente();
  if (cotizacion && cotizacion.clienteI !== null) cliente.llenar(String(cotizacion.clienteI));
  const estado = el('p', {class: 'estado', 'aria-live': 'polite'});
  const extra = el('div', {class: 'extra'});
  const confirmar = boton('', () => {
    const evento = {tipo: 'venta', pago, cliente: cliente.indice(), recibido: centavos(recibido), referencia: referencia.value, efectivo: centavos(parte), resto: resto.value,
      ...(cotizacion ? {cotizacion: cotizacion.numero} : {lineas: lineas.map(l => [l.i, l.n]), descuento})};
    try { negocio.registrar(evento); }
    catch (e) { estado.textContent = e.message; estado.classList.add('falta-dato'); return; }
    if (!cotizacion) vaciar();
    mensaje = null;
    d.close();
    pintar();
    const venta = negocio.turno.movimientos.at(-1).venta;
    avisar('¡Venta completada!', numeroFactura(venta.numero) + ' · ' + lempiras(venta.total));
    lineas.forEach(({i, nombre}) => {
      if (negocio.estado.existencias[i] <= MINIMO) avisar('Hay que pedir', nombre + ': quedan ' + negocio.estado.existencias[i], 'ojo');
    });
    factura(venta);
  }, {class: 'principal grande'});
  const validar = () => {
    let falta = '';
    if (pago === 'efectivo') {
      const r = centavos(recibido);
      if (Number.isNaN(r)) falta = 'Escribe o toca con cuánto paga';
      else if (r < total) falta = 'Faltan ' + lempiras(total - r);
      estado.textContent = falta || 'Cambio ' + lempiras(r - total);
    } else if (pago === 'mixto') {
      const r = centavos(parte);
      if (!(r > 0)) falta = 'Escribe cuánto da en efectivo';
      else if (r >= total) falta = 'Tiene que ser menos de ' + lempiras(total);
      estado.textContent = falta || 'Quedan ' + lempiras(total - r) + (resto.value === 'tarjeta' ? ' para cobrar con tarjeta' : ' por transferencia');
    } else if (pago === 'fiado') {
      if (cliente.indice() === null) falta = 'Elige a quién le fías';
      estado.textContent = falta || 'Queda debiendo ' + lempiras(total);
    } else estado.textContent = pago === 'tarjeta' ? 'Cobra en el datáfono y confirma' : 'Verifica la transferencia y confirma';
    estado.classList.toggle('falta-dato', Boolean(falta));
    confirmar.disabled = Boolean(falta);
    confirmar.textContent = (pago === 'fiado' ? 'Anotar al fiado ' : 'Cobrar ') + lempiras(total);
  };
  const rapidos = () => el('div', {class: 'rapidos'}, [...new Set([total, Math.ceil(total / 10000) * 10000, 50000, 100000])].filter(v => v >= total).slice(0, 4).map((v, i) =>
    boton(i === 0 ? 'Exacto' : lempiras(v).replace('.00', ''), () => { recibido.value = (v / 100).toFixed(2); validar(); })));
  const elegirPago = v => {
    pago = v;
    metodos.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    extra.replaceChildren(...(v === 'efectivo' ? [campo('Monto recibido', recibido), rapidos()] : v === 'transferencia' || v === 'tarjeta' ? [campo('Referencia', referencia)] : v === 'mixto' ? [el('div', {class: 'pareja'}, campo('Parte en efectivo', parte), campo('El resto con', resto))] : []));
    validar();
  };
  const metodos = el('div', {class: 'metodos', role: 'group', 'aria-label': 'Forma de pago'},
    [['efectivo', '💵', 'Efectivo'], ['tarjeta', '💳', 'Tarjeta'], ['transferencia', '🏦', 'Transfer.'], ['mixto', '🔀', 'Mixto'], ['fiado', '📒', 'Fiado']].map(([v, icono, t]) => {
      const b = boton([el('i', {'aria-hidden': 'true'}, icono), t], () => elegirPago(v));
      b.dataset.v = v;
      return b;
    }));
  recibido.addEventListener('input', validar);
  parte.addEventListener('input', validar);
  resto.addEventListener('change', validar);
  cliente.quien.addEventListener('change', validar);
  const d = ventana('Cobrar',
    el('div', {class: 'cobro'},
      el('div', {},
        el('p', {class: 'apagar'}, el('span', {}, 'Total a pagar'), el('strong', {}, lempiras(total))),
        metodos, cliente.caja, extra, estado),
      el('div', {class: 'resumen-venta'}, el('h3', {}, 'Resumen'),
        el('ul', {}, lineas.map(l => el('li', {}, el('span', {}, l.n + ' × ' + l.nombre), el('strong', {}, lempiras(l.precio * l.n)))),
          descuento ? el('li', {}, el('span', {}, 'Descuento'), el('strong', {}, lempiras(-descuento))) : null),
        el('p', {class: 'total'}, el('span', {}, 'Total'), el('strong', {}, lempiras(total))))),
    el('footer', {}, boton('Cancelar', () => d.close()), confirmar));
  elegirPago('efectivo');
}

/* ---------- Factura de práctica ---------- */
const PAGOS = {efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', fiado: 'Fiado', mixto: 'Mixto'};
const fila = (k, v, clase) => el('div', {class: clase || ''}, el('dt', {}, k), el('dd', {}, v));
function papel(sello, datos, doc, sumas, despedida) {
  const d = desglose(doc.lineas, doc.descuento);
  return el('article', {class: 'recibo'},
    el('h3', {}, negocio.rubro.negocio),
    el('p', {class: 'centrado'}, 'Honduras · Negocio inventado'),
    el('p', {class: 'sello-recibo'}, sello),
    el('dl', {}, datos[0], fila('Fecha', new Date(doc.hora).toLocaleString('es-HN', {dateStyle: 'medium', timeStyle: 'short'})), datos.slice(1)),
    el('table', {},
      el('thead', {}, el('tr', {}, ['Cant.', 'Descripción', 'Precio', 'Importe'].map(t => el('th', {scope: 'col'}, t)))),
      el('tbody', {}, doc.lineas.map(l => el('tr', {}, el('td', {}, String(l.n)), el('td', {}, l.nombre + (l.isv ? '' : ' (E)')), el('td', {}, (l.precio / 100).toFixed(2)), el('td', {}, (l.precio * l.n / 100).toFixed(2)))))),
    el('dl', {class: 'sumas'}, d.descuento ? [fila('Subtotal', lempiras(d.subtotal)), fila('Descuento', lempiras(-d.descuento))] : null,
      fila('Importe exento', lempiras(d.exento)), fila('Importe gravado 15 %', lempiras(d.gravado)), fila('ISV 15 %', lempiras(d.isv)),
      fila('TOTAL', lempiras(d.total), 'gran'), sumas.filter(Boolean)),
    el('p', {class: 'centrado'}, '(E) exento · Los precios incluyen ISV'),
    el('p', {class: 'centrado'}, despedida));
}
const pagado = v => v.pago === 'fiado' ? [fila('Saldo al fiado', lempiras(v.total))]
  : v.pago === 'mixto' ? [fila('En efectivo', lempiras(v.efectivo)), fila('Con ' + v.resto, lempiras(v.total - v.efectivo))]
  : [fila('Recibido', lempiras(v.recibido)), v.pago === 'efectivo' && fila('Cambio', lempiras(v.recibido - v.total))];
const hoja = v => papel('FACTURA DE PRÁCTICA · SIN VALIDEZ FISCAL',
  [fila('Factura N.º', numeroFactura(v.numero)), fila('Atendió', 'Invitado demo'), fila('Cliente', v.cliente), fila('Pago', PAGOS[v.pago] + (v.referencia ? ' · Ref. ' + v.referencia : ''))], v,
  [...pagado(v), v.devuelto && fila('Ya devuelto', lempiras(v.devuelto))], '¡Gracias por su compra!');
const hojaNota = n => papel('NOTA DE CRÉDITO DE PRÁCTICA · SIN VALIDEZ FISCAL',
  [fila('Nota N.º', numeroNota(n.numero)), fila('Por la factura', numeroFactura(n.factura)), fila('Cliente', n.cliente), fila('Producto', n.danado ? 'Dañado: no vuelve al inventario' : 'Vuelve al inventario')], n,
  [n.efectivo && fila('Devuelto en efectivo', lempiras(n.efectivo)), n.otros && fila('Devuelto por tarjeta o banco', lempiras(n.otros)), n.deuda && fila('Rebajado del fiado', lempiras(n.deuda))], 'Guarda esta nota con la factura.');
const hojaCotizacion = c => papel('COTIZACIÓN DE PRÁCTICA · NO ES FACTURA',
  [fila('Cotización N.º', numeroCotizacion(c.numero)), fila('Cliente', c.cliente), fila('Vale hasta', new Date(c.hora + 15 * 864e5).toLocaleDateString('es-HN', {dateStyle: 'medium'}))], c, [], 'Precios sujetos a existencia.');
function documento(titulo, crear, [texto, accion, extra]) {
  const d = ventana(titulo, crear(), el('footer', {}, boton('Imprimir', () => {
    const copia = el('div', {id: 'impresion'}, crear());
    document.body.append(copia);
    window.addEventListener('afterprint', () => copia.remove(), {once: true});
    window.print();
  }), boton(texto, () => { d.close(); accion(); }, {class: 'principal', ...extra})));
}
const factura = v => documento('Factura ' + numeroFactura(v.numero), () => hoja(v), ['Nueva venta', () => { location.hash = 'vender'; }]);
const verNota = n => documento('Nota ' + numeroNota(n.numero), () => hojaNota(n), ['Listo', () => {}]);
const verCotizacion = c => documento('Cotización ' + numeroCotizacion(c.numero), () => hojaCotizacion(c),
  c.factura ? ['Listo', () => {}] : ['Vender', () => venderCotizacion(c), {disabled: negocio.turno.arqueo !== null}]);
function venderCotizacion(c) {
  const corto = c.lineas.find(l => l.n > negocio.estado.existencias[l.i]);
  if (corto) avisar('No alcanza', 'Solo quedan ' + negocio.estado.existencias[corto.i] + ' de ' + corto.nombre + '. Compra más para vender esta cotización.', 'ojo');
  else cobrar(c);
}

/* ---------- Ventas y devoluciones ---------- */
function ventas() {
  const cerrada = negocio.turno.arqueo !== null;
  const acciones = (numero, ver, otra) => el('span', {class: 'botones'}, boton('Ver', ver, {'aria-label': 'Ver ' + numero}), otra ? boton(otra[0], otra[1], {disabled: cerrada, 'aria-label': otra[0] + ' ' + numero}) : null);
  const marca = (texto, alerta) => el('span', {class: 'etiqueta' + (alerta ? ' alerta' : '')}, texto);
  const facturas = [...negocio.estado.ventas].reverse().map(v => [numeroFactura(v.numero), fecha(v.hora), v.cliente, PAGOS[v.pago], lempiras(v.total),
    v.devuelto ? marca('Devuelto ' + lempiras(v.devuelto), true) : marca('Completa'),
    acciones(numeroFactura(v.numero), () => factura(v), v.lineas.some((l, k) => v.devueltas[k] < l.n) && ['Devolver', () => devolver(v)])]);
  const cotizaciones = [...negocio.estado.cotizaciones].reverse().map(c => [numeroCotizacion(c.numero), fecha(c.hora), c.cliente, lempiras(c.total),
    c.factura ? marca('Vendida') : marca('Pendiente', true),
    acciones(numeroCotizacion(c.numero), () => verCotizacion(c), !c.factura && ['Vender', () => venderCotizacion(c)])]);
  const notas = [...negocio.estado.notas].reverse().map(n => [numeroNota(n.numero), fecha(n.hora), numeroFactura(n.factura), lempiras(n.total), acciones(numeroNota(n.numero), () => verNota(n))]);
  return [el('h2', {}, 'Facturas'), tabla(['Factura', 'Hora', 'Cliente', 'Pago', 'Total', 'Estado', ''], facturas, 'Cobra una venta y aparecerá aquí. Desde aquí se hacen las devoluciones.'),
    el('h2', {}, 'Cotizaciones'), tabla(['Cotización', 'Hora', 'Cliente', 'Total', 'Estado', ''], cotizaciones, 'En Vender, arma la cuenta y toca «Cotizar».'),
    ...(notas.length ? [el('h2', {}, 'Notas de crédito'), tabla(['Nota', 'Hora', 'Factura', 'Total', ''], notas)] : [])];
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
    const mover = x => { cuantos[k] = Math.max(0, Math.min(max, cuantos[k] + x)); n.textContent = cuantos[k]; mostrar(); };
    return el('li', {}, el('span', {}, l.nombre, el('small', {}, 'Se llevó ' + l.n + (v.devueltas[k] ? ' · ya devolvió ' + v.devueltas[k] : ''))),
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
  try { negocio.reiniciar(); inicioDemo(true); vaciar(); busqueda = ''; categoria = 'Todos'; mensaje = null; }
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
}

/* ---------- Inventario ---------- */
const EMOJIS = ['📦', '☕', '🥤', '🍞', '🍗', '🍎', '🥛', '🧂', '🍬', '🧼', '💊', '🩹', '🔩', '🔧', '🎨', '💡', '🔋', '🛞', '👕', '👗', '👟', '👜', '📱', '✂️', '🧸', '📚'];
function editarProducto(i) {
  const p = productos()[i];
  const texto = (valor, extra) => el('input', {type: 'text', autocomplete: 'off', value: valor ?? null, ...extra});
  const nombre = texto(p?.[0], {maxlength: 60, placeholder: 'Ej.: Café molido 1 lb'});
  const precio = dinero(p?.[1]);
  const costo = dinero(p?.[2]);
  const hay = el('input', {type: 'number', min: 0, max: 9999, step: 1, inputmode: 'numeric', value: 10});
  const categorias = [...new Set(productos().filter(x => !x[8]).map(x => x[5]))];
  const cat = texto(p?.[5] ?? categorias[0], {maxlength: 24, list: 'categorias'});
  const isv = el('select', {}, el('option', {value: '15'}, 'Paga ISV 15 %'), el('option', {value: '', selected: Boolean(p) && !p[6]}, 'Exento'));
  const codigo = texto(p?.[7], {maxlength: 30, placeholder: 'Pasa el lector o escríbelo', onkeydown: e => { if (e.key === 'Enter') e.preventDefault(); }});
  let emoji = p?.[4] || '📦';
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
    el('div', {class: 'pareja'}, p ? null : campo('Cuántos tienes', hay), campo('Categoría', cat), campo('Impuesto', isv)), campo('Código de barras', codigo), dibujos,
    el('datalist', {id: 'categorias'}, categorias.map(c => el('option', {value: c})))],
  p ? 'Guardar' : 'Agregar producto', () => {
    negocio.registrar({tipo: 'producto', i, nombre: nombre.value, precio: leerDinero(precio, 'Escribe el precio de venta.'), costo: leerDinero(costo, 'Escribe cuánto te cuesta.'),
      existencia: hay.value === '' ? null : hay.valueAsNumber, categoria: cat.value, isv: Boolean(isv.value), codigo: codigo.value, emoji});
    categoria = 'Todos';
    mensaje = {texto: p ? 'Producto actualizado.' : 'Producto agregado. Ya lo puedes vender.', error: false};
  }, p ? {otro: ['Quitar', () => {
    if (!confirm('¿Quitar ' + p[0] + '? Las ventas que ya hiciste no cambian.')) return false;
    try { negocio.registrar({tipo: 'quitar', i}); carrito.delete(i); categoria = 'Todos'; mensaje = {texto: p[0] + ' ya no aparece.', error: false}; }
    catch (e) { mensaje = {texto: e.message, error: true}; }
  }]} : {});
  if (!p) nombre.focus();
}
function inventario() {
  const filas = productos().map(([nombre, precio, costo, , emoji, , , codigo, quitado], i) => {
    if (quitado) return null;
    const n = negocio.estado.existencias[i];
    return [el('span', {class: 'nombre-producto'}, emoji + ' ' + nombre, el('small', {}, codigo ? 'Código ' + codigo : 'Sin código')), String(n), n <= MINIMO ? el('span', {class: 'etiqueta alerta'}, 'Pedir') : el('span', {class: 'etiqueta'}, 'Bien'),
      lempiras(costo), lempiras(precio),
      el('span', {class: 'botones'}, boton('Editar', () => editarProducto(i), {'aria-label': 'Editar ' + nombre}),
        boton('Dar de baja 1', () => intentar({tipo: 'merma', lineas: [[i, 1]]}, 'Merma registrada: 1 ' + nombre + '.'),
          {disabled: !n || negocio.turno.arqueo !== null, 'aria-label': 'Dar de baja 1 ' + nombre + ' por daño o vencimiento'}))];
  }).filter(Boolean);
  return [el('div', {class: 'cabeza'}, el('p', {class: 'ayuda'}, '«Pedir» aparece cuando quedan ' + MINIMO + ' o menos. «Dar de baja» es para producto dañado o vencido.'),
    boton('+ Producto nuevo', () => editarProducto(), {class: 'principal', id: 'producto-nuevo'})),
    tabla(['Producto', 'Quedan', 'Estado', 'Costo', 'Precio', ''], filas)];
}

/* ---------- Compras ---------- */
function compras() {
  const prov = opciones(negocio.estado.proveedores);
  const prod = el('select', {}, productos().map(([n, , c, , , , , , quitado], i) => quitado ? null : el('option', {value: i}, n + ' — quedan ' + negocio.estado.existencias[i] + ' · costo ' + lempiras(c))));
  const cant = el('input', {type: 'number', min: 1, max: 999, step: 1, value: 6, required: true, inputmode: 'numeric'});
  const total = el('output', {class: 'cambio', 'aria-live': 'polite'});
  const calcular = () => { total.textContent = cant.validity.valid ? 'Vas a pagar ' + lempiras(productos()[prod.value][2] * cant.valueAsNumber) : 'Cantidad de 1 a 999.'; };
  cant.addEventListener('input', calcular); prod.addEventListener('change', calcular); calcular();
  const form = el('form', {class: 'tarjeta formulario', onsubmit: e => {
    e.preventDefault();
    intentar({tipo: 'compra', proveedor: Number(prov.value), lineas: [[Number(prod.value), cant.valueAsNumber]]}, 'Compra registrada. Subió la existencia y bajó el efectivo.');
  }}, el('h2', {}, 'Comprar mercadería de contado'), campo('Proveedor', prov), campo('Producto', prod), campo('Cantidad', cant), total,
    el('button', {type: 'submit', class: 'principal', disabled: negocio.turno.arqueo !== null}, 'Registrar compra'));
  return form;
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

/* ---------- Fiado ---------- */
function fiado() {
  const clientes = negocio.estado.clientes.map((c, i) => {
    const monto = el('input', {type: 'number', min: '0.01', step: '0.01', max: (c.saldo / 100).toFixed(2), inputmode: 'decimal', 'aria-label': 'Cuánto abona ' + c.nombre, placeholder: 'Monto', disabled: !c.saldo});
    return el('article', {class: 'tarjeta deudor'},
      el('h2', {}, c.nombre), el('p', {class: 'saldo'}, c.saldo ? 'Debe ' + lempiras(c.saldo) : 'No debe nada'),
      el('form', {onsubmit: e => { e.preventDefault(); intentar({tipo: 'abono', cliente: i, monto: centavos(monto)}, 'Abono recibido de ' + c.nombre + '.'); }},
        monto, el('button', {type: 'submit', disabled: !c.saldo || negocio.turno.arqueo !== null}, 'Recibir abono')));
  });
  const nombre = el('input', {type: 'text', maxlength: 40, required: true, autocomplete: 'off'});
  return [el('p', {class: 'ayuda'}, 'Lo que vendes al fiado queda aquí hasta que te paguen. Usa nombres inventados.'),
    el('div', {class: 'rejilla'}, clientes),
    el('form', {class: 'tarjeta formulario', onsubmit: e => { e.preventDefault(); intentar({tipo: 'cliente', nombre: nombre.value}, 'Cliente agregado.'); }},
      campo('Nuevo cliente (ficticio)', nombre), el('button', {type: 'submit', disabled: negocio.turno.arqueo !== null}, 'Agregar'))];
}

/* ---------- Caja ---------- */
function caja() {
  const t = negocio.turno;
  const cuadre = el('dl', {class: 'cuadre'}, [['Con lo que abriste', t.fondo], ['+ Ventas en efectivo', t.contado], ['+ Abonos de fiado', t.abonos], ['− Compras pagadas', t.compras], ...(t.gastosCaja ? [['− Gastos de la caja', t.gastosCaja]] : []), ...(t.devueltoCaja ? [['− Devoluciones en efectivo', t.devueltoCaja]] : []),
    ['= Debe haber en la gaveta', t.efectivo], ['Aparte: tarjeta y transferencia', t.otros - t.devueltoOtros]]
    .map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, lempiras(v)))));
  const monto = el('input', {type: 'number', min: 0, step: '0.01', max: 999999, required: true, inputmode: 'decimal'});
  const dif = el('output', {class: 'cambio', 'aria-live': 'polite'});
  const cerrado = t.arqueo !== null;
  monto.addEventListener('input', () => {
    const c = centavos(monto);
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
  const ventas = t.contado + t.fiado + t.otros - t.devoluciones;
  const pendiente = negocio.estado.clientes.reduce((s, c) => s + c.saldo, 0);
  const pedir = productos().map((p, i) => [p[0], negocio.estado.existencias[i], p[8]]).filter(p => !p[2] && p[1] <= MINIMO);
  return [el('div', {class: 'datos'}, dato('Vendido en este turno', lempiras(ventas), t.ventas + (t.ventas === 1 ? ' venta' : ' ventas') + (t.devoluciones ? ' · ya restado ' + lempiras(t.devoluciones) + ' devuelto' : '')),
    dato('Te queda', lempiras(ventas - t.costo - t.mermas - t.gastos), 'Ya restados costo, mermas y ' + lempiras(t.gastos) + ' de gastos'),
    dato('En la gaveta', lempiras(t.efectivo)), dato('Te deben', lempiras(pendiente), 'Todos los turnos')),
    el('h2', {}, 'Qué pedir'), pedir.length ? el('ul', {class: 'pedir'}, pedir.map(([n, q]) => el('li', {}, n + ' — quedan ' + q))) : el('p', {class: 'vacio'}, 'Nada urgente.'),
    el('h2', {}, 'Ventas del turno'), grafica(t),
    el('h2', {}, 'Movimientos del turno'),
    tabla(['Hora', 'Tipo', 'Detalle', 'Importe', 'Documento'], [...t.movimientos].reverse().map(m => [fecha(m.hora), m.tipo, m.detalle, lempiras(m.total),
      m.venta ? boton('Ver ' + numeroFactura(m.venta.numero), () => factura(m.venta)) : m.nota ? boton('Ver ' + numeroNota(m.nota.numero), () => verNota(m.nota)) : '—']), 'Sin movimientos todavía.'),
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
const pantallas = {vender, ventas, inventario, compras, gastos, fiado, caja, resumen};
function guia() {
  const h = negocio.estado.hechos;
  const pasos = [['venta', 'Cobra una venta', 'vender'], ['fiado', 'Vende algo al fiado', 'vender'], ['abono', 'Recibe un abono', 'fiado'], ['compra', 'Compra mercadería', 'compras'], ['cierre', 'Cierra la caja', 'caja']];
  const listos = pasos.filter(p => h[p[0]]).length;
  return el('section', {class: 'guia', 'aria-label': 'Recorrido sugerido'},
    el('p', {}, el('strong', {}, 'Un día en 5 pasos'), ' · ' + listos + ' de 5'),
    el('ol', {}, pasos.map(([k, t, v]) => el('li', {class: h[k] ? 'hecho' : ''}, el('a', {href: '#' + v}, t), h[k] ? el('span', {class: 'solo-lector'}, ' (hecho)') : null))),
    listos === 5 ? el('p', {class: 'final'}, '¿Te serviría en tu negocio? ', el('a', {href: 'contacto.html'}, 'Cuéntanos qué le falta.')) : null);
}

function pintar(foco) {
  const activo = foco || document.activeElement?.id;
  const vista = vistaActual();
  const cerrado = negocio.turno.arqueo !== null;
  raiz.replaceChildren(
    el('header', {class: 'barra'},
      el('a', {href: 'index.html', class: 'marca'}, 'LEGACY'),
      el('p', {}, el('strong', {}, negocio.rubro.negocio), el('span', {}, cerrado ? ' · Caja cerrada' : ' · Caja abierta')),
      boton(conSonido() ? '🔔 Sonido' : '🔕 Silencio', () => {
        try { sessionStorage.setItem('legacy.sonido', conSonido() ? 'no' : 'si'); } catch { /* sin almacenamiento */ }
        campana();
        pintar('sonido');
      }, {id: 'sonido', 'aria-pressed': String(conSonido())}),
      boton('Cambiar rubro', () => { location.href = 'demo.html'; }),
      boton('Empezar de cero', () => {
        if (confirm('Se borran las ventas de práctica de este rubro. ¿Continuar?')) reiniciarDemo('Práctica reiniciada', 'Tienes otra hora completa.');
      })),
    el('p', {class: 'practica'}, 'Demo · se borra en ', el('b', {id: 'cuenta-atras'}, cronometro(restante())), ' · Datos inventados · SIN VALIDEZ FISCAL'),
    el('nav', {class: 'menu-app', 'aria-label': 'Secciones del sistema'}, vistas.map(([v, t]) => el('a', {href: '#' + v, 'aria-current': v === vista ? 'page' : false}, t))),
    el('main', {id: 'contenido'},
      guia(),
      el('h1', {}, vistas.find(v => v[0] === vista)[1]),
      el('p', {class: 'aviso' + (mensaje?.error ? ' error' : ''), role: 'status'}, mensaje?.texto || negocio.aviso || ''),
      cerrado && vista !== 'caja' && vista !== 'resumen' ? el('p', {class: 'aviso error'}, 'La caja está cerrada. ', el('a', {href: '#caja'}, 'Abrirla')) : null,
      pantallas[vista]()));
  if (activo) document.getElementById(activo)?.focus();
}

function elegir() {
  raiz.replaceChildren(
    el('header', {class: 'barra'}, el('a', {href: 'index.html', class: 'marca'}, 'LEGACY'), el('a', {href: 'index.html'}, 'Volver al sitio')),
    el('main', {id: 'contenido', class: 'elegir'},
      el('h1', {}, '¿Qué negocio quieres atender hoy?'),
      el('p', {}, 'Elige tu rubro y entra a una tienda con productos, precios en lempiras y todo listo. Sin registro. Se borra sola en 1 hora.'),
      el('div', {class: 'rejilla'}, Object.entries(RUBROS).map(([id, r]) => el('a', {class: 'tarjeta rubro', href: 'demo.html?rubro=' + id},
        el('img', {src: id + '.jpg', alt: '', width: 547, height: 303}), el('h2', {}, r.nombre), el('p', {}, r.productos.slice(0, 3).map(p => p[0]).join(' · ')), el('span', {}, 'Entrar →'))),
        document.body.dataset.transporte === 'si' && el('a', {class: 'tarjeta rubro', href: 'transporte.html'},
          el('img', {src: 'transporte.jpg', alt: '', width: 547, height: 303}), el('h2', {}, 'Transporte'), el('p', {}, 'Viajes · Cotizaciones · Factura'), el('span', {}, 'Entrar →')))));
}

const pedido = new URLSearchParams(location.search).get('rubro');
if (Object.hasOwn(RUBROS, pedido)) {
  negocio = crearNegocio(pedido);
  window.addEventListener('hashchange', () => { mensaje = null; pintar(); });
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  if (!restante()) reiniciarDemo('Se cumplió la hora', 'La demo se borró y empezó de nuevo.');
  else { pintar(); avisar('Tu demo está lista', negocio.rubro.negocio + ' · productos ya cargados'); }
  setInterval(tic, 1000);
} else elegir();
