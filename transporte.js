'use strict';
/* Transporte: cotizar, cobrar, ver la factura de muestra y saber cuánto se ganó.
   Cada cobro con factura guarda cómo salió ese día (`doc`): si después cambia el viaje o el negocio, la factura no cambia.
   Sirve como demo pública (sesión de 1 hora) y como módulo local. No emite documentos fiscales. */

const DEMO = document.body.dataset.demo === 'si';
const CLAVE = DEMO ? 'legacy.demo.transporte' : 'legacy.transporte.v2';
const almacen = () => DEMO ? sessionStorage : localStorage;
const HORA = 60 * 60 * 1000;
const ESTADOS = {cotizado: 'Cotizado', confirmado: 'Confirmado', realizado: 'Realizado', anulado: 'Anulado'};
/* Transporte terrestre de pasajeros: exento por el art. 15 d) de la Ley del ISV (Decreto 37-2017 y Acuerdo 424-2018). */
const IMPUESTOS = {exento: 'Exento', gravado: 'ISV 15 % incluido', sin: 'Sin desglosar'};
const app = document.getElementById('app');
let db = null;
let filtro = 'todos';
let categoria = 'Todos';
let busqueda = '';
let viajeNuevo = null;

/* ---------- Utilidades ---------- */
function el(tag, attrs = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'value') n.value = v;
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) n.setAttribute(k, v);
  }
  for (const h of hijos.flat(Infinity)) if (h !== null && h !== undefined && h !== false) n.append(h);
  return n;
}
const boton = (texto, accion, attrs = {}) => el('button', {type: 'button', onclick: accion, ...attrs}, texto);
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const hoy = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const fecha = f => f ? f.split('-').reverse().join('/') : '—';
/* Los viajes son de hoy en adelante; una fecha que ya estaba guardada se respeta. */
const fechaPasada = (f, ...antes) => Boolean(f) && f < hoy() && !antes.includes(f);
const desdeHoy = f => f && f < hoy() ? f : hoy();
const AVISO_FACTURA = 'La factura no puede llevar una fecha anterior a hoy. Si solo anotas un pago de antes, elige «Sin factura».';
const AVISO_FECHA = 'La fecha no puede ser anterior a hoy.';
const dias = f => Math.round((Date.parse(f) - Date.parse(hoy())) / 86400000);
const dinero = (c, m) => (c < 0 ? '−' : '') + (m === 'USD' ? 'USD ' : 'L ') + (Math.abs(c) / 100).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const aCentavos = v => Math.round(Number(v || 0) * 100);
const emisorDe = id => db.emisores.find(e => e.id === id);
const clienteDe = id => db.clientes.find(c => c.id === id) || {nombre: '(sin cliente)'};
function codigoCliente(nombre) {
  const letras = nombre.normalize('NFD').replace(/[^A-Za-z\s]/g, '').trim().split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'X';
  const mayor = Math.max(0, ...db.clientes.map(c => Number(c.codigo?.match(/CL(\d+)$/)?.[1]) || 0));
  return letras + '-CL' + String(mayor + 1).padStart(3, '0');
}
const facturaNum = (e, n) => e.prefijo + String(n).padStart(8, '0');
const notaNum = (e, n) => e.prefijo.replace(/01-$/, '06-') + String(n).padStart(8, '0');
/* Si pasa de esta cantidad, la factura lleva siempre el nombre y el documento del cliente. */
const TOPE_SIN_DATOS = 1000000;
/* RTN 14, identidad 13. Las equis valen como ejemplo; otro documento, como un pasaporte, se guarda tal cual. */
function leerDocumento(texto) {
  const t = String(texto || '').trim(), limpio = t.replace(/[\s-]/g, '').toUpperCase();
  exigir(!/^[0-9X]+$/.test(limpio) || [13, 14].includes(limpio.length), 'El RTN lleva 14 números y la identidad 13.');
  return t;
}
const rotulo = d => (d || '').replace(/[\s-]/g, '').length === 13 ? 'Identidad' : 'RTN';
/* Rango vigente. Cuando el actual se acaba o vence, entra solo el siguiente que ya se pidió. */
function rango(e) {
  const acabado = () => e.siguiente > e.hasta, vencio = () => Boolean(e.limite) && e.limite < hoy();
  if (e.cai && e.proximo && (acabado() || vencio())) {
    e.sinUsar = (e.sinUsar || 0) + Math.max(0, e.hasta - e.siguiente + 1);
    Object.assign(e, e.proximo, {siguiente: e.proximo.desde, proximo: null});
  }
  return {vigente: Boolean(e.cai && e.siguiente) && !acabado() && !vencio(), vencido: vencio(), quedan: Math.max(0, e.hasta - e.siguiente + 1), dias: e.limite ? dias(e.limite) : null};
}
const masDias = (f, n) => new Date(Date.parse(f) + n * 86400000).toISOString().slice(0, 10);

function enLetras(centavos, moneda) {
  const u = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
  const d = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  const c = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
  const cientos = n => {
    if (n === 100) return 'cien';
    const r = n % 100;
    return [c[Math.floor(n / 100)], r < 30 ? u[r] : d[Math.floor(r / 10)] + (r % 10 ? ' y ' + u[r % 10] : '')].filter(Boolean).join(' ');
  };
  const numero = n => {
    if (!n) return 'cero';
    const millones = Math.floor(n / 1e6), miles = Math.floor(n / 1000) % 1000, resto = n % 1000;
    return [millones ? (millones === 1 ? 'un millón' : cientos(millones) + ' millones') : '',
      miles ? (miles === 1 ? 'mil' : cientos(miles) + ' mil') : '', cientos(resto)].filter(Boolean).join(' ');
  };
  const entero = Math.floor(centavos / 100), resto = centavos % 100;
  const nombres = moneda === 'USD' ? ['dólar estadounidense', 'dólares estadounidenses'] : ['lempira', 'lempiras'];
  const de = entero >= 1e6 && entero % 1e6 === 0 ? 'de ' : '';
  const texto = numero(entero) + ' ' + de + nombres[entero === 1 ? 0 : 1] + (resto ? ' con ' + String(resto).padStart(2, '0') + '/100' : entero === 1 ? ' exacto' : ' exactos');
  return texto[0].toUpperCase() + texto.slice(1) + ' (' + dinero(centavos, moneda) + ')';
}

/* ---------- Cuentas de un viaje ---------- */
/* Lo devuelto con nota de crédito baja la ganancia, pero no vuelve a poner la deuda. */
const devueltoDe = c => (c.notas || []).reduce((s, n) => s + n.monto, 0);
const devuelto = v => v.cobros.reduce((s, c) => s + devueltoDe(c), 0);
const cobrado = v => v.cobros.reduce((s, c) => s + (c.anulado ? 0 : c.monto), 0);
const saldo = v => v.estado === 'anulado' ? 0 : v.precio - cobrado(v);
const gastos = v => v.gastos.reduce((s, g) => s + g.monto, 0);
/* Ganancia en lempiras; null si el viaje es en dólares y falta la tasa. */
const ganancia = v => v.moneda === 'USD' ? (v.tasa ? Math.round((v.precio - devuelto(v)) * v.tasa) - gastos(v) : null) : v.precio - devuelto(v) - gastos(v);
const porMoneda = (lista, f) => {
  const t = {};
  for (const v of lista) { const n = f(v); if (n) t[v.moneda] = (t[v.moneda] || 0) + n; }
  return Object.entries(t).map(([m, n]) => dinero(n, m)).join(' + ') || 'L 0.00';
};

/* ---------- Contratos mensuales ----------
   Cada mes es un viaje más (con `contrato` y `mes`): así cobros, facturas, gastos y resumen son los mismos. */
const nombreMes = (m, corto) => new Date(m + '-15T12:00').toLocaleDateString('es-HN', {month: corto ? 'short' : 'long', year: 'numeric'}).replace(' de ', ' ');
function mesesEntre(a, b) {
  const salen = [];
  for (let [y, m] = a.split('-').map(Number); salen.length < 36; m === 12 ? (y++, m = 1) : m++) {
    const x = y + '-' + String(m).padStart(2, '0');
    if (x > b) break;
    salen.push(x);
  }
  return salen;
}
const contratoDe = id => db.contratos.find(k => k.id === id);
const mesesDe = k => db.viajes.filter(v => v.contrato === k.id);
const datosMes = k => ({emisor: k.emisor, cliente: k.cliente, servicio: k.servicio, origen: k.origen, destino: k.destino, pasajeros: k.pasajeros, conductor: k.conductor, vehiculo: k.vehiculo, impuesto: k.impuesto, precio: k.precio});
function cargoDelMes(k, mes) {
  let v = mesesDe(k).find(x => x.mes === mes);
  if (!v) {
    v = {id: nuevoId(), numero: k.numero, contrato: k.id, mes, fecha: mes + '-01', ida: true, moneda: 'HNL', anticipo: 0, estado: 'confirmado', gastos: [], cobros: [], ...datosMes(k)};
    db.viajes.push(v);
  }
  return v;
}
/* Al empezar cada mes aparece solo lo que toca cobrar. */
function generarMeses() {
  const mes = hoy().slice(0, 7);
  for (const k of db.contratos) if (k.activo) for (const m of mesesEntre(k.inicio, k.fin)) if (m <= mes) cargoDelMes(k, m);
}
const vencido = v => Boolean(v.mes) && saldo(v) > 0 && hoy() > v.mes + '-' + String(contratoDe(v.contrato)?.dia || 30).padStart(2, '0');

/* ---------- Guardar ---------- */
function guardar() {
  try { almacen().setItem(CLAVE, JSON.stringify(db)); return true; }
  catch { decir('No se pudo guardar. Descarga un respaldo ahora.', true); return false; }
}
function decir(texto, mal) {
  document.getElementById('mensaje')?.remove();
  const n = el('div', {id: 'mensaje', role: 'status', class: mal ? 'mal' : ''}, texto);
  (document.querySelector('dialog[open]') || document.body).append(n);
  setTimeout(() => n.remove(), 4500);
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
      const tono = audio.createOscillator(), nivel = audio.createGain();
      tono.frequency.value = frecuencia;
      nivel.gain.setValueAtTime(volumen, t);
      nivel.gain.exponentialRampToValueAtTime(.0001, t + .55);
      tono.connect(nivel).connect(audio.destination);
      tono.start(t);
      tono.stop(t + .6);
    }
  } catch { /* sin audio en este equipo */ }
}
const PASOS = [['cotiza', 'Arma un viaje'], ['cobra', 'Cobra el anticipo'], ['factura', 'Mira la factura'], ['anula', 'Anula una y corrígela'], ['gasto', 'Anota un gasto'], ['saldo', 'Cobra el saldo']];
const marcar = paso => { (db.hechos ||= {})[paso] = true; };
function guia() {
  if (!DEMO) return null;
  const hechos = db.hechos || {};
  const ultimo = db.viajes.filter(v => v.estado !== 'anulado' && !v.mes).at(-1);
  const n = PASOS.filter(([k]) => hechos[k]).length;
  return el('section', {class: 'guia', 'aria-label': 'Recorrido sugerido'},
    el('p', {}, el('strong', {}, 'Un viaje en ' + PASOS.length + ' pasos'), ' · ' + n + ' de ' + PASOS.length),
    el('ol', {}, PASOS.map(([k, t]) => el('li', {class: hechos[k] ? 'hecho' : ''}, el('a', {href: k === 'anula' ? '#facturas' : k === 'cotiza' || !ultimo ? '#nuevo' : '#viaje/' + ultimo.id}, t)))));
}
const valido = d => d && Array.isArray(d.emisores) && d.emisores.length && Array.isArray(d.clientes) && Array.isArray(d.viajes);

/* ---------- Formularios ---------- */
function campo(etiqueta, nombre, valor, attrs = {}) {
  return el('label', {class: attrs.ancho ? 'ancho' : ''}, etiqueta, el('input', {name: nombre, value: valor ?? '', ...attrs, ancho: null}));
}
function lista(etiqueta, nombre, valor, opciones) {
  const s = el('select', {name: nombre}, opciones.map(([v, t]) => el('option', {value: v}, t)));
  s.value = valor;
  return el('label', {}, etiqueta, s);
}
function dialogo(titulo, campos, alGuardar, texto = 'Guardar', despues = null) {
  const d = el('dialog', {'aria-label': titulo});
  const form = el('form', {onsubmit: e => {
    e.preventDefault();
    try { alGuardar(Object.fromEntries(new FormData(form))); }
    catch (err) { decir(err.message, true); return; }
    if (guardar()) { d.close(); pintar(); despues?.(); }
  }}, el('h2', {}, titulo), el('div', {class: 'rejilla'}, campos),
  el('div', {class: 'acciones'}, el('button', {type: 'submit', class: 'principal'}, texto), boton('Cancelar', () => d.close())));
  d.append(form);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}
const exigir = (ok, mensaje) => { if (!ok) throw new Error(mensaje); };

function editarCliente(c, alCrear) {
  dialogo(c ? 'Editar cliente' : 'Nuevo cliente', [
    campo('Nombre o empresa', 'nombre', c?.nombre, {required: true, ancho: true}),
    campo('RTN o identidad', 'rtn', c?.rtn, {maxlength: 24, placeholder: 'RTN 14 números · identidad 13'}), campo('Teléfono (con 504)', 'telefono', c?.telefono, {inputmode: 'tel'}),
    campo('Dirección según su RTN', 'direccion', c?.direccion, {ancho: true}), campo('Persona de contacto', 'contacto', c?.contacto)
  ], f => {
    f.rtn = leerDocumento(f.rtn);
    if (c) { Object.assign(c, f); alCrear?.(c); return; }
    const nuevo = {id: nuevoId(), codigo: codigoCliente(f.nombre), ...f};
    db.clientes.push(nuevo);
    alCrear?.(nuevo);
  });
}

function crearViaje(datos) {
  const e = emisorDe(datos.emisor);
  const viaje = {id: nuevoId(), numero: numeroViaje(e), fecha: hoy(), estado: 'cotizado', gastos: [], cobros: [], ...datos};
  e.cotizacion++;
  db.viajes.push(viaje);
  marcar('cotiza');
  return viaje;
}
const numeroViaje = e => e.sigla + '-TRP-' + String(e.cotizacion).padStart(4, '0');

