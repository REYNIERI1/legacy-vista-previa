'use strict';
/* Reglas del negocio de práctica. Sin DOM. El estado se reconstruye desde un diario
   de movimientos y todos los importes van en centavos. */
const RUBROS = {
  cafeteria: {
    nombre: 'Cafetería', negocio: 'Café La Cumbre', fondo: 50000,
    productos: [
      ['Café americano', 3500, 900, 40, '☕', 'Bebidas', 15],
      ['Café con leche', 4500, 1500, 30, '🥛', 'Bebidas', 15],
      ['Capuchino', 6000, 2000, 25, '☕', 'Bebidas', 15],
      ['Baleada sencilla', 3000, 1400, 20, '🫓', 'Comida', 15],
      ['Pan de banano', 4500, 2200, 6, '🍞', 'Repostería', 15],
      ['Semita', 2000, 900, 12, '🥐', 'Repostería', 15],
      ['Jugo natural', 4000, 1800, 10, '🧃', 'Bebidas', 15],
      ['Agua 600 ml', 2000, 1100, 24, '💧', 'Bebidas', 15]
    ],
    clientes: ['Doña Carmen (oficina)', 'Taller Don Luis'], proveedores: ['Tostaduría local', 'Panadería de la esquina']
  },
  pulperia: {
    nombre: 'Pulpería / Súper', negocio: 'Pulpería San José', fondo: 80000,
    productos: [
      ['Frijoles 2 lb', 6400, 5200, 15, '🫘', 'Abarrotes', 0],
      ['Arroz 5 lb', 8500, 7000, 12, '🍚', 'Abarrotes', 0],
      ['Leche 1 litro', 3600, 3000, 6, '🥛', 'Lácteos', 0],
      ['Huevos (cartón)', 13500, 11500, 8, '🥚', 'Lácteos', 0],
      ['Tortillas 12 u', 2400, 1700, 20, '🫓', 'Abarrotes', 0],
      ['Refresco 3 L', 5500, 4400, 10, '🥤', 'Bebidas', 15],
      ['Aceite 1 litro', 6200, 5100, 9, '🛢️', 'Abarrotes', 15],
      ['Jabón de baño', 2200, 1600, 24, '🧼', 'Limpieza', 15]
    ],
    clientes: ['Don Ramón', 'Niña Gloria'], proveedores: ['Distribuidora del Centro', 'Lácteos del Valle']
  },
  ferreteria: {
    nombre: 'Ferretería', negocio: 'Ferretería El Progreso', fondo: 100000,
    productos: [
      ['Cemento 42.5 kg', 24000, 21000, 30, '🧱', 'Construcción', 15],
      ['Tubo PVC 1/2" 2 m', 9800, 6800, 25, '🚰', 'Plomería', 15],
      ['Codo PVC 1/2"', 1300, 700, 80, '🔩', 'Plomería', 15],
      ['Pegamento PVC', 7450, 5200, 12, '🧴', 'Plomería', 15],
      ['Clavo 2" (libra)', 3200, 2200, 40, '📌', 'Construcción', 15],
      ['Cinta aislante', 2500, 1400, 30, '➰', 'Eléctrico', 15],
      ['Foco LED 9 W', 6500, 4100, 5, '💡', 'Eléctrico', 15],
      ['Brocha 3"', 5800, 3600, 14, '🖌️', 'Pintura', 15]
    ],
    clientes: ['Maestro Pedro', 'Constructora Lempira'], proveedores: ['Cementera distribuidora', 'Importadora Ferretera']
  },
  comedor: {
    nombre: 'Restaurante / Comida', negocio: 'Comedor Doña Lucy', fondo: 60000,
    productos: [
      ['Plato típico', 11000, 6000, 20, '🍛', 'Platos', 15],
      ['Pollo con tajadas', 13000, 7000, 18, '🍗', 'Platos', 15],
      ['Baleada especial', 4500, 2100, 30, '🫓', 'Comida rápida', 15],
      ['Enchiladas (3)', 9000, 4500, 12, '🌮', 'Comida rápida', 15],
      ['Sopa de res', 12000, 6500, 6, '🍲', 'Platos', 15],
      ['Licuado de fresa', 3500, 1500, 20, '🍓', 'Bebidas', 15],
      ['Refresco natural', 2500, 900, 30, '🥤', 'Bebidas', 15],
      ['Flan', 4000, 1800, 8, '🍮', 'Postres', 15]
    ],
    clientes: ['Oficina de enfrente', 'Don Marvin'], proveedores: ['Mercado central', 'Carnicería La Res']
  },
  farmacia: {
    nombre: 'Farmacia', negocio: 'Farmacia Santa Ana', fondo: 80000,
    productos: [
      ['Acetaminofén x10', 2800, 1600, 40, '💊', 'Medicamentos', 0],
      ['Suero oral', 2500, 1400, 30, '🧂', 'Medicamentos', 0],
      ['Jarabe para la tos', 9500, 6200, 9, '🧴', 'Medicamentos', 0],
      ['Antiácido x12', 4200, 2600, 18, '💊', 'Medicamentos', 0],
      ['Alcohol 250 ml', 3000, 1800, 22, '🧪', 'Cuidado', 15],
      ['Gasas estériles', 4500, 2700, 5, '🩹', 'Cuidado', 15],
      ['Termómetro', 16500, 11000, 6, '🌡️', 'Equipo', 15],
      ['Protector solar', 21000, 15000, 7, '🧴', 'Cuidado', 15]
    ],
    clientes: ['Niña Rosa', 'Clínica del barrio'], proveedores: ['Droguería mayorista', 'Distribuidora médica']
  },
  taller: {
    nombre: 'Repuestos / Taller', negocio: 'Repuestos El Pistón', fondo: 100000,
    productos: [
      ['Pastillas de freno', 105000, 72000, 10, '🛞', 'Frenos', 15],
      ['Aceite 20W-50 (litro)', 15000, 10500, 30, '🛢️', 'Lubricantes', 15],
      ['Filtro de aceite', 18000, 11000, 15, '⚙️', 'Motor', 15],
      ['Bujía', 9500, 5500, 24, '🔌', 'Motor', 15],
      ['Batería 12 V', 245000, 190000, 4, '🔋', 'Eléctrico', 15],
      ['Refrigerante 1 gal', 32000, 22000, 9, '🧊', 'Lubricantes', 15],
      ['Mano de obra (hora)', 30000, 15000, 99, '🔧', 'Servicios', 15],
      ['Foco de vehículo', 12000, 7000, 5, '💡', 'Eléctrico', 15]
    ],
    clientes: ['Don Chepe (taxi)', 'Transportes del Sur'], proveedores: ['Importadora de repuestos', 'Lubricantes HN']
  },
  boutique: {
    nombre: 'Ropa / Boutique', negocio: 'Boutique Bella', fondo: 60000,
    productos: [
      ['Blusa casual', 35000, 21000, 12, '👚', 'Ropa', 15],
      ['Pantalón jean', 65000, 42000, 10, '👖', 'Ropa', 15],
      ['Camiseta', 22000, 12000, 25, '👕', 'Ropa', 15],
      ['Vestido', 85000, 54000, 6, '👗', 'Ropa', 15],
      ['Zapato tenis', 120000, 80000, 5, '👟', 'Calzado', 15],
      ['Sandalia', 38000, 22000, 9, '🩴', 'Calzado', 15],
      ['Bolso', 56000, 33000, 7, '👜', 'Accesorios', 15],
      ['Gorra', 18000, 9000, 14, '🧢', 'Accesorios', 15]
    ],
    clientes: ['Karla M.', 'Sofía R.'], proveedores: ['Mayorista de ropa', 'Calzado del Norte']
  }
};
const MINIMO = 6;

