'use strict';
/* Interfaz del sistema de práctica. Todo el texto se inserta con textContent. */
const raiz = document.getElementById('app');
const vistas = [['vender', 'Vender'], ['inventario', 'Inventario'], ['compras', 'Compras'], ['fiado', 'Fiado'], ['caja', 'Caja'], ['resumen', 'Resumen']];
let negocio = null;
let carrito = new Map();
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
function totalCarrito() {
  return [...carrito].reduce((s, [i, n]) => s + negocio.rubro.productos[i][1] * n, 0);
}
function sumar(i, n) {
  const antes = carrito.get(i) || 0;
  const cantidad = Math.min(antes + n, negocio.estado.existencias[i]);
  cantidad > 0 ? carrito.set(i, cantidad) : carrito.delete(i);
  if (cantidad > antes) campana();
  mensaje = null;
  pintar(n > 0 ? 'p' + i : 't' + i);
}
const sinTildes = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function vender() {
  const lista = negocio.rubro.productos;
  const tarjetas = lista.map(([nombre, precio, , , emoji, cat], i) => {
    const quedan = negocio.estado.existencias[i] - (carrito.get(i) || 0);
    const b = boton([
      el('i', {class: 'emoji tono' + (i % 6 + 1), 'aria-hidden': 'true'}, emoji),
      el('strong', {}, nombre), el('span', {}, lempiras(precio)),
      el('small', {class: quedan <= MINIMO ? 'poco' : ''}, quedan ? 'Quedan ' + quedan : 'Agotado')
    ], () => sumar(i, 1), {class: 'producto', id: 'p' + i, disabled: !quedan || negocio.turno.arqueo !== null});
    b.dataset.nombre = sinTildes(nombre);
    b.dataset.cat = cat;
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
  const buscar = el('input', {type: 'search', id: 'buscar', class: 'buscador', placeholder: 'Buscar producto', 'aria-label': 'Buscar producto', value: busqueda,
    oninput: e => { busqueda = e.target.value; filtrar(); }});
  const chips = el('div', {class: 'chips', role: 'group', 'aria-label': 'Categorías'}, ['Todos', ...new Set(lista.map(p => p[5]))].map((c, i) =>
    boton(c, () => { categoria = c; pintar('cat' + i); }, {id: 'cat' + i, 'aria-pressed': String(c === categoria)})));
  filtrar();

  const total = totalCarrito();
  const d = desglose(negocio.rubro, [...carrito]);
  const lineas = [...carrito].map(([i, n]) => el('li', {},
    el('span', {}, lista[i][0]),
    el('span', {class: 'paso'},
      boton('−', () => sumar(i, -1), {id: 't' + i, 'aria-label': 'Quitar uno de ' + lista[i][0]}),
      el('b', {}, String(n)),
      boton('+', () => sumar(i, 1), {'aria-label': 'Agregar otro ' + lista[i][0], disabled: n >= negocio.estado.existencias[i]})),
    el('strong', {}, lempiras(lista[i][1] * n))));
  const cerrada = negocio.turno.arqueo !== null;
  const cuenta = el('aside', {class: 'cuenta', 'aria-label': 'Cuenta actual'},
    el('h2', {}, 'Venta en proceso'),
    el('p', {class: 'num'}, numeroFactura(negocio.estado.factura + 1)),
    lineas.length ? el('ul', {}, lineas) : el('p', {class: 'vacio'}, 'Toca un producto para agregarlo.'),
    el('dl', {class: 'impuestos'}, [['Exento', d.exento], ['Gravado 15 %', d.gravado], ['ISV 15 %', d.isv]].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, lempiras(v))))),
    el('p', {class: 'total'}, el('span', {}, 'Total'), el('strong', {id: 'total'}, lempiras(total))),
    boton(total ? 'Cobrar ' + lempiras(total) : 'Cobrar', cobrar, {class: 'principal grande', id: 'cobrar', disabled: !total || cerrada}),
    total ? boton('Vaciar cuenta', () => { carrito.clear(); pintar(); }, {class: 'suave'}) : null);
  const piezas = [...carrito.values()].reduce((s, n) => s + n, 0);
  const atajo = total ? boton('Cobrar ' + piezas + (piezas === 1 ? ' producto · ' : ' productos · ') + lempiras(total), cobrar, {class: 'principal atajo'}) : null;
  return el('div', {class: 'venta'}, el('div', {}, buscar, chips, el('div', {class: 'productos'}, tarjetas), sinResultados), cuenta, atajo);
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
function cobrar() {
  const lineas = [...carrito];
  const total = totalCarrito();
  if (!total) return;
  let pago = 'efectivo';
  const recibido = el('input', {type: 'number', min: 0, step: '0.01', max: 9999999, inputmode: 'decimal', id: 'recibido', placeholder: '0.00'});
  const referencia = el('input', {type: 'text', maxlength: 30, autocomplete: 'off', placeholder: 'Opcional, inventada'});
  const quien = el('select', {id: 'quien'}, el('option', {value: ''}, 'Consumidor final'), negocio.estado.clientes.map((c, i) => el('option', {value: i}, c.nombre)));
  const estado = el('p', {class: 'estado', 'aria-live': 'polite'});
  const extra = el('div', {class: 'extra'});
  const confirmar = boton('', () => {
    const evento = {tipo: 'venta', pago, lineas, cliente: quien.value === '' ? null : Number(quien.value), recibido: centavos(recibido), referencia: referencia.value};
    try { negocio.registrar(evento); }
    catch (e) { avisar('No se pudo cobrar', e.message, 'mal'); return; }
    carrito.clear();
    mensaje = null;
    d.close();
    pintar();
    const venta = negocio.turno.movimientos.at(-1).venta;
    avisar('¡Venta completada!', numeroFactura(venta.numero) + ' · ' + lempiras(venta.total));
    lineas.forEach(([i]) => {
      if (negocio.estado.existencias[i] <= MINIMO) avisar('Hay que pedir', negocio.rubro.productos[i][0] + ': quedan ' + negocio.estado.existencias[i], 'ojo');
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
    } else if (pago === 'fiado') {
      if (quien.value === '') falta = 'Elige a quién le fías';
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
    extra.replaceChildren(...(v === 'efectivo' ? [campo('Monto recibido', recibido), rapidos()] : v === 'transferencia' || v === 'tarjeta' ? [campo('Referencia', referencia)] : []));
    validar();
  };
  const metodos = el('div', {class: 'metodos', role: 'group', 'aria-label': 'Forma de pago'},
    [['efectivo', '💵', 'Efectivo'], ['tarjeta', '💳', 'Tarjeta'], ['transferencia', '🏦', 'Transferencia'], ['fiado', '📒', 'Fiado']].map(([v, icono, t]) => {
      const b = boton([el('i', {'aria-hidden': 'true'}, icono), t], () => elegirPago(v));
      b.dataset.v = v;
      return b;
    }));
  recibido.addEventListener('input', validar);
  quien.addEventListener('change', validar);
  const d = ventana('Cobrar',
    el('div', {class: 'cobro'},
      el('div', {},
        el('p', {class: 'apagar'}, el('span', {}, 'Total a pagar'), el('strong', {}, lempiras(total))),
        metodos, campo('Cliente', quien), extra, estado),
      el('div', {class: 'resumen-venta'}, el('h3', {}, 'Resumen'),
        el('ul', {}, lineas.map(([i, n]) => el('li', {}, el('span', {}, n + ' × ' + negocio.rubro.productos[i][0]), el('strong', {}, lempiras(negocio.rubro.productos[i][1] * n))))),
        el('p', {class: 'total'}, el('span', {}, 'Total'), el('strong', {}, lempiras(total))))),
    el('footer', {}, boton('Cancelar', () => d.close()), confirmar));
  elegirPago('efectivo');
}

/* ---------- Factura de práctica ---------- */
const PAGOS = {efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', fiado: 'Fiado'};
function hoja(venta) {
  const d = desglose(negocio.rubro, venta.lineas);
  const fila = (k, v, clase) => el('div', {class: clase || ''}, el('dt', {}, k), el('dd', {}, v));
  return el('article', {class: 'recibo'},
    el('h3', {}, negocio.rubro.negocio),
    el('p', {class: 'centrado'}, 'Honduras · Negocio inventado'),
    el('p', {class: 'sello-recibo'}, 'FACTURA DE PRÁCTICA · SIN VALIDEZ FISCAL'),
    el('dl', {}, fila('Factura N.º', numeroFactura(venta.numero)), fila('Fecha', new Date(venta.hora).toLocaleString('es-HN', {dateStyle: 'medium', timeStyle: 'short'})),
      fila('Atendió', 'Invitado demo'), fila('Cliente', venta.cliente), fila('Pago', PAGOS[venta.pago] + (venta.referencia ? ' · Ref. ' + venta.referencia : ''))),
    el('table', {},
      el('thead', {}, el('tr', {}, ['Cant.', 'Descripción', 'Precio', 'Importe'].map(t => el('th', {scope: 'col'}, t)))),
      el('tbody', {}, venta.lineas.map(([i, n]) => {
        const p = negocio.rubro.productos[i];
        return el('tr', {}, el('td', {}, String(n)), el('td', {}, p[0] + (p[6] ? '' : ' (E)')), el('td', {}, (p[1] / 100).toFixed(2)), el('td', {}, (p[1] * n / 100).toFixed(2)));
      }))),
    el('dl', {class: 'sumas'}, fila('Importe exento', lempiras(d.exento)), fila('Importe gravado 15 %', lempiras(d.gravado)), fila('ISV 15 %', lempiras(d.isv)),
      fila('TOTAL', lempiras(d.total), 'gran'),
      venta.pago === 'fiado' ? fila('Saldo al fiado', lempiras(venta.total)) : fila('Recibido', lempiras(venta.recibido)),
      venta.pago === 'efectivo' ? fila('Cambio', lempiras(venta.recibido - venta.total)) : null),
    el('p', {class: 'centrado'}, '(E) exento · Los precios incluyen ISV'),
    el('p', {class: 'centrado'}, '¡Gracias por su compra!'));
}
function factura(venta) {
  const d = ventana('Factura ' + numeroFactura(venta.numero), hoja(venta),
    el('footer', {}, boton('Imprimir', () => {
      const copia = el('div', {id: 'impresion'}, hoja(venta));
      document.body.append(copia);
      window.addEventListener('afterprint', () => copia.remove(), {once: true});
      window.print();
    }), boton('Nueva venta', () => { d.close(); location.hash = 'vender'; }, {class: 'principal'})));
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
  try { negocio.reiniciar(); inicioDemo(true); carrito.clear(); mensaje = null; }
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
function inventario() {
  const filas = negocio.rubro.productos.map(([nombre, precio, costo], i) => {
    const n = negocio.estado.existencias[i];
    return [nombre, String(n), n <= MINIMO ? el('span', {class: 'etiqueta alerta'}, 'Pedir') : el('span', {class: 'etiqueta'}, 'Bien'),
      lempiras(costo), lempiras(precio),
      boton('Dar de baja 1', () => intentar({tipo: 'merma', lineas: [[i, 1]]}, 'Merma registrada: 1 ' + nombre + '.'),
        {disabled: !n || negocio.turno.arqueo !== null, 'aria-label': 'Dar de baja 1 ' + nombre + ' por daño o vencimiento'})];
  });
  return [el('p', {class: 'ayuda'}, '«Pedir» aparece cuando quedan ' + MINIMO + ' o menos. «Dar de baja» es para producto dañado o vencido: baja la existencia sin meter dinero a la caja.'),
    tabla(['Producto', 'Quedan', 'Estado', 'Costo', 'Precio', 'Merma'], filas)];
}

/* ---------- Compras ---------- */
function compras() {
  const prov = opciones(negocio.estado.proveedores);
  const prod = opciones(negocio.rubro.productos.map(([n, , c], i) => n + ' — quedan ' + negocio.estado.existencias[i] + ' · costo ' + lempiras(c)));
  const cant = el('input', {type: 'number', min: 1, max: 999, step: 1, value: 6, required: true, inputmode: 'numeric'});
  const total = el('output', {class: 'cambio', 'aria-live': 'polite'});
  const calcular = () => { total.textContent = cant.validity.valid ? 'Vas a pagar ' + lempiras(negocio.rubro.productos[prod.value][2] * cant.valueAsNumber) : 'Cantidad de 1 a 999.'; };
  cant.addEventListener('input', calcular); prod.addEventListener('change', calcular); calcular();
  const form = el('form', {class: 'tarjeta formulario', onsubmit: e => {
    e.preventDefault();
    intentar({tipo: 'compra', proveedor: Number(prov.value), lineas: [[Number(prod.value), cant.valueAsNumber]]}, 'Compra registrada. Subió la existencia y bajó el efectivo.');
  }}, el('h2', {}, 'Comprar mercadería de contado'), campo('Proveedor', prov), campo('Producto', prod), campo('Cantidad', cant), total,
    el('button', {type: 'submit', class: 'principal', disabled: negocio.turno.arqueo !== null}, 'Registrar compra'));
  return form;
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
  const cuadre = el('dl', {class: 'cuadre'}, [['Con lo que abriste', t.fondo], ['+ Ventas en efectivo', t.contado], ['+ Abonos de fiado', t.abonos], ['− Compras pagadas', t.compras], ['= Debe haber en la gaveta', t.efectivo], ['Aparte: tarjeta y transferencia', t.otros]]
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
  const ventas = t.contado + t.fiado + t.otros;
  const pendiente = negocio.estado.clientes.reduce((s, c) => s + c.saldo, 0);
  const pedir = negocio.rubro.productos.map((p, i) => [p[0], negocio.estado.existencias[i]]).filter(p => p[1] <= MINIMO);
  return [el('div', {class: 'datos'}, dato('Vendido en este turno', lempiras(ventas), t.ventas + (t.ventas === 1 ? ' venta' : ' ventas')),
    dato('Ganancia sobre costo', lempiras(ventas - t.costo - t.mermas), 'Ya restadas las mermas'),
    dato('En la gaveta', lempiras(t.efectivo)), dato('Te deben', lempiras(pendiente), 'Todos los turnos')),
    el('h2', {}, 'Qué pedir'), pedir.length ? el('ul', {class: 'pedir'}, pedir.map(([n, q]) => el('li', {}, n + ' — quedan ' + q))) : el('p', {class: 'vacio'}, 'Nada urgente.'),
    el('h2', {}, 'Ventas del turno'), grafica(t),
    el('h2', {}, 'Movimientos del turno'),
    tabla(['Hora', 'Tipo', 'Detalle', 'Importe', 'Factura'], [...t.movimientos].reverse().map(m => [fecha(m.hora), m.tipo, m.detalle, lempiras(m.total),
      m.venta ? boton('Ver ' + numeroFactura(m.venta.numero), () => factura(m.venta)) : '—']), 'Sin movimientos todavía.'),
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
const pantallas = {vender, inventario, compras, fiado, caja, resumen};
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