function editarViaje(v) {
  const nuevo = !v;
  const armado = !nuevo && porLineas(v);
  const base = v || {emisor: filtro === 'todos' ? db.emisores[0].id : filtro, cliente: '', fecha: hoy(), moneda: 'USD', precio: 0, anticipo: 50, pasajeros: 1, origen: '', destino: '', ida: true};
  dialogo(nuevo ? 'Nueva cotización' : 'Editar ' + v.numero, [
    lista('Factura a nombre de', 'emisor', base.emisor, db.emisores.map(e => [e.id, e.nombre])),
    lista('Cliente', 'cliente', base.cliente, [['', '— nuevo cliente —'], ...db.clientes.map(c => [c.id, c.nombre])]),
    campo('Si es nuevo, escribe su nombre', 'clienteNuevo', ''),
    armado ? null : [campo('Salida desde', 'origen', base.origen, {required: true}), campo('Hacia', 'destino', base.destino, {required: true}),
      lista('Recorrido', 'ida', base.ida ? '1' : '', [['1', 'Ida y regreso'], ['', 'Solo ida']]),
      campo('Fecha de salida', 'salida', base.salida, {type: 'date', min: desdeHoy(base.salida)}), campo('Fecha de regreso', 'regreso', base.regreso, {type: 'date', min: desdeHoy(base.regreso)})],
    campo('Pasajeros', 'pasajeros', base.pasajeros, {type: 'number', min: 1, max: 99}),
    campo('Conductor', 'conductor', base.conductor), campo('Vehículo o placa', 'vehiculo', base.vehiculo),
    armado ? null : [lista('Moneda', 'moneda', base.moneda, [['USD', 'Dólares'], ['HNL', 'Lempiras']]),
      campo('Precio total', 'precio', base.precio ? base.precio / 100 : '', {type: 'number', min: 0.01, max: 9999999, step: 0.01, required: true})],
    campo('Anticipo %', 'anticipo', base.anticipo, {type: 'number', min: 0, max: 100}),
    lista('Impuesto', 'impuesto', base.impuesto || emisorDe(base.emisor).impuesto || 'exento', Object.entries(IMPUESTOS))
  ], f => {
    let cliente = f.cliente;
    exigir(cliente || f.clienteNuevo.trim(), 'Elige un cliente o escribe su nombre.');
    exigir(!f.regreso || !f.salida || f.regreso >= f.salida, 'El regreso no puede ser antes de la salida.');
    if (armado) Object.assign(f, {precio: v.precio / 100, moneda: v.moneda, origen: v.origen, destino: v.destino, ida: v.ida, salida: v.salida, regreso: v.regreso});
    exigir(!fechaPasada(f.salida, v?.salida) && !fechaPasada(f.regreso, v?.regreso), AVISO_FECHA);
    const precio = aCentavos(f.precio);
    exigir(nuevo || precio >= cobrado(v), 'El precio no puede ser menor que lo ya cobrado.');
    exigir(nuevo || f.emisor === v.emisor || !v.cobros.length, 'Ya tiene cobros: no se puede cambiar quién factura.');
    exigir(nuevo || f.moneda === v.moneda || !v.cobros.length, 'Ya tiene cobros: no se puede cambiar la moneda.');
    if (!cliente) { cliente = nuevoId(); db.clientes.push({id: cliente, codigo: codigoCliente(f.clienteNuevo), nombre: f.clienteNuevo.trim()}); }
    delete f.clienteNuevo;
    const datos = {...f, cliente, precio, ida: Boolean(f.ida), anticipo: Number(f.anticipo || 0), pasajeros: Number(f.pasajeros || 1)};
    if (nuevo) {
      location.hash = 'viaje/' + crearViaje(datos).id;
    } else {
      if (['precio', 'origen', 'destino', 'ida', 'moneda'].some(k => v[k] !== datos[k])) { delete v.lineas; delete v.dias; }
      Object.assign(v, datos);
    }
  });
}

function registrarCobro(v, previo) {
  const e = emisorDe(v.emisor), debe = saldo(v), cliente = clienteDe(v.cliente);
  const {vigente} = rango(e);
  const anticipo = v.cobros.some(c => !c.anulado) ? 0 : Math.round(v.precio * v.anticipo / 100);
  const d = el('dialog', {class: 'ventana', 'aria-label': 'Cobrar'});
  const monto = campo('Monto a cobrar (' + v.moneda + ')', 'monto', ((previo ? Math.min(previo.monto, debe) : anticipo && anticipo < debe ? anticipo : debe) / 100).toFixed(2), {type: 'number', min: 0.01, max: debe / 100, step: 0.01, required: true, inputmode: 'decimal'});
  const entrada = monto.querySelector('input');
  const estado = el('p', {class: 'estado', 'aria-live': 'polite'});
  const guardarBoton = el('button', {type: 'submit', class: 'principal'});
  let forma = previo?.forma || 'Transferencia';
  const lempirasDe = m => v.moneda === 'USD' ? Math.round(m * (v.tasa || 0)) : m;
  const faltaRtn = m => Boolean(form.elements.factura.value) && lempirasDe(m) > TOPE_SIN_DATOS && !cliente.rtn;
  const revisar = () => {
    const m = aCentavos(entrada.value), mal = !(m > 0 && m <= debe);
    estado.textContent = mal ? 'Escribe un monto entre L 0.01 y el saldo'.replace('L ', v.moneda === 'USD' ? 'USD ' : 'L ') : m === debe ? 'Queda pagado por completo' : 'Queda debiendo ' + dinero(debe - m, v.moneda);
    const sinRtn = !mal && faltaRtn(m);
    if (sinRtn) estado.textContent = 'Pasa de L 10,000: agrega el RTN o la identidad del cliente';
    estado.classList.toggle('falta', mal || sinRtn || m < debe);
    guardarBoton.disabled = mal || sinRtn;
    guardarBoton.textContent = mal ? 'Cobrar' : (form.elements.factura.value ? 'Cobrar y facturar ' : 'Cobrar ') + dinero(m, v.moneda);
  };
  const rapido = (texto, m) => boton(texto, () => { entrada.value = (m / 100).toFixed(2); revisar(); });
  const metodos = el('div', {class: 'metodos', role: 'group', 'aria-label': 'Forma de pago'}, [['Efectivo', '💵'], ['Transferencia', '🏦'], ['Tarjeta', '💳'], ['Cheque', '🧾']].map(([t, icono]) => {
    const b = boton([el('i', {'aria-hidden': 'true'}, icono), t], () => { forma = t; metodos.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }, {'aria-pressed': String(t === forma)});
    return b;
  }));
  const form = el('form', {onsubmit: ev => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(form)), m = aCentavos(f.monto);
    let numero = null;
    try {
      exigir(m > 0 && m <= debe, 'El monto supera el saldo.');
      if (f.factura) {
        exigir(e.cai && e.siguiente, 'Primero completa CAI y numeración en Ajustes.');
        exigir(f.fecha >= hoy(), AVISO_FACTURA);
        exigir(rango(e).vigente, 'Tu CAI venció o se acabó el rango. Pide el siguiente en Mi CAI.');
        exigir(!e.limite || f.fecha <= e.limite, 'La fecha pasa el límite de emisión del CAI (' + fecha(e.limite) + ').');
        exigir(!faltaRtn(m), 'Pasa de L 10,000: la factura lleva el RTN o la identidad del cliente.');
        numero = e.siguiente++;
      }
    } catch (err) { decir(err.message, true); return; }
    const cobro = {id: nuevoId(), fecha: f.fecha, forma, monto: m, factura: numero};
    if (numero) cobro.doc = {...comoSale(v, cobro, f.impuesto), nota: f.nota.trim(), corrige: previo?.factura || null};
    v.cobros.push(cobro);
    if (v.mes) v.estado = saldo(v) ? 'confirmado' : 'realizado';
    else if (v.estado === 'cotizado') v.estado = 'confirmado';
    marcar('cobra');
    if (!saldo(v)) marcar('saldo');
    if (!guardar()) return;
    d.close();
    pintar();
    decir('Cobro registrado · ' + dinero(m, v.moneda));
    if (numero) verFactura(v, cobro);
  }}, el('header', {}, el('h2', {}, 'Cobrar'), boton('✕', () => d.close(), {class: 'cerrar', 'aria-label': 'Cerrar'})),
  el('div', {class: 'cuerpo'},
    el('p', {class: 'apagar'}, el('span', {}, 'Saldo del viaje', el('small', {}, clienteDe(v.cliente).nombre + ' · ' + trayecto(v))), el('strong', {}, dinero(debe, v.moneda))),
    el('p', {class: 'suyo'}, el('span', {}, cliente.rtn ? rotulo(cliente.rtn) + ' ' + cliente.rtn : 'El cliente no tiene RTN'), boton(cliente.rtn ? 'Cambiar' : 'Agregar RTN', () => editarCliente(cliente, c => { cliente.rtn = c.rtn; d.querySelector('.suyo span').textContent = c.rtn ? rotulo(c.rtn) + ' ' + c.rtn : 'El cliente no tiene RTN'; revisar(); }), {class: 'enlace'})),
    metodos, monto,
    el('div', {class: 'rapidos'}, anticipo && anticipo < debe ? rapido('Anticipo ' + v.anticipo + ' %', anticipo) : null, rapido('Todo el saldo', debe)),
    el('div', {class: 'rejilla'}, campo('Fecha', 'fecha', hoy(), {type: 'date', required: true}),
      lista('Factura', 'factura', vigente ? '1' : '', [...(vigente ? [['1', 'Sí, ' + facturaNum(e, e.siguiente)]] : []), ['', 'Sin factura']])),
    vigente ? el('details', {class: 'mas-datos'}, el('summary', {}, 'Más datos para la factura'), el('div', {class: 'rejilla'}, lista('Impuesto', 'impuesto', previo?.doc?.impuesto || v.impuesto || 'exento', Object.entries(IMPUESTOS)), campo('Nota', 'nota', previo?.doc?.nota || '', {maxlength: 120, placeholder: 'Opcional'})))
      : e.cai ? el('p', {class: 'aviso'}, 'Tu CAI venció o se acabó el rango: solo puedes anotar el pago, sin factura. Pide otro en «Mi CAI».') : null,
    estado),
  el('footer', {}, boton('Cancelar', () => d.close()), guardarBoton));
  entrada.addEventListener('input', revisar);
  /* Con factura, solo de hoy en adelante; sin factura se puede anotar un pago de días anteriores. */
  const dia = form.elements.fecha, conFactura = form.elements.factura;
  const revisarFecha = () => {
    if (conFactura.value) dia.min = hoy(); else dia.removeAttribute('min');
    dia.setCustomValidity(conFactura.value && dia.value && dia.value < hoy() ? AVISO_FACTURA : '');
  };
  dia.addEventListener('input', revisarFecha);
  conFactura.addEventListener('change', () => { revisarFecha(); revisar(); });
  revisarFecha();
  revisar();
  d.append(form);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}

function agregarGasto(v) {
  dialogo('Gasto del viaje', [
    lista('Tipo', 'tipo', 'Combustible', ['Combustible', 'Conductor', 'Peajes', 'Viáticos', 'Migración y frontera', 'Mantenimiento', 'Otro'].map(x => [x, x])),
    campo('Monto en lempiras', 'monto', '', {type: 'number', min: 0.01, max: 9999999, step: 0.01, required: true}),
    campo('Detalle', 'detalle', '')
  ], f => { v.gastos.push({id: nuevoId(), tipo: f.tipo, detalle: f.detalle, monto: aCentavos(f.monto)}); marcar('gasto'); });
}

/* ---------- Documentos para imprimir ---------- */
const descripcion = 'Servicio de transporte privado de personal';
/* Viajes armados por renglones: {tipo: ruta|dia|extra, nombre, origen, destino, ida, n, precio, salida, regreso}. Los antiguos no tienen tipo. */
const porLineas = v => Boolean(v.lineas?.[0]?.tipo);
const nombreLinea = l => l.tipo === 'ruta' ? l.origen + (l.ida ? ' ⇄ ' : ' → ') + l.destino : l.nombre;
const veces = l => (l.n > 1 ? l.n + ' × ' : '') + nombreLinea(l);
const delAl = l => 'del ' + fecha(l.salida) + ' al ' + fecha(l.regreso);
const fechasLinea = l => l.cada ? delAl(l) : [l.salida && (l.ida ? 'ida ' : '') + fecha(l.salida), l.ida && l.regreso && 'regreso ' + fecha(l.regreso)].filter(Boolean).join(', ');
function trayectoLineas(v) {
  const viajes = v.lineas.filter(l => l.tipo !== 'extra');
  return veces(viajes[0]) + (viajes.length > 1 ? ' y ' + (viajes.length - 1) + ' más' : '');
}
const trayecto = v => v.mes ? v.servicio + ' · ' + nombreMes(v.mes) : porLineas(v) ? trayectoLineas(v) : v.dias ? 'Servicio por día · ' + v.origen : v.origen + (v.ida ? ' ⇄ ' : ' → ') + v.destino;
const rutas = v => v.mes ? ['Mensualidad de ' + nombreMes(v.mes), v.origen + ' ⇄ ' + v.destino] : porLineas(v) ? v.lineas.map(l => veces(l) + (fechasLinea(l) ? ' (' + fechasLinea(l) + ')' : '')) : v.dias ? ['Servicio por día en ' + v.origen + ': ' + v.dias + (v.dias === 1 ? ' día' : ' días') + (v.salida ? ', desde ' + fecha(v.salida) : '')]
  : ['Ida: ' + v.origen + ' → ' + v.destino + (v.salida ? ' (' + fecha(v.salida) + ')' : ''),
    v.ida ? 'Retorno: ' + v.destino + ' → ' + v.origen + (v.regreso ? ' (' + fecha(v.regreso) + ')' : '') : null].filter(Boolean);