function lempiras(c) {
  const signo = c < 0 ? '−' : '';
  return signo + 'L ' + (Math.abs(c) / 100).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
}

/* Los precios de venta incluyen ISV. Tasas de ejemplo: exento o 15 %.
   Cada línea guarda nombre, precio y costo del momento, para que un cambio de precio no altere ventas viejas.
   El descuento se reparte entre lo exento y lo gravado según su peso. */
const brutoDe = lineas => lineas.reduce((s, l) => s + l.precio * l.n, 0);
function desglose(lineas, descuento = 0) {
  const subtotal = brutoDe(lineas);
  const libre = brutoDe(lineas.filter(l => !l.isv));
  const alLibre = subtotal ? Math.round(descuento * libre / subtotal) : 0;
  const conImpuesto = subtotal - libre - (descuento - alLibre);
  const gravado = Math.round(conImpuesto / 1.15);
  return {subtotal, descuento, exento: libre - alLibre, gravado, isv: conImpuesto - gravado, total: subtotal - descuento};
}
const serie = (letras, n) => letras + String(n).padStart(6, '0');
const numeroFactura = n => serie('PRAC-', n);
const numeroNota = n => serie('NC-PRAC-', n);
const numeroCotizacion = n => serie('COT-', n);

function crearNegocio(id) {
  const rubro = RUBROS[id];
  const clave = 'legacy.practica.v3.' + id;

  function exigir(ok, mensaje) { if (!ok) throw Error(mensaje); }
  const entero = (n, max) => Number.isSafeInteger(n) && n > 0 && n <= max;

  function turnoNuevo(fondo) {
    return {fondo, efectivo: fondo, contado: 0, fiado: 0, otros: 0, abonos: 0, compras: 0, gastos: 0, gastosCaja: 0, devoluciones: 0, devueltoCaja: 0, devueltoOtros: 0, costo: 0, mermas: 0, ventas: 0, arqueo: null, movimientos: []};
  }
  function inicial() {
    return {
      /* nombre, precio, costo, existencia inicial, emoji, categoría, ISV, código, quitado */
      productos: rubro.productos.map((p, i) => [...p, String(1001 + i), false]),
      existencias: rubro.productos.map(p => p[3]),
      factura: 0,
      ventas: [],
      notas: [],
      cotizaciones: [],
      esperas: [],
      turnoEspera: 0,
      clientes: rubro.clientes.map(nombre => ({nombre, saldo: 0})),
      proveedores: [...rubro.proveedores],
      turnos: [turnoNuevo(rubro.fondo)],
      hechos: {venta: false, compra: false, fiado: false, abono: false, cierre: false}
    };
  }

  const limpio = (t, max) => String(t || '').trim().replace(/\s+/g, ' ').slice(0, max);
  function foto(estado, [i, n]) {
    const p = estado.productos[i];
    exigir(p && entero(n, 999), 'Cantidad no válida.');
    return {i, n, nombre: p[0], precio: p[1], costo: p[2], isv: p[6]};
  }
  function cuentaDe(estado, e) {
    exigir(Array.isArray(e.lineas) && e.lineas.length > 0, 'Agrega al menos un producto.');
    const lineas = e.lineas.map(l => foto(estado, l));
    const descuento = e.descuento || 0;
    exigir(descuento === 0 || entero(descuento, 99999999), 'Descuento no válido.');
    exigir(descuento < brutoDe(lineas), 'El descuento tiene que ser menor que la cuenta.');
    return {lineas, descuento, total: brutoDe(lineas) - descuento};
  }
  /* Cuánto se devuelve y por dónde sale: primero baja la deuda o sale de la gaveta; lo pagado con tarjeta vuelve por tarjeta. */
  function calcularDevolucion(estado, venta, lineas) {
    exigir(venta, 'No se encontró esa factura.');
    exigir(Array.isArray(lineas) && lineas.length > 0, 'Elige qué te devuelven.');
    const fotos = lineas.map(([k, n]) => {
      const l = venta.lineas[k];
      exigir(l && entero(n, l.n - venta.devueltas[k]), 'No se puede devolver más de lo que se vendió.');
      return {...l, n, k};
    });
    const bruto = brutoDe(fotos);
    const antes = venta.lineas.reduce((s, l, k) => s + l.precio * venta.devueltas[k], 0);
    const monto = Math.round((antes + bruto) * venta.total / brutoDe(venta.lineas)) - venta.devuelto;
    const deuda = venta.pago === 'fiado' ? Math.min(monto, estado.clientes[venta.clienteI].saldo) : 0;
    const enEfectivo = venta.pago === 'tarjeta' || venta.pago === 'transferencia' ? 0
      : venta.pago === 'mixto' ? Math.min(monto, venta.efectivo - venta.devueltoCaja) : monto - deuda;
    return {fotos, bruto, monto, deuda, efectivo: enEfectivo, otros: monto - deuda - enEfectivo};
  }

  function aplicar(estado, e) {
    const turno = estado.turnos.at(-1);
    exigir(Number.isSafeInteger(e.hora), 'Fecha inválida.');
    if (e.tipo === 'cliente') {
      const nombre = String(e.nombre || '').trim().replace(/\s+/g, ' ');
      exigir(nombre.length >= 2 && nombre.length <= 40, 'El nombre debe tener entre 2 y 40 caracteres.');
      exigir(!estado.clientes.some(c => c.nombre.toLowerCase() === nombre.toLowerCase()), 'Ese cliente ya existe.');
      estado.clientes.push({nombre, saldo: 0});
      return;
    }
    if (e.tipo === 'producto') {
      const nombre = limpio(e.nombre, 60);
      const codigo = limpio(e.codigo, 30);
      const viejo = estado.productos[e.i];
      exigir(nombre.length >= 2, 'Escribe el nombre del producto.');
      exigir(entero(e.precio, 99999999), 'Escribe el precio de venta.');
      exigir(Number.isSafeInteger(e.costo) && e.costo >= 0 && e.costo <= 99999999, 'Escribe cuánto te cuesta.');
      const otros = estado.productos.filter(p => p !== viejo && !p[8]);
      exigir(!otros.some(p => p[0].toLowerCase() === nombre.toLowerCase()), 'Ya tienes un producto con ese nombre.');
      exigir(!codigo || !otros.some(p => p[7] === codigo), 'Ese código ya lo tiene otro producto.');
      const ficha = [nombre, e.precio, e.costo, 0, limpio(e.emoji, 8) || '📦', limpio(e.categoria, 24) || 'Otros', e.isv ? 15 : 0, codigo, false];
      if (viejo) estado.productos[e.i] = ficha;
      else {
        exigir(estado.productos.length < 100, 'La demo admite hasta 100 productos.');
        exigir(Number.isSafeInteger(e.existencia) && e.existencia >= 0 && e.existencia <= 9999, 'Escribe cuántos tienes.');
        estado.productos.push(ficha);
        estado.existencias.push(e.existencia);
      }
      return;
    }
    if (e.tipo === 'quitar') {
      exigir(estado.productos[e.i] && !estado.productos[e.i][8], 'Ese producto no existe.');
      exigir(estado.productos.filter(p => !p[8]).length > 1, 'Deja al menos un producto.');
      estado.productos[e.i][8] = true;
      return;
    }
    if (e.tipo === 'cotizacion') {
      const c = cuentaDe(estado, e);
      estado.cotizaciones.push({...c, numero: estado.cotizaciones.length + 1, hora: e.hora, clienteI: estado.clientes[e.cliente] ? e.cliente : null,
        cliente: estado.clientes[e.cliente]?.nombre || 'Consumidor final', factura: null});
      return;
    }
    if (e.tipo === 'espera') {
      cuentaDe(estado, {lineas: e.lineas});
      estado.esperas.push({id: ++estado.turnoEspera, nombre: limpio(e.nombre, 30) || 'Cuenta ' + estado.turnoEspera, hora: e.hora, lineas: e.lineas.map(l => [...l]), rebaja: e.rebaja || null});
      return;
    }
    if (e.tipo === 'retomar') {
      exigir(estado.esperas.some(x => x.id === e.id), 'Esa cuenta ya no está en espera.');
      estado.esperas = estado.esperas.filter(x => x.id !== e.id);
      return;
    }
    if (e.tipo === 'abrir') {
      exigir(turno.arqueo !== null, 'Ya hay una caja abierta.');
      exigir(Number.isSafeInteger(e.monto) && e.monto >= 0 && e.monto <= 99999999, 'Escribe un fondo válido.');
      estado.turnos.push(turnoNuevo(e.monto));
      return;
    }
    exigir(turno.arqueo === null, 'La caja está cerrada. Ábrela en la sección Caja.');
    if (e.tipo === 'cerrar') {
      exigir(Number.isSafeInteger(e.monto) && e.monto >= 0 && e.monto <= 99999999, 'Escribe el efectivo que contaste.');
      turno.arqueo = {contado: e.monto, diferencia: e.monto - turno.efectivo, hora: e.hora};
      estado.hechos.cierre = true;
      return;
    }
    if (e.tipo === 'abono') {
      const cliente = estado.clientes[e.cliente];
      exigir(cliente, 'Elige un cliente.');
      exigir(entero(e.monto, 99999999), 'Escribe cuánto abona.');
      exigir(e.monto <= cliente.saldo, cliente.nombre + ' solo debe ' + lempiras(cliente.saldo) + '.');
      cliente.saldo -= e.monto;
      turno.abonos += e.monto;
      turno.efectivo += e.monto;
      turno.movimientos.push({hora: e.hora, tipo: 'Abono', detalle: cliente.nombre, total: e.monto});
      estado.hechos.abono = true;
      return;
    }
    if (e.tipo === 'gasto') {
      const concepto = limpio(e.concepto, 40);
      exigir(concepto, 'Escribe en qué gastaste.');
      exigir(entero(e.monto, 99999999), 'Escribe cuánto gastaste.');
      exigir(!e.deCaja || e.monto <= turno.efectivo, 'En la caja solo hay ' + lempiras(turno.efectivo) + '.');
      turno.gastos += e.monto;
      if (e.deCaja) { turno.gastosCaja += e.monto; turno.efectivo -= e.monto; }
      turno.movimientos.push({hora: e.hora, tipo: 'Gasto', detalle: concepto + (e.deCaja ? ' · de la caja' : ' · pagado aparte'), total: e.monto, deCaja: Boolean(e.deCaja), concepto});
      return;
    }
    if (e.tipo === 'devolucion') {
      const venta = estado.ventas[e.numero - 1];
      const d = calcularDevolucion(estado, venta, e.lineas);
      exigir(d.efectivo <= turno.efectivo, 'En la caja solo hay ' + lempiras(turno.efectivo) + ' para devolver.');
      for (const l of d.fotos) {
        venta.devueltas[l.k] += l.n;
        if (!e.danado) { estado.existencias[l.i] += l.n; turno.costo -= l.costo * l.n; }
      }
      venta.devuelto += d.monto;
      venta.devueltoCaja += d.efectivo;
      if (d.deuda) estado.clientes[venta.clienteI].saldo -= d.deuda;
      turno.devoluciones += d.monto;
      turno.devueltoCaja += d.efectivo;
      turno.efectivo -= d.efectivo;
      turno.devueltoOtros += d.otros;
      const nota = {numero: estado.notas.length + 1, hora: e.hora, factura: venta.numero, cliente: venta.cliente, lineas: d.fotos, descuento: d.bruto - d.monto, total: d.monto,
        efectivo: d.efectivo, otros: d.otros, deuda: d.deuda, danado: Boolean(e.danado)};
      estado.notas.push(nota);
      turno.movimientos.push({hora: e.hora, tipo: 'Devolución', detalle: numeroFactura(venta.numero) + ' · ' + d.fotos.map(l => l.n + ' × ' + l.nombre).join(', '), total: d.monto, nota});
      return;
    }
    exigir(['venta', 'compra', 'merma'].includes(e.tipo), 'Movimiento desconocido.');
    const cotizacion = e.tipo === 'venta' && e.cotizacion ? estado.cotizaciones[e.cotizacion - 1] : null;
    if (e.tipo === 'venta' && e.cotizacion) {
      exigir(cotizacion && !cotizacion.factura, 'Esa cotización ya se vendió.');
      e = {...e, lineas: cotizacion.lineas.map(l => [l.i, l.n])};
    }
    const cuenta = cotizacion || cuentaDe(estado, e.tipo === 'venta' ? e : {lineas: e.lineas});
    const sale = e.tipo !== 'compra';
    let costo = 0;
    for (const l of cuenta.lineas) {
      exigir(!sale || l.n <= estado.existencias[l.i], 'Solo quedan ' + estado.existencias[l.i] + ' de ' + l.nombre + '.');
      estado.existencias[l.i] += sale ? -l.n : l.n;
      costo += l.costo * l.n;
    }
    const total = e.tipo === 'venta' ? cuenta.total : costo;
    const partes = cuenta.lineas.map(l => l.n + ' × ' + l.nombre);
    const detalle = partes.join(', ');
    if (e.tipo === 'venta') {
      const venta = {hora: e.hora, numero: estado.factura + 1, total, pago: e.pago, lineas: cuenta.lineas.map(l => ({...l})), descuento: cuenta.descuento, cliente: 'Consumidor final', clienteI: null, efectivo: 0, recibido: total,
        devueltas: cuenta.lineas.map(() => 0), devuelto: 0, devueltoCaja: 0, referencia: String(e.referencia || '').slice(0, 30)};
      const cliente = estado.clientes[e.cliente];
      if (cliente) { venta.cliente = cliente.nombre; venta.clienteI = e.cliente; }
      if (e.pago === 'fiado') {
        exigir(cliente, 'Para fiar, elige a quién.');
        cliente.saldo += total;
        turno.fiado += total;
        venta.recibido = 0;
        estado.hechos.fiado = true;
      } else if (e.pago === 'efectivo') {
        exigir(Number.isSafeInteger(e.recibido) && e.recibido >= total, 'El efectivo recibido no alcanza.');
        venta.recibido = e.recibido;
        venta.efectivo = total;
        turno.contado += total;
        turno.efectivo += total;
      } else if (e.pago === 'mixto') {
        exigir(entero(e.efectivo, total - 1), 'La parte en efectivo tiene que ser menor que el total.');
        exigir(e.resto === 'tarjeta' || e.resto === 'transferencia', 'Elige cómo paga el resto.');
        venta.efectivo = e.efectivo;
        venta.resto = e.resto;
        turno.contado += e.efectivo;
        turno.efectivo += e.efectivo;
        turno.otros += total - e.efectivo;
      } else {
        exigir(e.pago === 'tarjeta' || e.pago === 'transferencia', 'Elige la forma de pago.');
        turno.otros += total;
      }
      estado.factura++;
      estado.ventas.push(venta);
      if (cotizacion) cotizacion.factura = venta.numero;
      turno.ventas++;
      turno.costo += costo;
      turno.movimientos.push({hora: e.hora, tipo: e.pago === 'fiado' ? 'Fiado' : 'Venta', detalle: e.pago === 'fiado' ? venta.cliente + ' · ' + detalle : detalle, total, venta});
      estado.hechos.venta = true;
    } else if (e.tipo === 'compra') {
      const proveedor = estado.proveedores[e.proveedor];
      exigir(proveedor, 'Elige un proveedor.');
      exigir(total <= turno.efectivo, 'No hay suficiente efectivo en caja: faltan ' + lempiras(total - turno.efectivo) + '.');
      turno.compras += total;
      turno.efectivo -= total;
      turno.movimientos.push({hora: e.hora, tipo: 'Compra', detalle: proveedor + ' · ' + detalle, total});
      estado.hechos.compra = true;
    } else {
      turno.mermas += costo;
      turno.movimientos.push({hora: e.hora, tipo: 'Merma', detalle, total: costo});
    }
  }

  const reconstruir = diario => { const estado = inicial(); diario.forEach(e => aplicar(estado, e)); return estado; };
  let diario = [];
  let estado = inicial();
  let aviso = '';
  try {
    const guardado = JSON.parse(sessionStorage.getItem(clave) || '[]');
    estado = reconstruir(guardado);
    diario = guardado;
  } catch {
    aviso = 'No se pudo recuperar la práctica anterior. Empiezas de nuevo.';
  }

  function guardar(siguiente) {
    const candidato = reconstruir(siguiente);
    try { sessionStorage.setItem(clave, JSON.stringify(siguiente)); }
    catch { throw Error('El navegador no permite guardar. El movimiento no se aplicó.'); }
    diario = siguiente;
    estado = candidato;
  }

  return {
    id, rubro, aviso,
    get estado() { return estado; },
    get turno() { return estado.turnos.at(-1); },
    linea: (i, n) => foto(estado, [i, n]),
    devolucion: (numero, lineas) => calcularDevolucion(estado, estado.ventas[numero - 1], lineas),
    registrar(evento) { guardar([...diario, {...evento, hora: Date.now()}]); },
    reiniciar() { guardar([]); }
  };
}