const PRESENTACION = 'Por medio de la presente, ponemos a su disposición nuestra propuesta económica para brindar el servicio de transporte de personal, con puntualidad, comodidad y seguridad durante todo el recorrido.';
const diaSemana = f => f ? new Date(f + 'T12:00').toLocaleDateString('es-HN', {weekday: 'long'}) + ' ' + fecha(f) : '';
const formaPago = e => e.cuenta || 'Transferencia bancaria';
function terminos(v) {
  const a = v.anticipo;
  if (v.meses) return 'Mensual, a más tardar el día ' + v.dia + ' de cada mes';
  return !a ? 'Contado: 100 % antes de iniciar el viaje' : a >= 100 ? 'Contado: 100 % para reservar' : 'Contado: ' + a + ' % anticipo y ' + (100 - a) + ' % antes de iniciar el viaje';
}
/* Renglones de la cotización: la ida y el retorno van por separado. */
function renglones(v) {
  const sigla = emisorDe(v.emisor).sigla, [principal, ...extras] = v.lineas?.length ? v.lineas : [{n: 1, precio: v.precio}];
  const filas = [];
  if (v.meses) return [{cod: sigla + '-TRP-MES', que: v.servicio + ', ' + nombreMes(v.inicio) + ' a ' + nombreMes(v.fin) + ' (precio por mes)', ruta: v.origen + ' ⇄ ' + v.destino, n: v.meses, precio: v.precio / v.meses}];
  if (porLineas(v)) return v.lineas.flatMap(l => {
    if (l.tipo === 'extra') return {cod: sigla + '-EXT', que: 'Servicio adicional', ruta: l.nombre, n: l.n, precio: l.precio};
    if (l.tipo === 'dia') return {cod: sigla + '-TRP-DIA', que: 'Servicio por día' + (l.cada ? ', ' + delAl(l) : l.salida ? ', desde ' + diaSemana(l.salida) : ''), ruta: l.nombre + ' · ' + l.origen, n: l.n, precio: l.precio};
    const ida = l.ida ? Math.ceil(l.precio / 2) : l.precio;
    return [{cod: sigla + '-TRP-IDA', que: 'Viaje de ida' + (l.cada ? ', ' + delAl(l) : l.salida ? ': ' + diaSemana(l.salida) : ''), ruta: l.origen + ' → ' + l.destino, n: l.n, precio: ida},
      l.ida ? {cod: sigla + '-TRP-RET', que: 'Viaje de retorno' + (l.cada ? ', ' + delAl(l) : l.regreso ? ': ' + diaSemana(l.regreso) : ''), ruta: l.destino + ' → ' + l.origen, n: l.n, precio: l.precio - ida} : null].filter(Boolean);
  });
  if (v.dias) filas.push({cod: sigla + '-TRP-DIA', que: 'Servicio por día' + (v.salida ? ', desde ' + diaSemana(v.salida) : ''), ruta: v.origen, n: principal.n, precio: principal.precio});
  else {
    const ida = v.ida ? Math.ceil(principal.precio / 2) : principal.precio;
    filas.push({cod: sigla + '-TRP-IDA', que: 'Viaje de ida' + (v.salida ? ': ' + diaSemana(v.salida) : ''), ruta: v.origen + ' → ' + v.destino, n: 1, precio: ida});
    if (v.ida) filas.push({cod: sigla + '-TRP-RET', que: 'Viaje de retorno' + (v.regreso ? ': ' + diaSemana(v.regreso) : ''), ruta: v.destino + ' → ' + v.origen, n: 1, precio: principal.precio - ida});
  }
  return [...filas, ...extras.map(x => ({cod: sigla + '-EXT', que: 'Servicio adicional', ruta: x.nombre, n: x.n, precio: x.precio}))];
}

function cotizacion(v) {
  const e = emisorDe(v.emisor), c = clienteDe(v.cliente), total = v.precio;
  const base = v.impuesto === 'gravado' ? Math.round(total / 1.15) : total;
  const unidad = v.vehiculo || e.unidad;
  const dato = (k, x) => el('div', {}, el('dt', {}, k), el('dd', {}, x));
  const suma = (k, x, clase) => el('tr', {class: clase || ''}, [1, 2, 3].map(() => el('td', {class: 'hueco'})), el('td', {}, k), el('td', {}, dinero(x, v.moneda)));
  const anticipo = v.meses ? 'La mensualidad es de ' + dinero(total / v.meses, v.moneda) + ' y se factura cada mes. No se cobran los meses sin servicio que se acuerden por escrito.' : v.anticipo >= 100 ? 'El servicio se considera reservado al realizar el pago completo.'
    : v.anticipo ? 'El servicio se considera reservado únicamente al realizar un anticipo del ' + v.anticipo + ' % (' + dinero(Math.round(total * v.anticipo / 100), v.moneda) + '). El ' + (100 - v.anticipo) + ' % restante debe cancelarse antes de iniciar el viaje.'
      : 'El servicio debe cancelarse antes de iniciar el viaje.';
  return el('article', {class: 'hoja cotizacion'},
    el('header', {}, el('h2', {}, e.nombre), el('p', {}, v.meses ? v.servicio : e.lema || 'Servicio de transporte privado de personal'), e.ciudad ? el('p', {}, e.ciudad) : null),
    el('div', {class: 'rotulo'}, el('h3', {}, v.meses ? 'Propuesta de servicio mensual' : 'Cotización de servicio de transporte'), el('p', {}, v.meses ? 'Contrato número' : 'Cotización número', el('strong', {}, v.numero))),
    el('dl', {class: 'fichas'}, dato('Cliente', c.nombre), dato('Fecha', fecha(v.fecha)),
      dato('Servicio', v.meses ? v.servicio + ', mensual' : 'Transporte de personal, ' + (porLineas(v) && v.lineas.filter(l => l.tipo !== 'extra').reduce((t, l) => t + l.n, 0) > 1 ? 'varios servicios' : v.dias ? 'por día' : v.ida ? 'ida y retorno' : 'solo ida')), dato('N.º cliente', c.codigo || '—'),
      dato('Modalidad', 'Transporte privado · ' + (v.moneda === 'USD' ? 'Dólares (USD)' : 'Lempiras')), dato('Pasajeros', String(v.pasajeros)),
      unidad ? dato('Unidad', unidad) : null, c.contacto ? dato('Atención', c.contacto) : null),
    el('table', {}, el('thead', {}, el('tr', {}, ['Cód.', 'Descripción del servicio', 'Cant.', 'Precio unitario', 'Precio total'].map(t => el('th', {scope: 'col'}, t)))),
      el('tbody', {}, renglones(v).map(r => el('tr', {}, el('td', {}, r.cod), el('td', {}, r.que, el('b', {}, r.ruta)), el('td', {}, String(r.n)), el('td', {}, dinero(r.precio, v.moneda)), el('td', {}, dinero(r.precio * r.n, v.moneda)))),
        el('tr', {class: 'ultima'}, el('td', {colspan: 5}, '— Última línea —'))),
      el('tfoot', {}, suma(v.impuesto === 'exento' ? 'Importe exento' : 'Subtotal', base), v.impuesto === 'gravado' ? suma('ISV 15 %', total - base) : null, suma('TOTAL', total, 'gran'))),
    el('section', {class: 'notas'}, el('h4', {}, 'Notas'),
      el('p', {}, el('b', {}, 'Valor en letras: '), enLetras(total, v.moneda)),
      (e.presentacion || PRESENTACION).replace('servicio de transporte de personal', v.meses ? v.servicio.charAt(0).toLowerCase() + v.servicio.slice(1) : 'servicio de transporte de personal').split(/\n+/).filter(Boolean).map(t => el('p', {}, t)),
      el('p', {}, anticipo)),
    el('dl', {class: 'pago'}, dato('Término de pago', terminos(v)), dato('Forma de pago', formaPago(e))),
    el('p', {class: 'despedida'}, 'Atentamente, ', el('b', {}, e.nombre), [e.correo, e.telefono && 'Tel. ' + e.telefono].filter(Boolean).map(t => ' · ' + t)),
    el('p', {class: 'despedida'}, (v.meses ? 'Esta propuesta' : 'Esta cotización') + ' no es una factura.'));
}

/* Lo que lleva la factura, tal como queda el día que se emite. */
function comoSale(v, cobro, impuesto) {
  const e = emisorDe(v.emisor), c = clienteDe(v.cliente), total = cobro.monto;
  const lugar = v.cobros.indexOf(cobro), antes = (lugar < 0 ? v.cobros : v.cobros.slice(0, lugar)).some(x => !x.anulado), completo = total === v.precio;
  const que = v.mes ? (v.servicio || descripcion) : descripcion;
  const pago = completo ? '' : v.mes ? 'Pago parcial · ' : antes ? 'Saldo · ' : 'Anticipo · ';
  const filas = completo && porLineas(v) && v.lineas.reduce((t, l) => t + l.precio * l.n, 0) === total ? v.lineas.map(l => ({n: l.n, que: l.tipo === 'extra' ? l.nombre : 'Transporte: ' + nombreLinea(l), detalle: fechasLinea(l), precio: l.precio}))
    : [{n: 1, que: pago + que, detalle: rutas(v).join(' · '), precio: total}];
  return {impuesto: impuesto || v.impuesto || 'exento', filas, referencia: (v.mes ? 'Contrato ' : 'Viaje ') + v.numero, cai: e.cai, desde: e.desde, hasta: e.hasta, limite: e.limite,
    emisor: {nombre: e.nombre, logo: e.logo, rtn: e.rtn, direccion: e.direccion, telefono: e.telefono, correo: e.correo}, cliente: {nombre: c.nombre, rtn: c.rtn}};
}
const docDe = (v, cobro) => cobro.doc || comoSale(v, cobro);
function desglose(total, impuesto) {
  const base = impuesto === 'gravado' ? Math.round(total / 1.15) : 0;
  return {exento: impuesto === 'exento' ? total : 0, gravado: base, isv: base ? total - base : 0, sin: impuesto === 'sin' ? total : 0, total};
}
/* El mismo papel que los demás rubros: encabezado, datos, renglones, impuesto, total en letras y autorización. */
function papel({sello, anulada, datos, doc, filas, total, moneda, sumas, legal, pie}) {
  const par = ([k, x, clase]) => el('div', {class: clase || ''}, el('dt', {}, k), el('dd', {}, x));
  const d = desglose(total, doc.impuesto), e = doc.emisor, solo = c => dinero(c, 'HNL').slice(2);
  return el('article', {class: 'recibo'},
    anulada ? el('p', {class: 'anulada'}, 'ANULADA') : null,
    el('header', {class: 'emisor'}, el('i', {'aria-hidden': 'true'}, e.logo || '🚐'), el('h3', {}, e.nombre), el('p', {}, 'RTN ' + (e.rtn || 'XXXXXXXXXXXXXX')), el('p', {}, e.direccion || ''), el('p', {}, [e.telefono && 'Tel. ' + e.telefono, e.correo].filter(Boolean).join(' · '))),
    el('p', {class: 'sello-recibo'}, sello),
    el('dl', {class: 'generales'}, datos.filter(Boolean).map(par)),
    el('table', {}, el('thead', {}, el('tr', {}, ['Cant.', 'Descripción', 'Precio', 'Importe'].map(t => el('th', {scope: 'col'}, t)))),
      el('tbody', {}, filas.map(f => el('tr', {}, el('td', {}, String(f.n)), el('td', {}, f.que + (doc.impuesto === 'exento' ? ' (E)' : ''), f.detalle ? el('small', {}, f.detalle) : null), el('td', {}, solo(f.precio)), el('td', {}, solo(f.precio * f.n)))))),
    el('dl', {class: 'sumas'}, [['Subtotal', dinero(total, moneda)], ['Descuentos y rebajas', dinero(0, moneda)],
      ...(doc.impuesto === 'sin' ? [['Impuesto', 'Sin desglosar']] : [['Importe exonerado', dinero(0, moneda)], ['Importe exento', dinero(d.exento, moneda)], ['Importe gravado 15 %', dinero(d.gravado, moneda)], ['Importe gravado 18 %', dinero(0, moneda)], ['ISV 15 %', dinero(d.isv, moneda)], ['ISV 18 %', dinero(0, moneda)]]),
      ['TOTAL', dinero(total, moneda), 'gran'], ...sumas].filter(Boolean).map(par)),
    el('p', {class: 'letras'}, 'Son: ' + enLetras(total, moneda).replace(/ \(.*\)$/, '')),
    el('dl', {class: 'legal'}, legal.map(par)),
    doc.impuesto === 'sin' ? null : el('p', {class: 'centrado'}, '(E) exento · Los precios incluyen ISV'), el('p', {class: 'centrado'}, pie));
}
const autorizacion = (doc, numero) => [['CAI', doc.cai || 'XXXX'], ['Rango autorizado', numero(doc.desde) + ' al ' + numero(doc.hasta).slice(-8)], ['Fecha límite de emisión', fecha(doc.limite)]];
function factura(v, cobro) {
  const e = emisorDe(v.emisor), doc = docDe(v, cobro), num = n => facturaNum(e, n), dado = devueltoDe(cobro);
  return papel({sello: (cobro.anulado ? 'FACTURA ANULADA' : 'FACTURA DE PRÁCTICA') + ' · SIN VALIDEZ FISCAL', anulada: cobro.anulado, doc, filas: doc.filas, total: cobro.monto, moneda: v.moneda,
    datos: [['Factura N.º', num(cobro.factura)], ['Fecha', fecha(cobro.fecha)], ['Cliente', doc.cliente.nombre], [rotulo(doc.cliente.rtn), doc.cliente.rtn || '—'], ['Referencia', doc.referencia], ['Pago', 'Contado · ' + cobro.forma], doc.nota ? ['Nota', doc.nota] : null, doc.corrige ? ['Reemplaza a', num(doc.corrige)] : null, cobro.motivo ? ['Por qué se anuló', cobro.motivo] : null],
    sumas: [dado ? ['Devuelto con nota de crédito', dinero(dado, v.moneda)] : null],
    legal: [...autorizacion(doc, num), ['Orden de compra exenta', '—'], ['Constancia de exonerado', '—'], ['Original', 'Cliente'], ['Copia', 'Emisor']], pie: '¡Gracias por viajar con nosotros!'});
}
function hojaNota(v, cobro, nota) {
  const e = emisorDe(v.emisor), doc = docDe(v, cobro);
  return papel({sello: 'NOTA DE CRÉDITO DE PRÁCTICA · SIN VALIDEZ FISCAL', doc: {...doc, ...nota.autorizado}, filas: [{n: 1, que: nota.motivo, detalle: doc.referencia, precio: nota.monto}], total: nota.monto, moneda: v.moneda,
    datos: [['Nota N.º', notaNum(e, nota.numero)], ['Fecha', fecha(nota.fecha)], ['Cliente', doc.cliente.nombre], [rotulo(doc.cliente.rtn), doc.cliente.rtn || '—'], ['Por la factura', facturaNum(e, cobro.factura)], ['Fecha de la factura', fecha(cobro.fecha)], ['Motivo', nota.motivo]],
    sumas: [], legal: [...autorizacion({...doc, ...nota.autorizado}, n => notaNum(e, n)), ['CAI de la factura', doc.cai || 'XXXX'], ['Original', 'Cliente'], ['Copia', 'Emisor'], ['Recibe (nombre y firma)', '______________']], pie: 'Guarda esta nota con la factura.'});
}

/* Cualquiera de los dos documentos, como ticket (80 mm) o como hoja carta. */
let formato = '';
function verDocumento(titulo, nombre, crear, otro) {
  formato ||= innerWidth > 800 ? 'carta' : 'ticket';
  const vestir = n => { n.classList.toggle('carta', formato === 'carta'); return n; };
  const visor = el('div', {class: 'visor'}, vestir(crear()));
  const modo = el('div', {class: 'segmento papel', role: 'group', 'aria-label': 'Tamaño del papel'}, [['ticket', 'Ticket'], ['carta', 'Carta']].map(([k, t]) => boton(t, ev => {
    formato = k;
    modo.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === ev.currentTarget)));
    d.classList.toggle('hoja-carta', k === 'carta');
    vestir(visor.firstChild);
  }, {'aria-pressed': String(k === formato)})));
  const d = el('dialog', {class: 'ventana de-documento', 'aria-label': titulo}, el('header', {}, el('h2', {}, titulo), boton('✕', () => d.close(), {class: 'cerrar', 'aria-label': 'Cerrar'})), modo, visor,
    el('footer', {}, boton('Imprimir', () => imprimir(() => vestir(crear()), nombre, formato)), otro ? boton(otro[0], () => { d.close(); otro[1](); }, {class: 'principal'}) : boton('Listo', () => d.close(), {class: 'principal'})));
  d.classList.toggle('hoja-carta', formato === 'carta');
  d.addEventListener('close', () => { d.remove(); pintar(); });
  document.body.append(d);
  d.showModal();
}
function verFactura(v, cobro) {
  marcar('factura');
  guardar();
  verDocumento('Factura', 'Factura ' + facturaNum(emisorDe(v.emisor), cobro.factura), () => factura(v, cobro), cobro.anulado && saldo(v) > 0 ? ['Hacerla de nuevo', () => registrarCobro(v, cobro)] : null);
}
const verNota = (v, cobro, nota) => verDocumento('Nota de crédito', 'Nota ' + notaNum(emisorDe(v.emisor), nota.numero), () => hojaNota(v, cobro, nota));

function anularFactura(v, cobro) {
  const num = facturaNum(emisorDe(v.emisor), cobro.factura);
  dialogo('Anular factura', [el('p', {class: 'ancho'}, el('b', {}, num + ' · ' + dinero(cobro.monto, v.moneda))),
    lista('Por qué', 'motivo', 'Error en los datos del cliente', ['Error en los datos del cliente', 'Error en el viaje o el precio', 'El viaje no se hizo', 'Factura repetida', 'Otro'].map(x => [x, x])), campo('Detalle', 'detalle', '', {maxlength: 40, placeholder: 'Opcional'}),
    el('p', {class: 'aviso ancho'}, 'El cobro se deshace y el saldo vuelve a ' + dinero(saldo(v) + cobro.monto, v.moneda) + '. La factura no se borra: conserva su número y queda marcada ANULADA.')], f => {
    exigir(!cobro.anulado, 'Esa factura ya está anulada.');
    exigir(!cobro.notas?.length, 'Ya tiene una nota de crédito: no se puede anular.');
    Object.assign(cobro, {doc: docDe(v, cobro), anulado: true, anuladoEl: hoy(), motivo: f.motivo + (f.detalle.trim() ? ': ' + f.detalle.trim() : '')});
    if (v.mes && v.estado !== 'anulado') v.estado = 'confirmado';
    marcar('anula');
  }, 'Anular', () => verFactura(v, cobro));
}
function hacerNota(v, cobro) {
  const e = emisorDe(v.emisor), queda = cobro.monto - devueltoDe(cobro);
  let nota;
  dialogo('Devolver dinero', [el('p', {class: 'ancho'}, 'Se hace una nota de crédito por la factura ', el('b', {}, facturaNum(e, cobro.factura)), '. Puedes devolver hasta ' + dinero(queda, v.moneda) + '.'),
    campo('Cuánto devuelves (' + v.moneda + ')', 'monto', (queda / 100).toFixed(2), {type: 'number', min: 0.01, max: queda / 100, step: 0.01, required: true, inputmode: 'decimal'}),
    lista('Motivo', 'motivo', 'Viaje cancelado', ['Viaje cancelado', 'Rebaja después de facturar', 'Se cobró de más', 'Servicio incompleto'].map(x => [x, x]))], f => {
    const monto = aCentavos(f.monto);
    exigir(monto > 0 && monto <= queda, 'Puedes devolver hasta ' + dinero(queda, v.moneda) + '.');
    exigir(rango(e).vigente, 'Tu CAI venció o se acabó el rango. Pide el siguiente en Mi CAI.');
    e.nota = (e.nota || 0) + 1;
    nota = {numero: e.nota, fecha: hoy(), monto, motivo: f.motivo, autorizado: {cai: e.cai, desde: e.desde, hasta: e.hasta, limite: e.limite}};
    cobro.doc = docDe(v, cobro);
    (cobro.notas ||= []).push(nota);
  }, 'Devolver', () => verNota(v, cobro, nota));
}
function imprimir(hacer, nombre, clase = '') {
  const copia = el('div', {id: 'impresion', class: clase}, hacer()), titulo = document.title;
  document.body.append(copia);
  document.title = nombre;
  window.addEventListener('afterprint', () => { copia.remove(); document.title = titulo; }, {once: true});
  window.print();
}

function verCotizacion(v) {
  const hacer = () => cotizacion(v), nombre = 'Cotización ' + v.numero + ' ' + clienteDe(v.cliente).nombre;
  const d = el('dialog', {class: 'documento', 'aria-label': 'Cotización ' + v.numero}, hacer(), el('div', {class: 'acciones'},
    boton('Imprimir o guardar PDF', () => imprimir(hacer, nombre), {class: 'principal'}), boton('Cerrar', () => d.close())));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}

/* ---------- Pantallas ---------- */
const estadoMes = v => v.estado === 'anulado' ? 'No se cobra' : !saldo(v) ? 'Pagado' : vencido(v) ? 'Vencido' : 'Por cobrar';
function filaViaje(v) {
  return boton([
    el('span', {}, el('strong', {}, clienteDe(v.cliente).nombre), el('small', {}, trayecto(v)), el('small', {}, v.numero + (v.salida ? ' · sale ' + fecha(v.salida) : ''))),
    el('span', {class: 'der'}, el('strong', {}, dinero(v.precio, v.moneda)), el('small', {}, saldo(v) ? 'Debe ' + dinero(saldo(v), v.moneda) : v.estado === 'anulado' ? '' : 'Pagado'), el('span', {class: 'etiqueta ' + (vencido(v) ? 'anulado' : v.estado)}, v.mes ? estadoMes(v) : ESTADOS[v.estado]))
  ], () => { location.hash = 'viaje/' + v.id; }, {class: 'fila'});
}
const cifra = (titulo, valor, clase, nota) => el('div', {class: 'cifra ' + (clase || '')}, el('span', {}, titulo), el('strong', {}, valor), nota ? el('span', {}, nota) : null);

/* ---------- Nuevo viaje: tarjetas a la izquierda, cuenta a la derecha ---------- */
const enBlanco = () => ({emisor: db.emisores[0].id, items: [], ida: true, cliente: '', salida: '', regreso: '', cada: true, pasajeros: 1, impuesto: db.emisores[0].impuesto || 'exento'});
const tarifaDe = id => db.tarifas.find(t => t.id === id);
const sinTildes = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/* Al salir de un campo tocando un botón, se redibuja después del toque: si no, el botón desaparece antes de responder. */
let apretado = false, pendiente = null;
window.addEventListener('mousedown', () => { apretado = true; }, true);
window.addEventListener('mouseup', () => { apretado = false; if (pendiente) setTimeout(() => { pendiente?.(); pendiente = null; }, 0); }, true);
const alSalir = id => { if (apretado) pendiente = () => pintar(); else pintar(id); };
/* Días entre la salida y el regreso, contando los dos. */
const cuantosDias = (a, b) => a && b && b >= a ? Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1 : 1;
/* Cantidad según las fechas: por día cuenta los días; una ruta, un viaje diario o uno solo; la noche del conductor, solo si se queda. */
function segunFechas(l, b = viajeNuevo) {
  const d = cuantosDias(b.salida, b.regreso);
  if (l.tipo === 'dia') return d;
  if (l.tipo === 'ruta') return b.cada ? d : 1;
  return !b.cada && /noche/i.test(l.nombre) ? Math.max(1, d - 1) : null;
}
function contarDias() {
  for (const l of viajeNuevo.items) if (!l.salida) l.n = segunFechas(l) ?? l.n;
}
const totalDe = items => items.reduce((t, l) => t + l.precio * l.n, 0);
/* Tocar otra vez la misma tarjeta suma uno más; tocar otra agrega otro destino. */
function tocar(t) {
  const b = viajeNuevo, ya = b.items.findLast(l => l.tarifa === t.id);
  if (ya) ya.n = Math.min(99, ya.n + 1);
  else {
    b.items.push({id: nuevoId(), tarifa: t.id, tipo: t.tipo, nombre: t.nombre, origen: t.origen, destino: t.destino, ida: t.tipo === 'ruta' && b.ida, n: 1, precio: t.tipo === 'ruta' && b.ida ? t.precio * 2 : t.precio, salida: '', regreso: ''});
    const l = b.items.at(-1);
    l.n = segunFechas(l) ?? 1;
  }
  campana();
  pintar('t-' + t.id);
}
function cambiarIda(l, ida) {
  if (l.ida === ida) return;
  l.precio = ida ? l.precio * 2 : Math.round(l.precio / 2);
  l.ida = viajeNuevo.ida = ida;
  if (!ida && !l.cada) l.regreso = '';
  pintar('ida' + ida + l.id);
}
/* Renglón escrito a mano, o cambios a uno que ya está. */
function editarLinea(l, tipo = l.tipo) {
  const x = l || {tipo, nombre: '', origen: db.tarifas.find(t => t.origen)?.origen || '', destino: '', ida: viajeNuevo.ida, n: segunFechas({tipo, nombre: ''}) ?? 1, precio: 0, salida: '', regreso: ''};
  const ruta = tipo === 'ruta';
  dialogo(l ? 'Cambiar ' + nombreLinea(l) : ruta ? 'Otro viaje' : 'Otro cobro', [
    ruta ? [campo('Desde', 'origen', x.origen, {required: true, maxlength: 60}), campo('Hasta', 'destino', x.destino, {required: true, maxlength: 60}),
      lista('Recorrido', 'ida', x.ida ? '1' : '', [['1', 'Ida y regreso'], ['', 'Solo ida']])]
      : campo('Qué se cobra', 'nombre', x.nombre, {required: true, maxlength: 80, ancho: true, placeholder: 'Peaje, espera, parada…'}),
    campo(tipo === 'dia' ? 'Cuántos días' : 'Cuántas veces', 'n', x.n, {type: 'number', min: 1, max: 99, required: true}),
    campo(ruta ? 'Precio de cada viaje (L)' : 'Precio de cada uno (L)', 'precio', x.precio ? x.precio / 100 : '', {type: 'number', min: 0.01, max: 9999999, step: 0.01, required: true}),
    tipo === 'extra' ? null : campo('Fecha (si es otro día)', 'salida', x.salida, {type: 'date', min: desdeHoy(x.salida)}),
    tipo !== 'extra' ? campo(ruta ? 'Regreso o último día' : 'Último día', 'regreso', x.regreso, {type: 'date', min: desdeHoy(x.regreso)}) : null
  ], f => {
    const datos = {...f, n: Math.min(99, Math.max(1, Math.round(Number(f.n)) || 1)), precio: aCentavos(f.precio)};
    exigir(datos.precio > 0, 'Escribe el precio.');
    exigir(!fechaPasada(f.salida, x.salida) && !fechaPasada(f.regreso, x.regreso), AVISO_FECHA);
    exigir(!f.regreso || (f.salida && f.regreso >= f.salida), 'El regreso no puede ser antes de la salida.');
    exigir(cuantosDias(f.salida, f.regreso) <= 99, 'Son más de 99 días. Para tanto tiempo usa un Contrato mensual.');
    if (ruta) {
      datos.ida = Boolean(f.ida);
      datos.nombre = datos.destino;
    }
    datos.cada = datos.n > 1 && cuantosDias(datos.salida, datos.regreso) > 1;
    if (l) Object.assign(l, datos);
    else viajeNuevo.items.push({origen: '', destino: '', ida: false, salida: '', regreso: '', ...datos, id: nuevoId(), tipo});
  }, l ? 'Guardar' : 'Agregar');
  /* Las fechas propias también ponen la cantidad; después se puede corregir. */
  const form = [...document.querySelectorAll('dialog')].at(-1).querySelector('form').elements;
  if (tipo !== 'extra') for (const k of ['salida', 'regreso']) form[k].addEventListener('change', () => {
    const d = cuantosDias(form.salida.value, form.regreso.value);
    if (form.salida.value >= hoy() && form.regreso.value && d <= 99 && (tipo === 'dia' || viajeNuevo.cada)) form.n.value = d;
  });
}
function renglonNuevo(l) {
  const b = viajeNuevo, quitar = () => { b.items = b.items.filter(x => x !== l); pintar(); };
  const nombre = nombreLinea(l);
  return el('li', {},
    el('div', {class: 'que'}, el('span', {}, nombre, fechasLinea(l) ? el('small', {}, fechasLinea(l)) : null), el('strong', {}, dinero(l.precio * l.n, 'HNL'))),
    l.tipo === 'ruta' ? el('div', {class: 'segmento', role: 'group', 'aria-label': 'Recorrido de ' + nombre}, [[false, 'Solo ida'], [true, 'Ida y regreso']].map(([x, t]) =>
      boton(t, () => cambiarIda(l, x), {id: 'ida' + x + l.id, 'aria-pressed': String(l.ida === x)}))) : null,
    el('div', {class: 'ajuste'},
      el('span', {class: 'paso'}, boton('−', () => { if (l.n > 1) { l.n--; pintar('menos' + l.id); } else quitar(); }, {id: 'menos' + l.id, 'aria-label': 'Quitar uno de ' + nombre}), el('b', {}, String(l.n)),
        boton('+', () => { l.n = Math.min(99, l.n + 1); pintar('mas' + l.id); }, {id: 'mas' + l.id, 'aria-label': 'Agregar otro ' + nombre})),
      el('label', {}, 'Precio c/u', el('input', {type: 'number', id: 'precio' + l.id, min: 0.01, max: 9999999, step: 0.01, inputmode: 'decimal', value: (l.precio / 100).toFixed(2), 'aria-label': 'Precio de cada ' + nombre,
        onchange: e => { const x = aCentavos(e.target.value); if (x > 0 && x <= 999999900) l.precio = x; else decir('Escribe un precio mayor que cero.', true); alSalir('precio' + l.id); }})),
      boton('✎', () => editarLinea(l), {class: 'chico', title: 'Cambiar', 'aria-label': 'Cambiar ' + nombre}), boton('✕', quitar, {class: 'chico', title: 'Quitar', 'aria-label': 'Quitar ' + nombre})));
}
/* Abre un viaje ya guardado en la misma pantalla para cambiar destinos, cantidades y precios. */
function cambiarViaje(v) {
  const [uno, ...otros] = v.lineas?.length ? v.lineas : [{n: 1, precio: v.precio}];
  const items = porLineas(v) ? v.lineas.map(l => ({...l, id: nuevoId()})) : [
    {id: nuevoId(), tipo: v.dias ? 'dia' : 'ruta', nombre: v.dias ? 'Servicio por día' : v.destino, origen: v.origen, destino: v.destino, ida: !v.dias && v.ida, n: uno.n, precio: uno.precio, salida: '', regreso: ''},
    ...otros.map(l => ({id: nuevoId(), tipo: 'extra', origen: '', destino: '', ida: false, salida: '', regreso: '', ...l}))];
  /* La fecha del primer viaje vive en la cuenta, no en el renglón. */
  const primero = items.find(l => l.tipo !== 'extra');
  const cada = primero?.tipo === 'ruta' ? Boolean(primero.cada) : true;
  for (const l of items) if (l === primero || (l.cada && l.salida === v.salida && l.regreso === v.regreso)) { l.salida = l.regreso = ''; delete l.cada; }
  viajeNuevo = {...enBlanco(), editando: v.id, items, emisor: v.emisor, cliente: v.cliente, salida: v.salida || '', regreso: v.regreso || '', cada, pasajeros: v.pasajeros, impuesto: v.impuesto || 'exento'};
  location.hash = 'nuevo';
}
function terminarNuevo(cobrar) {
  const b = viajeNuevo, r = b.items.find(l => l.tipo !== 'extra'), viejo = b.editando && db.viajes.find(v => v.id === b.editando);
  if (!r) return decir('Agrega primero un viaje o un servicio por día.', true);
  if (!b.cliente) { decir('Elige el cliente del viaje.', true); document.getElementById('cliente').focus(); return; }
  const ida = r.tipo === 'ruta' && r.ida;
  const lineas = b.items.map(({id, ...l}) => ({...l})), i = b.items.indexOf(r);
  if (cuantosDias(b.salida, b.regreso) > 1) {
    for (const l of lineas) if (l.tipo !== 'extra' && !l.salida && (b.cada || l.tipo === 'dia')) Object.assign(l, {salida: b.salida, regreso: b.regreso, cada: true});
  }
  if (!lineas[i].salida) {
    lineas[i].salida = b.salida;
    if (ida) lineas[i].regreso = b.regreso;
  }
  /* El viaje principal va primero. */
  lineas.unshift(...lineas.splice(i, 1));
  if (lineas.some(l => l.salida && l.regreso && l.regreso < l.salida) || (b.salida && b.regreso && b.regreso < b.salida)) return decir('El regreso no puede ser antes de la salida.', true);
  const antes = viejo ? [viejo.salida, viejo.regreso, ...(viejo.lineas || []).flatMap(l => [l.salida, l.regreso])] : [];
  if (lineas.some(l => fechaPasada(l.salida, ...antes) || fechaPasada(l.regreso, ...antes))) return decir(AVISO_FECHA, true);
  const datos = {emisor: b.emisor, cliente: b.cliente, origen: r.origen, destino: r.destino, ida, salida: lineas[0].salida, regreso: lineas[0].regreso || '', pasajeros: b.pasajeros, moneda: 'HNL', precio: totalDe(lineas), impuesto: b.impuesto, lineas};
  if (r.tipo === 'dia') datos.dias = r.n;
  let v = viejo;
  if (viejo) {
    if (datos.precio < cobrado(viejo)) return decir('Ya cobraste ' + dinero(cobrado(viejo), 'HNL') + ': el total no puede ser menor.', true);
    delete viejo.dias;
    Object.assign(viejo, datos);
    if (viejo.estado === 'realizado' && saldo(viejo)) viejo.estado = 'confirmado';
  } else v = crearViaje({...datos, conductor: '', vehiculo: '', anticipo: 50});
  if (!guardar()) return;
  viajeNuevo = enBlanco();
  location.hash = 'viaje/' + v.id;
  decir(viejo ? v.numero + ' actualizado' : 'Cotización ' + v.numero + ' guardada');
  if (viejo) return;
  if (cobrar) registrarCobro(v);
  else verCotizacion(v);
}
function pantallaNuevo() {
  viajeNuevo ||= enBlanco();
  const b = viajeNuevo;
  const viejo = b.editando && db.viajes.find(v => v.id === b.editando);
  if (b.editando && !viejo) { viajeNuevo = enBlanco(); return pantallaNuevo(); }
  const tarjetas = db.tarifas.map((t, i) => {
    const n = b.items.reduce((x, l) => x + (l.tarifa === t.id ? l.n : 0), 0);
    const nodo = boton([el('i', {class: 'emoji tono' + (i % 6 + 1), 'aria-hidden': 'true'}, t.emoji), n ? el('b', {class: 'puesto'}, String(n)) : null,
      el('strong', {}, t.nombre), el('span', {}, dinero(t.precio, 'HNL')),
      el('small', {}, t.tipo === 'ruta' ? 'Solo ida, desde ' + t.origen : t.tipo === 'dia' ? 'Por día' : 'Extra')
    ], () => tocar(t), {class: 'producto' + (n ? ' elegido' : ''), id: 't-' + t.id});
    nodo.dataset.texto = sinTildes([t.nombre, t.origen, t.destino].join(' '));
    nodo.dataset.cat = t.cat;
    return nodo;
  });
  const medida = boton([el('i', {class: 'emoji', 'aria-hidden': 'true'}, '🗺️'), el('strong', {}, 'Viaje a la medida'), el('span', {}, 'Tu ruta y tu precio'), el('small', {}, 'En lempiras o dólares')], () => editarViaje(), {class: 'producto medida'});
  const nada = el('p', {class: 'vacio', hidden: true}, 'No hay tarifas con ese nombre. Usa «Viaje a la medida».');
  const filtrar = () => {
    let visibles = 0;
    for (const t of tarjetas) { t.hidden = !(t.dataset.texto.includes(sinTildes(busqueda)) && (categoria === 'Todos' || t.dataset.cat === categoria)); if (!t.hidden) visibles++; }
    nada.hidden = visibles > 0;
  };
  const categorias = ['Todos', ...new Set(db.tarifas.map(t => t.cat))];
  if (!categorias.includes(categoria)) categoria = 'Todos';
  filtrar();

  const r = b.items.find(l => l.tipo !== 'extra'), total = totalDe(b.items), dias = cuantosDias(b.salida, b.regreso);
  const base = b.impuesto === 'gravado' ? Math.round(total / 1.15) : 0;
  const poner = (k, tipo) => ({onchange: e => { b[k] = tipo === 'n' ? Math.min(99, Math.max(1, Math.round(Number(e.target.value)) || 1)) : e.target.value; if (k === 'emisor') b.impuesto = emisorDe(b.emisor).impuesto || 'exento'; alSalir(e.target.id); }});
  /* Al teclear el año pasan valores como 0020: se espera a que esté completo. */
  const ponerFecha = k => {
    const leer = e => {
      const f = e.target.value;
      if (f === b[k]) return;
      if (fechaPasada(f, viejo?.[k])) { decir(AVISO_FECHA, true); f.startsWith('0') || (b[k] = ''); }
      else {
        const habia = cuantosDias(b.salida, b.regreso);
        b[k] = f;
        if (cuantosDias(b.salida, b.regreso) > 99) { b[k] = ''; decir('Son más de 99 días. Para tanto tiempo usa un Contrato mensual.', true); }
        if (cuantosDias(b.salida, b.regreso) !== habia) contarDias();
      }
      alSalir(e.target.id);
    };
    return {onchange: e => { if (!e.target.value.startsWith('0')) leer(e); }, onblur: leer};
  };
  const cliente = el('select', {id: 'cliente', onchange: e => {
    if (e.target.value !== '+') { b.cliente = e.target.value; return; }
    e.target.value = b.cliente;
    editarCliente(null, c => { b.cliente = c.id; });
  }}, el('option', {value: ''}, 'Elige el cliente'), db.clientes.map(c => el('option', {value: c.id}, c.nombre)), el('option', {value: '+'}, '+ Cliente nuevo'));
  cliente.value = b.cliente;
  const quien = el('select', {id: 'emisor', ...poner('emisor')}, db.emisores.map(e => el('option', {value: e.id}, e.nombre)));
  quien.value = b.emisor;
  const cuenta = el('aside', {class: 'cuenta', id: 'cuenta', 'aria-label': 'Viaje en proceso'},
    el('h2', {}, viejo ? 'Cambiando el viaje' : 'Viaje en proceso'), el('p', {class: 'numero'}, viejo ? viejo.numero : numeroViaje(emisorDe(b.emisor))),
    b.items.length ? el('ul', {}, b.items.map(renglonNuevo)) : el('p', {class: 'vacio'}, 'Toca una ruta para empezar. Tócala otra vez para sumar otro viaje.'),
    el('div', {class: 'acciones par mano'}, boton('+ Otro viaje', () => editarLinea(null, 'ruta')), boton('+ Otro cobro', () => editarLinea(null, 'extra'))),
    el('div', {class: 'datos'},
      db.emisores.length > 1 && !viejo?.cobros.length ? el('label', {class: 'ancho'}, 'Factura a nombre de', quien) : null,
      el('label', {class: 'ancho'}, 'Cliente', cliente),
      el('label', {}, 'Salida', el('input', {type: 'date', id: 'salida', value: b.salida, min: desdeHoy(b.salida), ...ponerFecha('salida')})),
      r ? el('label', {}, r.ida ? 'Regreso' : 'Último día', el('input', {type: 'date', id: 'regreso', value: b.regreso, min: b.salida && b.salida > hoy() ? b.salida : desdeHoy(b.regreso), ...ponerFecha('regreso')})) : null,
      dias > 1 ? el('p', {class: 'nota ancho', 'aria-live': 'polite'}, el('b', {}, dias + ' días'), ' · del ' + fecha(b.salida) + ' al ' + fecha(b.regreso)) : null,
      dias > 1 && b.items.some(l => l.tipo === 'ruta' && !l.salida) ? el('div', {class: 'segmento ancho', role: 'group', 'aria-label': 'Viajes en esos días'}, [[true, 'Un viaje cada día'], [false, 'Un solo viaje']].map(([x, t]) =>
        boton(t, () => { b.cada = x; contarDias(); pintar('cada' + x); }, {id: 'cada' + x, 'aria-pressed': String(b.cada === x)}))) : null,
      el('label', {}, 'Pasajeros', el('input', {type: 'number', id: 'pasajeros', min: 1, max: 99, value: b.pasajeros, ...poner('pasajeros', 'n')}))),
    el('div', {class: 'segmento', role: 'group', 'aria-label': 'Impuesto'}, [['exento', 'Exento'], ['gravado', 'ISV 15 %'], ['sin', 'Sin desglosar']].map(([k, t]) =>
      boton(t, () => { b.impuesto = k; pintar('imp-' + k); }, {id: 'imp-' + k, 'aria-pressed': String(b.impuesto === k)}))),
    el('p', {class: 'nota'}, b.impuesto === 'gravado' ? 'Ojo: llevar pasajeros por tierra es exento. Usa 15 % solo si tu contador lo indica.' : 'Llevar pasajeros por tierra es exento de ISV (art. 15 d).'),
    b.impuesto === 'sin' ? null : el('dl', {class: 'impuestos'}, (b.impuesto === 'exento' ? [['Exento', total]] : [['Gravado 15 %', base], ['ISV 15 % (incluido)', total - base]]).map(([k, x]) => el('div', {}, el('dt', {}, k), el('dd', {}, dinero(x, 'HNL'))))),
    el('p', {class: 'total'}, el('span', {}, 'Total'), el('strong', {}, dinero(total, 'HNL'))),
    viejo && cobrado(viejo) ? el('p', {class: 'nota'}, 'Ya cobrado ' + dinero(cobrado(viejo), 'HNL') + ' · quedaría debiendo ' + dinero(Math.max(0, total - cobrado(viejo)), 'HNL')) : null,
    boton(!r ? 'Agrega un viaje' : viejo ? 'Guardar cambios' : 'Confirmar y cobrar', () => terminarNuevo(true), {class: 'principal grande', disabled: !r}),
    viejo ? el('div', {class: 'acciones'}, boton('Cancelar', () => { viajeNuevo = enBlanco(); location.hash = 'viaje/' + viejo.id; }))
      : el('div', {class: 'acciones par'}, boton('Solo cotizar', () => terminarNuevo(false), {disabled: !r}),
        boton('Vaciar', () => { viajeNuevo = enBlanco(); pintar(); }, {disabled: !b.items.length})));
  return [el('h1', {}, viejo ? 'Cambiar ' + viejo.numero : 'Nuevo viaje'), el('div', {class: 'venta'},
    el('div', {},
      el('input', {type: 'search', class: 'buscador', placeholder: 'Buscar destino o servicio', 'aria-label': 'Buscar destino o servicio', value: busqueda, oninput: e => { busqueda = e.target.value; filtrar(); }}),
      el('div', {class: 'chips', role: 'group', 'aria-label': 'Categorías'}, categorias.map((c, i) => boton(c, () => { categoria = c; pintar('cat' + i); }, {id: 'cat' + i, 'aria-pressed': String(c === categoria)}))),
      el('div', {class: 'productos'}, tarjetas, medida,
        boton([el('i', {class: 'emoji', 'aria-hidden': 'true'}, '🏫'), el('strong', {}, 'Contrato mensual'), el('span', {}, 'Colegios y empresas'), el('small', {}, 'Se cobra cada mes')], () => editarContrato(), {class: 'producto medida'})), nada),
    cuenta,
    total ? boton('Ver viaje · ' + dinero(total, 'HNL'), () => document.getElementById('cuenta').scrollIntoView({block: 'start'}), {class: 'principal atajo'}) : null)];
}

/* ---------- Contratos ---------- */
function editarContrato(k) {
  const mes = hoy().slice(0, 7), base = k || {emisor: db.emisores[0].id, cliente: '', servicio: 'Servicio de transporte escolar', destino: '', origen: '', pasajeros: 15, precio: 0, dia: 5, inicio: mes, fin: mes.slice(0, 4) + '-12', impuesto: emisorDe(db.emisores[0].id).impuesto || 'exento'};
  const mesCampo = (t, n, v) => campo(t, n, v, {type: 'month', required: true, pattern: '[0-9]{4}-[0-9]{2}', placeholder: '2027-02'});
  dialogo(k ? 'Editar contrato' : 'Nuevo contrato mensual', [
    db.emisores.length > 1 ? lista('Factura a nombre de', 'emisor', base.emisor, db.emisores.map(e => [e.id, e.nombre])) : el('input', {type: 'hidden', name: 'emisor', value: base.emisor}),
    lista('Cliente', 'cliente', base.cliente, [['', '— nuevo cliente —'], ...db.clientes.map(c => [c.id, c.nombre])]),
    campo('Si es nuevo, escribe su nombre', 'clienteNuevo', '', {placeholder: 'Colegio o empresa'}),
    campo('Qué servicio es (sale en la factura)', 'servicio', base.servicio, {required: true, maxlength: 80, ancho: true}),
    campo('Desde', 'origen', base.origen, {required: true, placeholder: 'Colegio'}), campo('Hasta', 'destino', base.destino, {required: true, placeholder: 'Casas de los alumnos, col. Kennedy'}),
    campo('Pasajeros', 'pasajeros', base.pasajeros, {type: 'number', min: 1, max: 999}),
    campo('Precio por mes (L)', 'precio', base.precio ? base.precio / 100 : '', {type: 'number', min: 0.01, max: 9999999, step: 0.01, required: true}),
    mesCampo('Primer mes', 'inicio', base.inicio), mesCampo('Último mes', 'fin', base.fin),
    campo('Día límite de pago', 'dia', base.dia, {type: 'number', min: 1, max: 28, required: true}),
    lista('Impuesto', 'impuesto', base.impuesto, Object.entries(IMPUESTOS)),
    campo('Conductor', 'conductor', base.conductor), campo('Vehículo o placa', 'vehiculo', base.vehiculo)
  ], f => {
    exigir(f.cliente || f.clienteNuevo.trim(), 'Elige un cliente o escribe su nombre.');
    exigir(/^\d{4}-(0[1-9]|1[0-2])$/.test(f.inicio) && /^\d{4}-(0[1-9]|1[0-2])$/.test(f.fin), 'Escribe los meses así: 2027-02.');
    exigir(f.fin >= f.inicio, 'El último mes no puede ser antes del primero.');
    exigir(mesesEntre(f.inicio, f.fin).at(-1) === f.fin, 'El contrato puede durar hasta 36 meses.');
    const conCobros = k ? mesesDe(k).filter(v => v.cobros.length) : [];
    exigir(!conCobros.length || f.emisor === k.emisor, 'Ya tiene cobros: no se puede cambiar quién factura.');
    exigir(conCobros.every(v => v.mes >= f.inicio && v.mes <= f.fin), 'Hay meses ya cobrados fuera de esas fechas.');
    if (!f.cliente) { f.cliente = nuevoId(); db.clientes.push({id: f.cliente, codigo: codigoCliente(f.clienteNuevo), nombre: f.clienteNuevo.trim()}); }
    delete f.clienteNuevo;
    const datos = {...f, precio: aCentavos(f.precio), dia: Number(f.dia), pasajeros: Number(f.pasajeros || 1)};
    if (k) {
      Object.assign(k, datos);
      /* Lo ya cobrado no cambia; los meses sin cobro toman los datos nuevos. */
      db.viajes = db.viajes.filter(v => v.contrato !== k.id || v.cobros.length || v.gastos.length || (v.mes >= k.inicio && v.mes <= k.fin));
      for (const v of mesesDe(k)) if (!v.cobros.length) Object.assign(v, datosMes(k));
    } else {
      const e = emisorDe(f.emisor);
      e.contrato ||= 1;
      k = {id: nuevoId(), numero: e.sigla + '-CON-' + String(e.contrato++).padStart(4, '0'), fecha: hoy(), activo: true, ...datos};
      db.contratos.push(k);
      location.hash = 'contrato/' + k.id;
    }
    generarMeses();
  });
}
const propuesta = k => { const meses = mesesEntre(k.inicio, k.fin).length; return {...k, meses, precio: k.precio * meses, moneda: 'HNL', anticipo: 0, ida: true, lineas: null}; };
function pantallaContratos() {
  return [el('div', {class: 'titulo'}, el('h1', {}, 'Contratos mensuales'), boton('+ Contrato', () => editarContrato(), {class: 'principal'})),
    el('p', {class: 'sub'}, 'Para colegios y empresas que pagan cada mes. La mensualidad aparece sola al empezar el mes.'),
    db.contratos.length ? db.contratos.map(k => {
      const debe = mesesDe(k).reduce((t, v) => t + saldo(v), 0);
      return boton([el('span', {}, el('strong', {}, clienteDe(k.cliente).nombre), el('small', {}, k.servicio), el('small', {}, k.numero + ' · ' + nombreMes(k.inicio, true) + ' a ' + nombreMes(k.fin, true))),
        el('span', {class: 'der'}, el('strong', {}, dinero(k.precio, 'HNL') + ' al mes'), el('small', {}, debe ? 'Debe ' + dinero(debe, 'HNL') : 'Al día'), el('span', {class: 'etiqueta ' + (k.activo ? 'realizado' : '')}, k.activo ? 'Activo' : 'Terminado'))
      ], () => { location.hash = 'contrato/' + k.id; }, {class: 'fila'});
    }) : el('p', {class: 'vacio'}, 'Todavía no hay contratos.')];
}
function pantallaContrato(k) {
  const hechos = mesesDe(k), debe = hechos.reduce((t, v) => t + saldo(v), 0), pagado = hechos.reduce((t, v) => t + cobrado(v), 0);
  const gana = hechos.reduce((t, v) => t + cobrado(v) - gastos(v), 0);
  return [el('div', {class: 'titulo'}, el('h1', {}, clienteDe(k.cliente).nombre), boton('Editar', () => editarContrato(k))),
    el('p', {class: 'sub'}, k.numero + ' · ' + k.servicio),
    el('div', {class: 'tarjeta'}, el('div', {}, k.origen + ' ⇄ ' + k.destino),
      el('p', {class: 'vacio'}, [k.pasajeros + ' pasajeros', 'Pago a más tardar el día ' + k.dia, IMPUESTOS[k.impuesto], k.conductor && 'Conductor: ' + k.conductor, k.vehiculo].filter(Boolean).join(' · ')),
      el('div', {class: 'acciones'}, boton('Ver propuesta', () => verCotizacion(propuesta(k)), {class: 'principal'}), boton('Editar cliente', () => editarCliente(clienteDe(k.cliente))),
        boton(k.activo ? 'Terminar contrato' : 'Reactivar', () => { if (!k.activo || confirm('Ya no aparecerán meses nuevos. Lo que deben se queda. ¿Terminar?')) { k.activo = !k.activo; generarMeses(); guardar(); pintar(); } }))),
    el('div', {class: 'cifras'}, cifra('Mensualidad', dinero(k.precio, 'HNL')), cifra('Debe hoy', dinero(debe, 'HNL'), hechos.some(vencido) ? 'mal' : debe ? 'ojo' : ''), cifra('Cobrado', dinero(pagado, 'HNL')), cifra('Le queda', dinero(gana, 'HNL'), '', 'Cobrado menos gastos')),
    el('h2', {}, 'Meses'),
    el('div', {class: 'meses'}, mesesEntre(k.inicio, k.fin).map(m => {
      const v = hechos.find(x => x.mes === m), clase = !v ? 'futuro' : v.estado === 'anulado' ? 'libre' : !saldo(v) ? 'pagado' : vencido(v) ? 'vencido' : 'pendiente';
      const ultimo = v?.cobros.filter(x => !x.anulado).at(-1);
      return el('div', {class: 'mes ' + clase}, el('strong', {}, nombreMes(m)), el('small', {}, !v ? 'Todavía no toca' : estadoMes(v) + (saldo(v) && cobrado(v) ? ' · faltan ' + dinero(saldo(v), 'HNL') : '')),
        ultimo?.factura && !saldo(v) ? boton('Ver factura', () => verFactura(v, ultimo)) : v?.estado === 'anulado' || (v && !saldo(v)) ? null
          : !v && !k.activo ? null : boton(v ? 'Cobrar' : 'Cobrar adelantado', () => { const x = cargoDelMes(k, m); registrarCobro(x); }, v ? {class: 'principal'} : {}),
        v ? boton('Detalle', () => { location.hash = 'viaje/' + v.id; }, {class: 'enlace'}) : null);
    }))];
}

/* ---------- Tarifas ---------- */
const TIPOS = {ruta: 'Ruta (precio de solo ida)', dia: 'Servicio por día', extra: 'Extra'};
function editarTarifa(t) {
  dialogo(t ? 'Editar tarifa' : 'Nueva tarifa', [
    campo('Nombre', 'nombre', t?.nombre, {required: true, maxlength: 40, ancho: true}),
    lista('Tipo', 'tipo', t?.tipo || 'ruta', Object.entries(TIPOS)),
    campo('Precio en lempiras', 'precio', t ? t.precio / 100 : '', {type: 'number', min: 0.01, max: 999999, step: 0.01, required: true}),
    campo('Sale desde', 'origen', t?.origen ?? 'Tegucigalpa'), campo('Llega a', 'destino', t?.destino),
    campo('Categoría', 'cat', t?.cat || 'Ciudades', {required: true, maxlength: 20}), campo('Dibujo (emoji)', 'emoji', t?.emoji || '🚐', {maxlength: 8})
  ], f => {
    exigir(f.tipo === 'extra' || f.origen.trim(), 'Escribe de dónde sale.');
    exigir(f.tipo !== 'ruta' || f.destino.trim(), 'Escribe a dónde llega.');
    const datos = {...f, precio: aCentavos(f.precio), destino: f.destino.trim() || (f.tipo === 'dia' ? 'a disposición' : '')};
    t ? Object.assign(t, datos) : db.tarifas.push({id: nuevoId(), ...datos});
  });
}
function pantallaTarifas() {
  return [el('div', {class: 'titulo'}, el('h1', {}, 'Tarifas'), boton('+ Tarifa', () => editarTarifa(), {class: 'principal'})),
    el('p', {class: 'sub'}, 'Estos son los precios que aparecen en Nuevo viaje. Los de ahora son inventados: pon los tuyos.'),
    db.tarifas.map(t => el('div', {class: 'fila'}, el('span', {}, el('strong', {}, t.emoji + ' ' + t.nombre), el('small', {}, t.cat + ' · ' + TIPOS[t.tipo])),
      el('strong', {class: 'der'}, dinero(t.precio, 'HNL')),
      el('span', {class: 'acciones juntas'}, boton('Editar', () => editarTarifa(t)),
        boton('✕', () => { if (confirm('¿Quitar la tarifa «' + t.nombre + '»? Los viajes ya hechos no cambian.')) { db.tarifas.splice(db.tarifas.indexOf(t), 1); guardar(); pintar(); } }, {class: 'peligro', 'aria-label': 'Quitar ' + t.nombre}))))];
}

function pantallaResumen() {
  const activos = db.viajes.filter(v => v.estado !== 'anulado');
  const debe = activos.filter(v => v.estado !== 'cotizado' && saldo(v) > 0);
  const mes = hoy().slice(0, 7);
  const delMes = activos.filter(v => v.estado !== 'cotizado' && (v.salida || v.fecha).startsWith(mes));
  const sinTasa = delMes.some(v => ganancia(v) === null);
  const proximos = activos.filter(v => v.estado !== 'realizado').sort((a, b) => (a.salida || a.mes || '9').localeCompare(b.salida || b.mes || '9'));
  const talonarios = db.emisores.filter(e => e.cai).map(e => {
    const {quedan, dias: d} = rango(e);
    const clase = quedan === 0 || (d !== null && d < 0) ? 'mal' : quedan <= 10 || (d !== null && d <= 30) ? 'ojo' : '';
    return cifra('Facturas disponibles · ' + e.nombre, quedan + ' facturas', clase,
      d === null ? '' : d < 0 ? 'CAI vencido el ' + fecha(e.limite) : 'Vence en ' + d + ' días (' + fecha(e.limite) + '). Pide el nuevo con tiempo.');
  });
  return [el('div', {class: 'titulo'}, el('h1', {}, 'Resumen'), boton('+ Nuevo viaje', () => { location.hash = 'nuevo'; }, {class: 'principal'})),
    el('div', {class: 'cifras'},
      cifra('Por cobrar', porMoneda(debe, saldo), debe.length ? 'ojo' : ''),
      cifra('Viajes y mensualidades del mes', String(delMes.length), '', porMoneda(delMes, v => v.precio - devuelto(v))),
      cifra('Ganancia del mes', dinero(delMes.reduce((s, v) => s + (ganancia(v) || 0), 0), 'HNL'), '', sinTasa ? 'Falta la tasa de cambio en algún viaje' : 'Precio menos gastos'),
      talonarios),
    el('h2', {}, 'Lo que sigue'),
    proximos.length ? proximos.map(filaViaje) : el('p', {class: 'vacio'}, 'No hay viajes pendientes.')];
}

function pantallaViajes() {
  const chips = db.emisores.length < 2 ? null : el('div', {class: 'acciones', role: 'group', 'aria-label': 'Quién factura'}, [['todos', 'Todos'], ...db.emisores.map(e => [e.id, e.nombre])].map(([id, t]) =>
    boton(t, () => { filtro = id; pintar(); }, {'aria-pressed': String(filtro === id)})));
  const visibles = db.viajes.filter(v => !v.mes && (filtro === 'todos' || v.emisor === filtro)).reverse();
  return [el('div', {class: 'titulo'}, el('h1', {}, 'Viajes'), boton('+ Nuevo viaje', () => { location.hash = 'nuevo'; }, {class: 'principal'})),
    chips, el('p', {}), visibles.length ? visibles.map(filaViaje) : el('p', {class: 'vacio'}, 'Todavía no hay viajes.')];
}

function pantallaViaje(v) {
  const c = clienteDe(v.cliente), g = ganancia(v), anulado = v.estado === 'anulado';
  const estado = lista('Estado', 'estado', v.estado, Object.entries(ESTADOS));
  estado.querySelector('select').addEventListener('change', e => { v.estado = e.target.value; guardar(); pintar(); });
  const tasa = campo('Tasa L por USD (para la ganancia)', 'tasa', v.tasa, {type: 'number', min: 0, step: 0.0001});
  tasa.querySelector('input').addEventListener('change', e => { v.tasa = Number(e.target.value) || 0; guardar(); pintar(); });
  const texto = (v.mes ? 'Contrato ' : 'Cotización ') + v.numero + ' — ' + emisorDe(v.emisor).nombre + '\n' + rutas(v).join('\n') + '\nTotal: ' + dinero(v.precio, v.moneda) + (saldo(v) !== v.precio ? '\nSaldo pendiente: ' + dinero(saldo(v), v.moneda) : '');
  return [el('div', {class: 'titulo'}, el('h1', {}, c.nombre), v.mes ? boton('Ver contrato', () => { location.hash = 'contrato/' + v.contrato; }) : boton('Editar', () => editarViaje(v))),
    el('p', {class: 'sub'}, v.numero + ' · ' + emisorDe(v.emisor).nombre),
    el('div', {class: 'tarjeta'}, rutas(v).map(r => el('div', {}, r)), !porLineas(v) && v.lineas?.length > 1 ? el('p', {class: 'vacio'}, 'Incluye: ' + v.lineas.slice(1).map(l => (l.n > 1 ? l.n + ' × ' : '') + l.nombre).join(', ')) : null,
      el('p', {class: 'vacio'}, [v.pasajeros + (v.pasajeros === 1 ? ' pasajero' : ' pasajeros'), v.conductor && 'Conductor: ' + v.conductor, v.vehiculo].filter(Boolean).join(' · ')),
      v.mes ? null : el('div', {class: 'rejilla'}, estado, v.moneda === 'USD' ? tasa : null),
      el('div', {class: 'acciones'}, !v.mes && v.moneda === 'HNL' && !anulado ? boton('Cambiar viajes o precios', () => cambiarViaje(v)) : null, v.mes ? (v.cobros.some(x => !x.anulado) ? null : boton(anulado ? 'Sí cobrar este mes' : 'No cobrar este mes', () => { v.estado = anulado ? 'confirmado' : 'anulado'; guardar(); pintar(); })) : boton('Ver cotización', () => verCotizacion(v), {class: 'principal'}),
        el('a', {class: 'boton', target: '_blank', rel: 'noopener noreferrer', href: 'https://wa.me/' + (c.telefono || '').replace(/\D/g, '') + '?text=' + encodeURIComponent(texto)}, 'Enviar por WhatsApp'),
        boton('Editar cliente', () => editarCliente(c)))),
    el('div', {class: 'cifras'},
      cifra('Precio', dinero(v.precio, v.moneda)), cifra('Cobrado', dinero(cobrado(v), v.moneda), '', devuelto(v) ? 'Devuelto ' + dinero(devuelto(v), v.moneda) : ''),
      cifra('Saldo', dinero(saldo(v), v.moneda), saldo(v) ? 'ojo' : ''),
      cifra('Ganancia', g === null ? '—' : dinero(g, 'HNL'), g !== null && g < 0 ? 'mal' : '', g === null ? 'Escribe la tasa de cambio' : 'Gastos ' + dinero(gastos(v), 'HNL'))),
    el('div', {class: 'tarjeta'}, el('h2', {}, 'Cobros'),
      v.cobros.length ? v.cobros.map(x => el('div', {class: 'fila'},
        el('span', {}, el('strong', {}, dinero(x.monto, v.moneda) + (x.anulado ? ' (anulado)' : '')), el('small', {}, fecha(x.fecha) + ' · ' + x.forma + (x.factura ? ' · Factura ' + facturaNum(emisorDe(v.emisor), x.factura) : ' · sin factura') + (devueltoDe(x) ? ' · Devuelto ' + dinero(devueltoDe(x), v.moneda) : ''))),
        el('span', {class: 'acciones'}, x.factura ? accionesFactura(v, x)
          : x.anulado ? null : boton('Quitar', () => { if (confirm('¿Quitar este cobro?')) { x.anulado = true; if (v.mes) v.estado = 'confirmado'; guardar(); pintar(); } }, {class: 'peligro'})))) : el('p', {class: 'vacio'}, 'Sin cobros.'),
      saldo(v) > 0 && !anulado ? el('div', {class: 'acciones'}, boton('Cobrar ' + dinero(saldo(v), v.moneda), () => registrarCobro(v), {class: 'principal'})) : null),
    el('div', {class: 'tarjeta'}, el('h2', {}, 'Gastos del viaje'),
      v.gastos.length ? el('dl', {}, v.gastos.map(x => el('div', {}, el('dt', {}, x.tipo + (x.detalle ? ' · ' + x.detalle : '')),
        el('dd', {}, dinero(x.monto, 'HNL') + ' ', boton('✕', () => { if (confirm('¿Quitar este gasto?')) { v.gastos.splice(v.gastos.indexOf(x), 1); guardar(); pintar(); } }, {'aria-label': 'Quitar gasto ' + x.tipo}))))) : el('p', {class: 'vacio'}, 'Anota combustible, peajes y viáticos para saber cuánto quedó.'),
      el('div', {class: 'acciones'}, boton('+ Gasto', () => agregarGasto(v))))];
}

/* ---------- Facturas, libro de ventas y CAI ---------- */
function tabla(titulos, filas, vacio) {
  if (!filas.length) return el('p', {class: 'vacio'}, vacio);
  return el('div', {class: 'tabla'}, el('table', {}, el('thead', {}, el('tr', {}, titulos.map(t => el('th', {scope: 'col'}, t)))),
    el('tbody', {}, filas.map(f => el('tr', {}, f.map((c, i) => el('td', {'data-t': titulos[i]}, c)))))));
}
/* Todas las facturas, la última primero. */
const facturadas = () => db.viajes.flatMap(v => v.cobros.filter(c => c.factura).map(c => [v, c])).sort(([a, x], [b, y]) => a.emisor === b.emisor ? y.factura - x.factura : a.emisor.localeCompare(b.emisor));
function accionesFactura(v, c) {
  const num = facturaNum(emisorDe(v.emisor), c.factura), uno = (t, f) => boton(t, f, {'aria-label': t + ' ' + num});
  return [uno('Ver', () => verFactura(v, c)), !c.anulado && devueltoDe(c) < c.monto ? uno('Devolver', () => hacerNota(v, c)) : null, !c.anulado && !c.notas?.length ? uno('Anular', () => anularFactura(v, c)) : null];
}
const estadoFactura = (v, c) => c.anulado ? el('span', {class: 'etiqueta anulado'}, 'Anulada') : devueltoDe(c) ? el('span', {class: 'etiqueta ojo'}, 'Devuelto ' + dinero(devueltoDe(c), v.moneda)) : el('span', {class: 'etiqueta realizado'}, 'Completa');
function pantallaFacturas() {
  const todas = facturadas();
  const notas = todas.flatMap(([v, c]) => (c.notas || []).map(n => [v, c, n])).reverse();
  return [el('div', {class: 'titulo'}, el('h1', {}, 'Facturas'), boton('+ Nuevo viaje', () => { location.hash = 'nuevo'; }, {class: 'principal'})),
    el('p', {class: 'sub'}, el('b', {}, 'Devolver'), ': regresas dinero y haces una nota de crédito. ', el('b', {}, 'Anular'), ': la factura salió con un error. La factura sale al cobrar un viaje o una mensualidad.'),
    tabla(['Factura', 'Fecha', 'Cliente', 'Por', 'Total', 'Estado', ''], todas.map(([v, c]) => [facturaNum(emisorDe(v.emisor), c.factura), fecha(c.fecha), docDe(v, c).cliente.nombre, boton(v.numero, () => { location.hash = 'viaje/' + v.id; }, {class: 'enlace', 'aria-label': 'Abrir ' + v.numero}), dinero(c.monto, v.moneda), estadoFactura(v, c), el('span', {class: 'acciones juntas'}, accionesFactura(v, c))]), 'Cobra un viaje y la factura aparece aquí.'),
    notas.length ? [el('h2', {}, 'Notas de crédito'), tabla(['Nota', 'Fecha', 'Factura', 'Motivo', 'Total', ''], notas.map(([v, c, n]) => [notaNum(emisorDe(v.emisor), n.numero), fecha(n.fecha), facturaNum(emisorDe(v.emisor), c.factura), n.motivo, dinero(n.monto, v.moneda), boton('Ver', () => verNota(v, c, n), {'aria-label': 'Ver ' + notaNum(emisorDe(v.emisor), n.numero)})]))] : null];
}
/* Una fila por documento: la anulada va en cero y la nota resta. */
function libro() {
  return facturadas().reverse().flatMap(([v, c]) => {
    const e = emisorDe(v.emisor), doc = docDe(v, c), base = {cliente: doc.cliente.nombre, documento: doc.cliente.rtn || '', moneda: v.moneda};
    return [{...base, fecha: c.fecha, tipo: 'Factura', numero: facturaNum(e, c.factura), estado: c.anulado ? 'Anulada' : 'Vigente', ...desglose(c.anulado ? 0 : c.monto, doc.impuesto)},
      ...(c.notas || []).map(n => ({...base, fecha: n.fecha, tipo: 'Nota de crédito', numero: notaNum(e, n.numero), estado: 'Vigente', ...desglose(-n.monto, doc.impuesto)}))];
  }).sort((a, b) => a.fecha.localeCompare(b.fecha));
}
function libroCSV() {
  const texto = t => '"' + String(t).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"', plata = c => (c / 100).toFixed(2);
  const filas = libro(), claves = ['exento', 'gravado', 'isv', 'sin', 'total'];
  return [['Fecha', 'Documento', 'Número', 'Cliente', 'RTN o identidad', 'Estado', 'Moneda', 'Exento', 'Gravado 15 %', 'ISV 15 %', 'Sin desglosar', 'Total'].map(texto).join(','),
    ...filas.map(f => [fecha(f.fecha), f.tipo, f.numero, f.cliente, f.documento, f.estado, f.moneda].map(texto).concat(claves.map(k => plata(f[k]))).join(',')),
    ...[...new Set(filas.map(f => f.moneda))].map(m => ['PRÁCTICA · SIN VALIDEZ FISCAL', '', '', '', '', 'TOTAL', m].map(texto).concat(claves.map(k => plata(filas.filter(f => f.moneda === m).reduce((t, f) => t + f[k], 0)))).join(','))].join('\r\n');
}
function descargarLibro() {
  const url = URL.createObjectURL(new Blob(['\ufeff' + libroCSV()], {type: 'text/csv;charset=utf-8'}));
  el('a', {href: url, download: 'libro-de-ventas-transporte.csv'}).click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  decir('Libro descargado. Se abre en Excel.');
}
const LOGOS = ['🚐', '🚌', '🚕', '🚗', '🚙', '🛻', '🚚', '✈️'];
function editarEmisor(e) {
  dialogo('Datos de tu negocio', [el('p', {class: 'ancho'}, DEMO ? 'Así salen arriba en tu factura. En la práctica el RTN va en equis: no escribas el tuyo.' : 'Así salen arriba en tu factura.'),
    campo('Nombre del negocio', 'nombre', e.nombre, {required: true, maxlength: 60, ancho: true}), campo('Dirección', 'direccion', e.direccion, {maxlength: 90, ancho: true}), campo('Teléfono', 'telefono', e.telefono, {maxlength: 20}), campo('Correo', 'correo', e.correo, {maxlength: 60}),
    lista('Logo de práctica', 'logo', e.logo || LOGOS[0], LOGOS.map(x => [x, x]))], f => { exigir(f.nombre.trim(), 'Escribe el nombre del negocio.'); Object.assign(e, f, {nombre: f.nombre.trim()}); });
}
function tarjetaCai(e) {
  const a = rango(e), usadas = Math.max(0, e.siguiente - e.desde), total = e.hasta - e.desde + 1;
  if (!e.cai) return el('section', {class: 'tarjeta'}, el('h2', {}, 'Tu autorización para facturar'), el('p', {class: 'aviso'}, 'Todavía no hay CAI. Escríbelo en Ajustes.'));
  const pedible = !e.proximo && (!a.vigente || a.dias !== null && a.dias <= 60);
  const [bien, texto] = !a.vigente ? [false, a.vencido ? 'Venció el ' + fecha(e.limite) + '. No puedes facturar hasta tener otro.' : 'Usaste todo el rango. No puedes facturar hasta tener otro.']
    : e.proximo ? [true, 'Ya tienes el siguiente rango: del ' + e.proximo.desde + ' al ' + e.proximo.hasta + '. Entra solo cuando este se acabe o venza.']
    : a.dias === null ? [true, 'Vigente.'] : [a.dias > 60, 'Vence en ' + a.dias + ' días.' + (a.dias <= 60 ? ' Ya puedes pedir el siguiente.' : '')];
  const barra = el('div', {class: 'medidor', role: 'img', 'aria-label': 'Usadas ' + usadas + ' de ' + total}, el('i', {}));
  barra.firstChild.style.width = Math.max(2, usadas / total * 100) + '%';
  const par = (k, x) => el('div', {}, el('dt', {}, k), el('dd', {}, x));
  return el('section', {class: 'tarjeta'}, el('h2', {}, 'Tu autorización para facturar'), el('p', {class: 'estado' + (bien ? '' : ' falta')}, texto),
    el('dl', {}, par('CAI', e.cai), par('Sigue la factura', a.vigente ? facturaNum(e, e.siguiente) : '—'), par('Rango autorizado', 'Del ' + e.desde + ' al ' + e.hasta), par('Fecha límite', fecha(e.limite)), e.sinUsar ? par('Quedaron sin usar', e.sinUsar + ' · se avisan al SAR') : null),
    barra, el('p', {class: 'sub'}, 'Usadas ' + usadas + ' de ' + total + '.'),
    DEMO ? el('div', {class: 'acciones'}, boton('Pedir el siguiente rango', () => {
      e.proximo = {desde: e.hasta + 1, hasta: e.hasta + 50, limite: masDias(hoy(), 365)};
      rango(e); guardar(); pintar(); decir('Rango de práctica listo. De verdad se pide en la Oficina Virtual del SAR.');
    }, {class: 'principal', disabled: !pedible}), a.vigente ? boton('¿Y si se vence?', () => { e.limite = masDias(hoy(), -1); e.proximo = null; guardar(); pintar(); decir('Hicimos como si el CAI hubiera vencido. Intenta facturar y después pide otro rango.'); }) : null)
      : el('div', {class: 'acciones'}, el('a', {class: 'boton', href: '#ajustes'}, 'Cambiar CAI y rango')),
    DEMO ? el('p', {}, el('a', {href: 'autoimpresor.html', target: '_blank', rel: 'noopener'}, 'Cómo se saca el CAI de verdad')) : null);
}
function pantallaFiscal() {
  const filas = libro(), suma = k => porMoneda(filas, f => f[k]);
  const negocio = e => el('section', {class: 'tarjeta'}, el('h2', {}, 'Datos de tu negocio'), el('div', {class: 'muestra-emisor'}, el('div', {class: 'emisor'}, el('i', {'aria-hidden': 'true'}, e.logo || '🚐'), el('h3', {}, e.nombre), el('p', {}, 'RTN ' + (e.rtn || 'XXXXXXXXXXXXXX')), el('p', {}, e.direccion || ''), el('p', {}, [e.telefono && 'Tel. ' + e.telefono, e.correo].filter(Boolean).join(' · ')))),
    boton('Cambiar datos y logo', () => editarEmisor(e), {class: 'principal'}));
  return [el('div', {class: 'titulo'}, el('h1', {}, 'Mi CAI')), db.emisores.map(e => el('div', {class: 'dos'}, tarjetaCai(e), negocio(e))),
    el('h2', {}, 'Libro de ventas'),
    el('div', {class: 'cifras'}, cifra('Facturado', suma('total'), '', filas.length + (filas.length === 1 ? ' documento' : ' documentos')), cifra('ISV que cobraste', suma('isv')), cifra('Exento', suma('exento'))),
    el('div', {class: 'titulo'}, el('p', {class: 'sub'}, 'Las anuladas salen en cero y las notas de crédito restan.'), boton('Descargar para el contador', descargarLibro, {class: 'principal', disabled: !filas.length})),
    tabla(['Documento', 'Fecha', 'Cliente', 'Estado', 'Exento', 'Gravado', 'ISV', 'Total'], filas.reverse().map(f => [el('span', {}, f.numero, el('small', {}, f.tipo)), fecha(f.fecha), f.cliente, el('span', {class: 'etiqueta ' + (f.estado === 'Anulada' ? 'anulado' : 'realizado')}, f.estado), dinero(f.exento, f.moneda), dinero(f.gravado, f.moneda), dinero(f.isv, f.moneda), dinero(f.total, f.moneda)]), 'Cada factura, nota y anulación aparece aquí sola.')];
}

function pantallaClientes() {
  return [el('div', {class: 'titulo'}, el('h1', {}, 'Clientes'), boton('+ Cliente', () => editarCliente(), {class: 'principal'})),
    db.clientes.length ? db.clientes.map(c => {
      const suyos = db.viajes.filter(v => v.cliente === c.id && v.estado !== 'anulado' && v.estado !== 'cotizado');
      return boton([el('span', {}, el('strong', {}, c.nombre), el('small', {}, [c.codigo, c.rtn ? 'RTN ' + c.rtn : 'Falta RTN', c.contacto, c.telefono].filter(Boolean).join(' · '))),
        el('span', {class: 'der'}, el('small', {}, 'Debe'), el('strong', {}, porMoneda(suyos, saldo)))], () => editarCliente(c), {class: 'fila'});
    }) : el('p', {class: 'vacio'}, 'Sin clientes.')];
}

function descargarRespaldo() {
  const a = el('a', {href: URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], {type: 'application/json'})), download: 'transporte-respaldo-' + hoy() + '.json'});
  a.click();
  URL.revokeObjectURL(a.href);
  db.respaldo = hoy();
  guardar();
  pintar();
}

function pantallaAjustes() {
  const bloques = db.emisores.map(e => {
    const form = el('form', {class: 'tarjeta', onsubmit: ev => {
      ev.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      for (const k of ['desde', 'hasta', 'siguiente']) f[k] = Number(f[k]) || 0;
      if (f.cai && !(f.desde > 0 && f.hasta >= f.desde && f.siguiente >= f.desde && f.siguiente <= f.hasta + 1)) return decir('Revisa la numeración: la siguiente debe estar dentro del rango.', true);
      Object.assign(e, f);
      if (guardar()) { viajeNuevo = null; pintar(); decir('Guardado.'); }
    }}, el('h2', {}, e.nombre), el('div', {class: 'rejilla'},
      campo('Nombre que factura', 'nombre', e.nombre, {required: true, ancho: true}), campo('R.T.N.', 'rtn', e.rtn), campo('Teléfono', 'telefono', e.telefono), campo('Correo', 'correo', e.correo, {type: 'email'}),
      campo('Dirección', 'direccion', e.direccion, {ancho: true}), campo('Lema, debajo del nombre', 'lema', e.lema), campo('Ciudad', 'ciudad', e.ciudad),
      campo('Vehículo habitual (sale en la cotización)', 'unidad', e.unidad, {ancho: true}), campo('Forma de pago (sale en la cotización)', 'cuenta', e.cuenta, {ancho: true, placeholder: 'Transferencia bancaria a cuenta de…'}),
      el('label', {class: 'ancho'}, 'Texto de presentación de la cotización', el('textarea', {name: 'presentacion', rows: 3, maxlength: 900}, e.presentacion || PRESENTACION)),
      campo('Siglas de cotización', 'sigla', e.sigla, {required: true, maxlength: 6}),
      campo('CAI', 'cai', e.cai, {ancho: true}), campo('Prefijo de factura', 'prefijo', e.prefijo),
      campo('Primera del rango', 'desde', e.desde || '', {type: 'number', min: 1}), campo('Última del rango', 'hasta', e.hasta || '', {type: 'number', min: 1}),
      campo('Siguiente a usar', 'siguiente', e.siguiente || '', {type: 'number', min: 1}), campo('Fecha límite de emisión', 'limite', e.limite, {type: 'date'}),
      lista('Impuesto por defecto', 'impuesto', e.impuesto || 'exento', Object.entries(IMPUESTOS))),
    el('div', {class: 'acciones'}, el('button', {type: 'submit', class: 'principal'}, 'Guardar')));
    return form;
  });
  const archivo = el('input', {type: 'file', accept: '.json,application/json', onchange: async e => {
    try {
      const datos = JSON.parse(await e.target.files[0].text());
      exigir(valido(datos), 'Ese archivo no es un respaldo de este módulo.');
      if (!confirm('Se reemplaza todo lo que hay ahora. ¿Continuar?')) return;
      db = datos; preparar(); guardar(); pintar(); decir('Respaldo cargado.');
    } catch (err) { decir(err.message, true); }
  }});
  if (DEMO) return [el('h1', {}, 'Ajustes'), bloques];
  return [el('h1', {}, 'Ajustes'),
    el('div', {class: 'tarjeta'}, el('h2', {}, 'Respaldo'),
      el('p', {class: 'aviso'}, 'Los datos viven solo en este navegador. Descarga un respaldo cada semana. Último: ' + (db.respaldo ? fecha(db.respaldo) : 'nunca') + '.'),
      el('div', {class: 'acciones'}, boton('Descargar respaldo', descargarRespaldo, {class: 'principal'})),
      el('label', {}, 'Cargar un respaldo', archivo),
      el('div', {class: 'acciones'}, boton('Borrar viajes, contratos y clientes', () => {
        if (confirm('Se borran todos los viajes, contratos y clientes. ¿Continuar?')) { db.viajes = []; db.clientes = []; db.contratos = []; guardar(); pintar(); }
      }, {class: 'peligro'}))),
    bloques];
}

function pintar(foco) {
  const [ruta, id] = location.hash.slice(1).split('/');
  const viaje = ruta === 'viaje' && db.viajes.find(v => v.id === id);
  const contrato = ruta === 'contrato' && contratoDe(id);
  const pantallas = {nuevo: pantallaNuevo, viajes: pantallaViajes, contratos: pantallaContratos, facturas: pantallaFacturas, fiscal: pantallaFiscal, clientes: pantallaClientes, tarifas: pantallaTarifas, resumen: pantallaResumen, ajustes: pantallaAjustes};
  const actual = viaje ? (viaje.mes ? 'contratos' : 'viajes') : contrato ? 'contratos' : Object.hasOwn(pantallas, ruta) ? ruta : 'nuevo';
  document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === '#' + actual ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.getElementById('negocio').textContent = db.emisores[0].nombre;
  const sinCai = db.emisores.some(e => e.cai && !rango(e).vigente);
  const avisoCai = db.emisores.some(e => { const a = rango(e); return e.cai && !e.proximo && (!a.vigente || a.dias !== null && a.dias <= 60); });
  document.querySelector('nav a[href="#fiscal"]').classList.toggle('pide', avisoCai);
  app.replaceChildren(...[guia(), sinCai && actual !== 'fiscal' ? el('p', {class: 'aviso'}, 'Tu CAI venció o se acabó: puedes anotar pagos, pero no facturar. ', el('a', {href: '#fiscal'}, 'Pedir otro rango')) : null, viaje ? pantallaViaje(viaje) : contrato ? pantallaContrato(contrato) : pantallas[actual]()].flat(Infinity).filter(Boolean));
  if (typeof foco === 'string') document.getElementById(foco)?.focus({preventScroll: true});
}

/* Datos inventados para arrancar. */
function tarifasEjemplo() {
  const T = 'Tegucigalpa';
  return [
    ['San Pedro Sula', 'ruta', 'Ciudades', '🏙️', 460000, 'San Pedro Sula'], ['Comayagua', 'ruta', 'Ciudades', '⛪', 220000, 'Comayagua'],
    ['La Ceiba', 'ruta', 'Ciudades', '🏖️', 750000, 'La Ceiba'], ['Choluteca', 'ruta', 'Ciudades', '🌞', 320000, 'Choluteca'],
    ['Aeropuerto Palmerola', 'ruta', 'Aeropuertos', '✈️', 250000, 'Aeropuerto Palmerola'], ['Aeropuerto Toncontín', 'ruta', 'Aeropuertos', '🛫', 90000, 'Aeropuerto Toncontín'],
    ['Frontera Las Manos', 'ruta', 'Fronteras', '🛂', 320000, 'Frontera Las Manos'], ['Frontera El Amatillo', 'ruta', 'Fronteras', '🛃', 340000, 'Frontera El Amatillo'],
    ['Día completo en la ciudad', 'dia', 'Por día', '🗓️', 350000, 'a disposición'],
    ['Hora de espera', 'extra', 'Extras', '⏱️', 25000, ''], ['Parada extra', 'extra', 'Extras', '📍', 20000, ''], ['Noche del conductor', 'extra', 'Extras', '🌙', 90000, ''], ['Equipaje extra', 'extra', 'Extras', '🧳', 15000, '']
  ].map(([nombre, tipo, cat, emoji, precio, destino], i) => ({id: 'r' + i, nombre, tipo, cat, emoji, precio, origen: tipo === 'extra' ? '' : T, destino}));
}
function ejemplo() {
  const en = n => { const d = new Date(Date.parse(hoy()) + n * 86400000); return d.toISOString().slice(0, 10); };
  const mes = n => { const [y, m] = hoy().split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
  const k = {id: 'k1', numero: 'EJ-CON-0001', fecha: mes(-2) + '-01', activo: true, emisor: 'e1', cliente: 'c2', servicio: 'Servicio de transporte escolar', origen: 'Colegio Ejemplo', destino: 'Casas de los alumnos', pasajeros: 15, conductor: '', vehiculo: '', precio: 1800000, dia: 20, inicio: mes(-2), fin: mes(7), impuesto: 'exento'};
  const pagado = (n, factura) => ({id: 'k1m' + factura, numero: k.numero, contrato: k.id, mes: mes(n), fecha: mes(n) + '-01', ida: true, moneda: 'HNL', anticipo: 0, estado: 'realizado', ...datosMes(k),
    gastos: [{id: 'kg' + factura, tipo: 'Combustible', detalle: '', monto: 600000}], cobros: [{id: 'kp' + factura, fecha: mes(n) + '-05', forma: 'Transferencia', monto: k.precio, factura}]});
  return {inicio: Date.now(), contratos: [k],
    emisores: [{id: 'e1', nombre: 'Transportes Ejemplo', sigla: 'EJ', rtn: 'XXXX-XXXX-XXXXXX', direccion: 'Tegucigalpa (dirección de ejemplo)', correo: 'correo@ejemplo.hn', telefono: 'XXXX-XXXX', cuenta: 'Transferencia bancaria a cuenta de Banco XXXX',
      lema: 'Servicio de transporte privado de personal', ciudad: 'Tegucigalpa, M.D.C., Honduras', unidad: 'Microbús de techo alto, modelo XXXX',
      cai: 'XXXXXX-XXXXXX-XXXXXX-XXXXXX-XXXXXX-XX', prefijo: 'XXX-XXX-01-', desde: 1, hasta: 50, siguiente: 4, limite: en(45), impuesto: 'exento', cotizacion: 2, contrato: 2}],
    clientes: [{id: 'c1', nombre: 'Empresa Ejemplo S.A.', rtn: 'XXXX-XXXX-XXXXXX', direccion: '', contacto: '', telefono: ''}, {id: 'c2', nombre: 'Colegio Ejemplo', rtn: 'XXXX-XXXX-XXXXXX', direccion: '', contacto: '', telefono: ''}],
    viajes: [{id: 'v1', numero: 'EJ-TRP-0001', emisor: 'e1', cliente: 'c1', fecha: en(0), salida: en(3), regreso: en(4), origen: 'Tegucigalpa', destino: 'San Pedro Sula', ida: true,
      pasajeros: 4, conductor: '', vehiculo: '', moneda: 'HNL', precio: 920000, anticipo: 50, impuesto: 'exento', estado: 'confirmado', gastos: [{id: 'g1', tipo: 'Combustible', detalle: '', monto: 250000}],
      cobros: [{id: 'p1', fecha: en(0), forma: 'Transferencia', monto: 460000, factura: 3}]}, pagado(-2, 1), pagado(-1, 2)]};
}
const cronometro = ms => String(Math.floor(ms / 60000)).padStart(2, '0') + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
function tic() {
  let ms = HORA - (Date.now() - db.inicio);
  if (ms <= 0) {
    empezarDeCero('Se cumplió la hora. La demo empezó de nuevo.');
    ms = HORA;
  }
  const marca = document.getElementById('cuenta-atras');
  if (marca) marca.textContent = cronometro(ms);
}
function preparar() {
  if (!Array.isArray(db.tarifas)) db.tarifas = tarifasEjemplo();
  if (!Array.isArray(db.contratos)) {
    db.contratos = [];
    for (const e of db.emisores) if (e.impuesto === 'gravado') e.impuesto = 'exento';
  }
  generarMeses();
  for (const c of db.clientes) c.codigo ||= codigoCliente(c.nombre);
  viajeNuevo = null;
}
function empezarDeCero(texto) {
  document.querySelectorAll('dialog').forEach(d => d.close());
  db = ejemplo(); preparar(); guardar(); location.hash = 'nuevo'; pintar(); decir(texto);
}
function iniciar() {
  try { db = JSON.parse(almacen().getItem(CLAVE)); }
  catch { app.replaceChildren(el('p', {class: 'aviso'}, 'No se pueden leer los datos guardados. Revisa que el navegador permita almacenamiento.')); return; }
  if (!valido(db)) db = ejemplo();
  preparar();
  guardar();
  const sonido = document.getElementById('sonido');
  const rotular = () => { sonido.replaceChildren(conSonido() ? '🔔' : '🔕', el('span', {class: 'largo'}, conSonido() ? ' Sonido' : ' Silencio')); sonido.setAttribute('aria-label', 'Sonido'); sonido.setAttribute('aria-pressed', String(conSonido())); };
  sonido.addEventListener('click', () => { try { sessionStorage.setItem('legacy.sonido', conSonido() ? 'no' : 'si'); } catch { /* sin almacenamiento */ } rotular(); campana(); });
  rotular();
  document.getElementById('de-cero')?.addEventListener('click', () => { if (confirm('Se borran los viajes de práctica. ¿Continuar?')) empezarDeCero('Práctica reiniciada.'); });
  window.addEventListener('hashchange', () => { pintar(); window.scrollTo(0, 0); });
  window.addEventListener('storage', e => { if (e.key === CLAVE) location.reload(); });
  pintar();
  if (DEMO) { db.inicio ||= Date.now(); tic(); setInterval(tic, 1000); }
}
iniciar();
