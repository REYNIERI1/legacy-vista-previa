'use strict';
/* Reglas del negocio de práctica. Sin DOM. El estado se reconstruye desde un diario
   de movimientos y todos los importes van en centavos.
   Producto: nombre, precio, costo, existencia, emoji, categoría, ISV y, si hace falta, extras:
     unidad    'lb' o 'm': la cantidad va en centésimas (150 = 1.50 lb)
     caja      se compra por caja o rollo: {nombre, trae}
     tallas    [[nombre, existencia], …]
     lotes     [[lote, días que faltan para vencer, existencia], …]
     receta    [[insumo, cantidad], …]: no tiene existencia propia */
const RUBROS = {
  cafeteria: {
    nombre: 'Cafetería', resumen: 'Recetas e insumos · Propina', negocio: 'Café La Cumbre', fondo: 50000,
    productos: [
      ['Café americano', 3500, 900, 0, '☕', 'Bebidas', 15, {receta: [[0, 18], [2, 1]]}],
      ['Café con leche', 4500, 1500, 0, '🥛', 'Bebidas', 15, {receta: [[0, 18], [1, 150], [2, 1]]}],
      ['Capuchino', 6000, 2000, 0, '☕', 'Bebidas', 15, {receta: [[0, 18], [1, 200], [2, 1]]}],
      ['Baleada sencilla', 3000, 1400, 20, '🫓', 'Comida', 15],
      ['Pan de banano', 4500, 2200, 6, '🍞', 'Repostería', 15],
      ['Semita', 2000, 900, 12, '🥐', 'Repostería', 15],
      ['Jugo natural', 4000, 1800, 10, '🧃', 'Bebidas', 15],
      ['Agua 600 ml', 2000, 1100, 24, '💧', 'Bebidas', 15]
    ],
    clientes: ['Doña Carmen (oficina)', 'Taller Don Luis'], proveedores: ['Tostaduría local', 'Panadería de la esquina'],
    insumos: [
      {nombre: 'Café molido', unidad: 'g', n: 900, minimo: 450, paquete: 'Bolsa de 1 lb', trae: 454, precio: 16000},
      {nombre: 'Leche', unidad: 'ml', n: 2500, minimo: 2000, paquete: 'Galón', trae: 3785, precio: 12500},
      {nombre: 'Vasos', unidad: 'u', n: 45, minimo: 25, paquete: 'Paquete de 50', trae: 50, precio: 9000}
    ], propina: true, propio: ['insumo', 'Repón un insumo', 'insumos']
  },
  pulperia: {
    nombre: 'Pulpería / Súper', resumen: 'Fiado · Venta por libra', negocio: 'Pulpería San José', fondo: 80000,
    productos: [
      ['Frijoles 2 lb', 6400, 5200, 15, '🫘', 'Abarrotes', 0],
      ['Arroz 5 lb', 8500, 7000, 12, '🍚', 'Abarrotes', 0],
      ['Leche 1 litro', 3600, 3000, 6, '🥛', 'Lácteos', 0],
      ['Huevos (cartón)', 13500, 11500, 8, '🥚', 'Lácteos', 0],
      ['Tortillas 12 u', 2400, 1700, 20, '🫓', 'Abarrotes', 0],
      ['Refresco 3 L', 5500, 4400, 10, '🥤', 'Bebidas', 15],
      ['Aceite 1 litro', 6200, 5100, 9, '🛢️', 'Abarrotes', 15],
      ['Jabón de baño', 2200, 1600, 24, '🧼', 'Limpieza', 15],
      ['Queso seco', 9500, 7200, 1800, '🧀', 'Por libra', 0, {unidad: 'lb'}],
      ['Azúcar suelta', 1400, 1050, 4500, '🍚', 'Por libra', 0, {unidad: 'lb', caja: {nombre: 'Saco de 100 lb', trae: 10000}}]
    ],
    clientes: ['Don Ramón', 'Niña Gloria'], proveedores: ['Distribuidora del Centro', 'Lácteos del Valle'],
    propio: ['medida', 'Vende por libra', 'vender']
  },
  ferreteria: {
    nombre: 'Ferretería', resumen: 'Por metro, libra o caja · Cotización', negocio: 'Ferretería El Progreso', fondo: 100000,
    productos: [
      ['Cemento 42.5 kg', 24000, 21000, 30, '🧱', 'Construcción', 15],
      ['Tubo PVC 1/2" 2 m', 9800, 6800, 25, '🚰', 'Plomería', 15],
      ['Codo PVC 1/2"', 1300, 700, 80, '🔩', 'Plomería', 15, {caja: {nombre: 'Bolsa de 50', trae: 50}}],
      ['Pegamento PVC', 7450, 5200, 12, '🧴', 'Plomería', 15],
      ['Clavo 2"', 3200, 2200, 4000, '📌', 'Construcción', 15, {unidad: 'lb', caja: {nombre: 'Caja de 50 lb', trae: 5000}}],
      ['Cinta aislante', 2500, 1400, 30, '➰', 'Eléctrico', 15],
      ['Foco LED 9 W', 6500, 4100, 5, '💡', 'Eléctrico', 15],
      ['Brocha 3"', 5800, 3600, 14, '🖌️', 'Pintura', 15],
      ['Cable #12', 2200, 1450, 8500, '🔌', 'Eléctrico', 15, {unidad: 'm', caja: {nombre: 'Rollo de 100 m', trae: 10000}}]
    ],
    clientes: ['Maestro Pedro', 'Constructora Lempira'], proveedores: ['Cementera distribuidora', 'Importadora Ferretera'],
    propio: ['medida', 'Vende por metro o libra', 'vender']
  },
  comedor: {
    nombre: 'Restaurante / Comida', resumen: 'Mesas · Cocina · Propina', negocio: 'Comedor Doña Lucy', fondo: 60000,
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
    clientes: ['Oficina de enfrente', 'Don Marvin'], proveedores: ['Mercado central', 'Carnicería La Res'],
    mesas: ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6', 'Para llevar 1', 'Para llevar 2'], propina: true, propio: ['comanda', 'Atiende una mesa', 'mesas']
  },
  farmacia: {
    nombre: 'Farmacia', resumen: 'Lotes · Vencimientos', negocio: 'Farmacia Santa Ana', fondo: 80000,
    productos: [
      ['Acetaminofén x10', 2800, 1600, 40, '💊', 'Medicamentos', 0, {lotes: [['A-118', 210, 25], ['A-131', 480, 15]]}],
      ['Suero oral', 2500, 1400, 30, '🧂', 'Medicamentos', 0, {lotes: [['S-07', 95, 30]]}],
      ['Jarabe para la tos', 9500, 6200, 9, '🧴', 'Medicamentos', 0, {lotes: [['J-22', -6, 2], ['J-31', 18, 3], ['J-40', 400, 6]]}],
      ['Antiácido x12', 4200, 2600, 18, '💊', 'Medicamentos', 0, {lotes: [['T-09', 26, 4], ['T-14', 330, 14]]}],
      ['Alcohol 250 ml', 3000, 1800, 22, '🧪', 'Cuidado', 15, {lotes: [['AL-3', 700, 22]]}],
      ['Gasas estériles', 4500, 2700, 5, '🩹', 'Cuidado', 15, {lotes: [['G-55', 520, 5]]}],
      ['Termómetro', 16500, 11000, 6, '🌡️', 'Equipo', 15],
      ['Protector solar', 21000, 15000, 7, '🧴', 'Cuidado', 15, {lotes: [['P-80', 60, 7]]}]
    ],
    clientes: ['Niña Rosa', 'Clínica del barrio'], proveedores: ['Droguería mayorista', 'Distribuidora médica'],
    conLotes: true, propio: ['vencido', 'Saca lo vencido', 'vencimientos']
  },
  taller: {
    nombre: 'Repuestos / Taller', resumen: 'Órdenes de vehículos · Anticipos', negocio: 'Repuestos El Pistón', fondo: 100000,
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
    clientes: ['Don Chepe (taxi)', 'Transportes del Sur'], proveedores: ['Importadora de repuestos', 'Lubricantes HN'],
    ordenes: true, propio: ['orden', 'Recibe un vehículo', 'ordenes']
  },
  boutique: {
    nombre: 'Ropa / Boutique', resumen: 'Tallas y colores · Apartados', negocio: 'Boutique Bella', fondo: 60000,
    productos: [
      ['Blusa casual', 35000, 21000, 12, '👚', 'Ropa', 15, {tallas: [['S · Blanca', 3], ['M · Blanca', 4], ['S · Negra', 2], ['M · Negra', 3]]}],
      ['Pantalón jean', 65000, 42000, 10, '👖', 'Ropa', 15, {tallas: [['28', 2], ['30', 3], ['32', 4], ['34', 1]]}],
      ['Camiseta', 22000, 12000, 25, '👕', 'Ropa', 15, {tallas: [['S', 6], ['M', 9], ['L', 7], ['XL', 3]]}],
      ['Vestido', 85000, 54000, 6, '👗', 'Ropa', 15, {tallas: [['S · Rojo', 2], ['M · Rojo', 1], ['M · Azul', 3]]}],
      ['Zapato tenis', 120000, 80000, 5, '👟', 'Calzado', 15, {tallas: [['37', 1], ['38', 2], ['39', 0], ['40', 2]]}],
      ['Sandalia', 38000, 22000, 9, '🩴', 'Calzado', 15, {tallas: [['36', 3], ['37', 4], ['38', 2]]}],
      ['Bolso', 56000, 33000, 7, '👜', 'Accesorios', 15],
      ['Gorra', 18000, 9000, 14, '🧢', 'Accesorios', 15]
    ],
    clientes: ['Karla M.', 'Sofía R.'], proveedores: ['Mayorista de ropa', 'Calzado del Norte'],
    apartados: true, propio: ['apartado', 'Aparta una prenda', 'apartados']
  }
};
const MINIMO = 6;
const UNIDADES = {lb: 'libra', m: 'metro'};

function lempiras(c) {
  const signo = c < 0 ? '−' : '';
  return signo + 'L ' + (Math.abs(c) / 100).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
}
const importe = (valor, n, unidad) => unidad ? Math.round(valor * n / 100) : valor * n;
const cantidad = (n, unidad) => unidad ? String(n / 100) + ' ' + unidad : String(n);
const renglon = l => (l.unidad ? cantidad(l.n, l.unidad) + ' de ' : l.n + ' × ') + l.nombre;

/* Los precios de venta incluyen ISV. Tasas de ejemplo: exento o 15 %.
   Cada línea guarda nombre, precio y costo del momento, para que un cambio de precio no altere ventas viejas.
   El descuento se reparte entre lo exento y lo gravado según su peso. */
const brutoDe = lineas => lineas.reduce((s, l) => s + importe(l.precio, l.n, l.unidad), 0);
const costoDe = lineas => lineas.reduce((s, l) => s + importe(l.costo, l.n, l.unidad), 0);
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
const numeroOrden = n => serie('ORD-', n);

/* Fechas de calendario en texto AAAA-MM-DD, para poder compararlas y restarlas sin horas. */
const diaDe = (t, mas = 0) => { const d = new Date(t); d.setHours(12); d.setDate(d.getDate() + mas); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

function crearNegocio(id) {
  const rubro = RUBROS[id];
  const clave = 'legacy.practica.v4.' + id;
  let hoy = diaDe(Date.now());

  function exigir(ok, mensaje) { if (!ok) throw Error(mensaje); }
  const entero = (n, max) => Number.isSafeInteger(n) && n > 0 && n <= max;
  const dinero = n => entero(n, 99999999);
  const limpio = (t, max) => String(t || '').trim().replace(/\s+/g, ' ').slice(0, max);

  function turnoNuevo(fondo) {
    return {fondo, efectivo: fondo, contado: 0, fiado: 0, otros: 0, abonos: 0, compras: 0, gastos: 0, gastosCaja: 0, devoluciones: 0, devueltoCaja: 0, devueltoOtros: 0,
      anticipos: 0, anticiposOtros: 0, anticiposUsados: 0, anticiposDevueltos: 0, propinas: 0, propinasCaja: 0, costo: 0, mermas: 0, ventas: 0, arqueo: null, movimientos: []};
  }
  function inicial() {
    const estado = {
      productos: rubro.productos.map(([nombre, precio, costo, , emoji, categoria, isv, extra], i) => ({nombre, precio, costo, emoji, categoria, isv, codigo: String(1001 + i), quitado: false, unidad: extra?.unidad || '', caja: extra?.caja || null, receta: extra?.receta || null,
        tallas: extra?.tallas ? extra.tallas.map(([t, n]) => ({nombre: t, n})) : null, lotes: extra?.lotes ? extra.lotes.map(([lote, dias, n]) => ({lote, vence: diaDe(hoy + 'T12:00', dias), n})) : null, hay: rubro.productos[i][3]})),
      insumos: (rubro.insumos || []).map(x => ({...x})),
      factura: 0, ventas: [], notas: [], cotizaciones: [],
      esperas: [], turnoEspera: 0,
      abiertas: [], numeroAbierta: 0, numeroOrden: 0, comandas: [],
      clientes: rubro.clientes.map(nombre => ({nombre, saldo: 0})),
      proveedores: [...rubro.proveedores],
      turnos: [turnoNuevo(rubro.fondo)],
      hechos: {}
    };
    estado.productos.forEach(contar);
    return estado;
  }

  /* ---------- Existencias ---------- */
  function contar(p) {
    if (p.tallas) p.hay = p.tallas.reduce((s, t) => s + t.n, 0);
    if (p.lotes) p.hay = p.lotes.reduce((s, l) => s + (l.vence && l.vence < hoy ? 0 : l.n), 0);
  }
  function hay(estado, i, v) {
    const p = estado.productos[i];
    if (p.receta) return Math.min(...p.receta.map(([k, q]) => Math.floor(estado.insumos[k].n / q)));
    return p.tallas && v != null ? p.tallas[v].n : p.hay;
  }
  /* Saca del inventario. En farmacia sale primero lo que vence primero, y queda anotado de qué lote. */
  function sacar(estado, l) {
    const p = estado.productos[l.i];
    const quedan = hay(estado, l.i, l.v);
    exigir(l.n <= quedan, (quedan ? 'Solo quedan ' + cantidad(quedan, p.unidad) : 'Ya no queda') + ' de ' + l.nombre + '.');
    if (p.receta) p.receta.forEach(([k, q]) => { estado.insumos[k].n -= q * l.n; });
    else if (p.tallas) p.tallas[l.v].n -= l.n;
    else if (p.lotes) {
      let falta = l.n;
      l.lotes = [];
      const orden = p.lotes.filter(x => x.n && !(x.vence && x.vence < hoy)).sort((a, b) => (a.vence || '9') < (b.vence || '9') ? -1 : 1);
      for (const lote of orden) {
        const toma = Math.min(falta, lote.n);
        if (!toma) break;
        lote.n -= toma;
        falta -= toma;
        l.lotes.push([lote.lote, toma, lote.vence]);
      }
    } else p.hay -= l.n;
    contar(p);
  }
  function meter(estado, l, n) {
    const p = estado.productos[l.i];
    if (p.receta) return false;
    if (p.tallas) p.tallas[l.v].n += n;
    else if (p.lotes && l.lotes) {
      for (let k = l.lotes.length - 1, falta = n; k >= 0 && falta; k--) {
        const vuelve = Math.min(falta, l.lotes[k][1]);
        l.lotes[k][1] -= vuelve;
        falta -= vuelve;
        p.lotes.find(x => x.lote === l.lotes[k][0]).n += vuelve;
      }
    } else p.hay += n;
    contar(p);
    return true;
  }
  function foto(estado, [i, n, v]) {
    const p = estado.productos[i];
    exigir(p && entero(n, p.unidad ? 99900 : 999), 'Cantidad no válida.');
    exigir(!p.tallas || p.tallas[v], 'Elige la talla de ' + p.nombre + '.');
    return {i, n, v: p.tallas ? v : null, nombre: p.nombre + (p.tallas ? ' (' + p.tallas[v].nombre + ')' : ''), precio: p.precio, costo: p.costo, isv: p.isv, unidad: p.unidad};
  }
  function cuentaDe(estado, e) {
    exigir(Array.isArray(e.lineas) && e.lineas.length > 0, 'Agrega al menos un producto.');
    const lineas = e.lineas.map(l => foto(estado, l));
    const descuento = e.descuento || 0;
    exigir(descuento === 0 || dinero(descuento), 'Descuento no válido.');
    exigir(descuento < brutoDe(lineas), 'El descuento tiene que ser menor que la cuenta.');
    return {lineas, descuento, total: brutoDe(lineas) - descuento};
  }
  /* Cuánto se devuelve y por dónde sale: primero baja la deuda, después la gaveta y al final tarjeta o banco. */
  function calcularDevolucion(estado, venta, lineas) {
    exigir(venta, 'No se encontró esa factura.');
    exigir(Array.isArray(lineas) && lineas.length > 0, 'Elige qué te devuelven.');
    const fotos = lineas.map(([k, n]) => {
      const l = venta.lineas[k];
      exigir(l && entero(n, l.n - venta.devueltas[k]), 'No se puede devolver más de lo que se vendió.');
      return {...l, n, k};
    });
    const bruto = brutoDe(fotos);
    const antes = venta.lineas.reduce((s, l, k) => s + importe(l.precio, venta.devueltas[k], l.unidad), 0);
    const completa = venta.lineas.every((l, k) => venta.devueltas[k] + (fotos.find(f => f.k === k)?.n || 0) === l.n);
    const monto = (completa ? venta.total : Math.round((antes + bruto) * venta.total / brutoDe(venta.lineas))) - venta.devuelto;
    const deuda = venta.pago === 'fiado' ? Math.min(monto, estado.clientes[venta.clienteI].saldo) : 0;
    const porOtros = Math.min(monto - deuda - Math.min(monto - deuda, venta.efectivo - venta.devueltoCaja), venta.otros - venta.devueltoOtros);
    return {fotos, bruto, monto, deuda, efectivo: monto - deuda - porOtros, otros: porOtros};
  }
  function cobrarAnticipo(turno, monto, pago) {
    exigir(['efectivo', 'tarjeta', 'transferencia'].includes(pago), 'Elige cómo paga el anticipo.');
    if (pago === 'efectivo') { turno.anticipos += monto; turno.efectivo += monto; } else turno.anticiposOtros += monto;
  }

  /* ---------- Movimientos ---------- */
  /* Estos no tocan la caja: se pueden hacer aunque esté cerrada. */
  const LIBRES = {
    cliente(estado, e) {
      const nombre = limpio(e.nombre, 41);
      exigir(nombre.length >= 2 && nombre.length <= 40, 'El nombre debe tener entre 2 y 40 caracteres.');
      exigir(!estado.clientes.some(c => c.nombre.toLowerCase() === nombre.toLowerCase()), 'Ese cliente ya existe.');
      estado.clientes.push({nombre, saldo: 0});
    },
    producto(estado, e) {
      const nombre = limpio(e.nombre, 60);
      const codigo = limpio(e.codigo, 30);
      const viejo = estado.productos[e.i];
      exigir(nombre.length >= 2, 'Escribe el nombre del producto.');
      exigir(dinero(e.precio), 'Escribe el precio de venta.');
      exigir(Number.isSafeInteger(e.costo) && e.costo >= 0 && e.costo <= 99999999, 'Escribe cuánto te cuesta.');
      const otros = estado.productos.filter(p => p !== viejo && !p.quitado);
      exigir(!otros.some(p => p.nombre.toLowerCase() === nombre.toLowerCase()), 'Ya tienes un producto con ese nombre.');
      exigir(!codigo || !otros.some(p => p.codigo === codigo), 'Ese código ya lo tiene otro producto.');
      const ficha = {nombre, precio: e.precio, costo: e.costo, emoji: limpio(e.emoji, 8) || '📦', categoria: limpio(e.categoria, 24) || 'Otros', isv: e.isv ? 15 : 0, codigo};
      if (viejo) { Object.assign(viejo, ficha); return; }
      exigir(estado.productos.length < 100, 'La demo admite hasta 100 productos.');
      exigir(Number.isSafeInteger(e.existencia) && e.existencia >= 0 && e.existencia <= 99900, 'Escribe cuántos tienes.');
      const tallas = [...new Set((e.tallas || []).map(t => limpio(t, 20)).filter(Boolean))].slice(0, 20);
      exigir(!e.vence || e.vence >= hoy, 'Esa fecha de vencimiento ya pasó.');
      const nuevo = {...ficha, quitado: false, unidad: !tallas.length && UNIDADES[e.unidad] ? e.unidad : '', caja: null, receta: null, hay: e.existencia,
        tallas: tallas.length ? tallas.map(t => ({nombre: t, n: e.existencia})) : null, lotes: rubro.conLotes ? [{lote: limpio(e.lote, 20) || 'INICIAL', vence: e.vence || '', n: e.existencia}] : null};
      contar(nuevo);
      estado.productos.push(nuevo);
    },
    quitar(estado, e) {
      exigir(estado.productos[e.i] && !estado.productos[e.i].quitado, 'Ese producto no existe.');
      exigir(estado.productos.filter(p => !p.quitado).length > 1, 'Deja al menos un producto.');
      estado.productos[e.i].quitado = true;
    },
    cotizacion(estado, e) {
      estado.cotizaciones.push({...cuentaDe(estado, e), numero: estado.cotizaciones.length + 1, hora: e.hora, clienteI: estado.clientes[e.cliente] ? e.cliente : null,
        cliente: estado.clientes[e.cliente]?.nombre || 'Consumidor final', factura: null});
    },
    espera(estado, e) {
      cuentaDe(estado, {lineas: e.lineas});
      estado.esperas.push({id: ++estado.turnoEspera, nombre: limpio(e.nombre, 30) || 'Cuenta ' + estado.turnoEspera, hora: e.hora, lineas: e.lineas.map(l => [...l]), rebaja: e.rebaja || null});
    },
    retomar(estado, e) {
      exigir(estado.esperas.some(x => x.id === e.id), 'Esa cuenta ya no está en espera.');
      estado.esperas = estado.esperas.filter(x => x.id !== e.id);
    },
    comandaLista(estado, e) {
      const c = estado.comandas.find(x => x.id === e.id);
      exigir(c && !c.lista, 'Esa comanda ya salió.');
      c.lista = e.hora;
    },
    estadoCuenta(estado, e) {
      buscarAbierta(estado, e.id).estado = limpio(e.estado, 20);
    },
    abrir(estado, e) {
      exigir(estado.turnos.at(-1).arqueo !== null, 'Ya hay una caja abierta.');
      exigir(Number.isSafeInteger(e.monto) && e.monto >= 0 && e.monto <= 99999999, 'Escribe un fondo válido.');
      estado.turnos.push(turnoNuevo(e.monto));
    }
  };
  function buscarAbierta(estado, id) {
    const c = estado.abiertas.find(x => x.id === id);
    exigir(c, 'Esa cuenta ya se cerró.');
    return c;
  }
  const anotar = (turno, e, tipo, detalle, total, mas) => turno.movimientos.push({hora: e.hora, tipo, detalle, total, ...mas});

  const DE_CAJA = {
    cerrar(estado, e, turno) {
      exigir(Number.isSafeInteger(e.monto) && e.monto >= 0 && e.monto <= 99999999, 'Escribe el efectivo que contaste.');
      const mesa = estado.abiertas.find(c => c.clase === 'mesa');
      exigir(!mesa, 'Cobra primero ' + mesa?.nombre + ': tiene una cuenta abierta.');
      turno.arqueo = {contado: e.monto, diferencia: e.monto - turno.efectivo, hora: e.hora};
      estado.hechos.cierre = true;
    },
    abono(estado, e, turno) {
      const cliente = estado.clientes[e.cliente];
      exigir(cliente, 'Elige un cliente.');
      exigir(dinero(e.monto), 'Escribe cuánto abona.');
      exigir(e.monto <= cliente.saldo, cliente.nombre + ' solo debe ' + lempiras(cliente.saldo) + '.');
      cliente.saldo -= e.monto;
      turno.abonos += e.monto;
      turno.efectivo += e.monto;
      anotar(turno, e, 'Abono', cliente.nombre, e.monto);
      estado.hechos.abono = true;
    },
    gasto(estado, e, turno) {
      const concepto = limpio(e.concepto, 40);
      exigir(concepto, 'Escribe en qué gastaste.');
      exigir(dinero(e.monto), 'Escribe cuánto gastaste.');
      exigir(!e.deCaja || e.monto <= turno.efectivo, 'En la caja solo hay ' + lempiras(turno.efectivo) + '.');
      turno.gastos += e.monto;
      if (e.deCaja) { turno.gastosCaja += e.monto; turno.efectivo -= e.monto; }
      anotar(turno, e, 'Gasto', concepto + (e.deCaja ? ' · de la caja' : ' · pagado aparte'), e.monto, {deCaja: Boolean(e.deCaja), concepto});
    },
    /* Cuentas abiertas: una mesa, una orden de taller o un apartado. Lo que se agrega ya sale del inventario. */
    abrirCuenta(estado, e) {
      exigir(['mesa', 'orden', 'apartado'].includes(e.clase), 'Cuenta desconocida.');
      const nombre = limpio(e.nombre, 40);
      exigir(nombre.length >= 2, e.clase === 'orden' ? 'Escribe qué vehículo es.' : 'Escribe un nombre.');
      exigir(e.clase !== 'mesa' || !estado.abiertas.some(c => c.clase === 'mesa' && c.nombre === nombre), 'Esa mesa ya está ocupada.');
      exigir(e.clase === 'mesa' || estado.clientes[e.cliente], 'Elige de quién es.');
      const datos = Object.fromEntries(Object.entries(e.datos || {}).map(([k, v]) => [limpio(k, 20), limpio(v, 120)]));
      estado.abiertas.push({id: ++estado.numeroAbierta, numero: e.clase === 'mesa' ? 0 : ++estado.numeroOrden, clase: e.clase, nombre, clienteI: estado.clientes[e.cliente] ? e.cliente : null,
        cliente: estado.clientes[e.cliente]?.nombre || 'Consumidor final', hora: e.hora, datos, estado: e.clase === 'orden' ? 'Recibido' : '', lineas: [], pagado: 0, pagadoCaja: 0, pagadoOtros: 0});
      if (e.clase === 'orden') estado.hechos.orden = true;
      if (e.lineas) DE_CAJA.sumarCuenta(estado, {...e, id: estado.numeroAbierta});
    },
    sumarCuenta(estado, e) {
      const c = buscarAbierta(estado, e.id);
      const nuevas = cuentaDe(estado, {lineas: e.lineas}).lineas;
      nuevas.forEach(l => sacar(estado, l));
      c.lineas.push(...nuevas);
      if (c.clase === 'mesa') {
        estado.comandas.push({id: estado.comandas.length + 1, cuenta: c.id, nombre: c.nombre, hora: e.hora, nota: limpio(e.nota, 80), lineas: nuevas.map(l => ({n: l.n, nombre: l.nombre})), lista: 0});
        estado.hechos.comanda = true;
      }
      if (c.clase === 'apartado') estado.hechos.apartado = true;
    },
    quitarDeCuenta(estado, e) {
      const c = buscarAbierta(estado, e.id);
      const l = c.lineas[e.k];
      exigir(l && entero(e.n, l.n), 'Cantidad no válida.');
      meter(estado, l, e.n);
      l.n -= e.n;
      if (!l.n) c.lineas.splice(e.k, 1);
      exigir(brutoDe(c.lineas) >= c.pagado, 'Ya pagó ' + lempiras(c.pagado) + ': la cuenta no puede quedar en menos.');
      if (c.clase === 'mesa') estado.comandas.push({id: estado.comandas.length + 1, cuenta: c.id, nombre: c.nombre, hora: e.hora, nota: '', cancela: true, lineas: [{n: e.n, nombre: l.nombre}], lista: 0});
    },
    anticipo(estado, e, turno) {
      const c = buscarAbierta(estado, e.id);
      const falta = brutoDe(c.lineas) - c.pagado;
      exigir(falta > 0, c.lineas.length ? 'Ya está pagado.' : 'Agrega primero los productos o la mano de obra.');
      exigir(dinero(e.monto), 'Escribe cuánto paga.');
      exigir(e.monto <= falta, 'Solo falta ' + lempiras(falta) + '.');
      cobrarAnticipo(turno, e.monto, e.pago);
      c.pagado += e.monto;
      c[e.pago === 'efectivo' ? 'pagadoCaja' : 'pagadoOtros'] += e.monto;
      anotar(turno, e, 'Anticipo', c.cliente + ' · ' + c.nombre, e.monto);
    },
    cancelarCuenta(estado, e, turno) {
      const c = buscarAbierta(estado, e.id);
      exigir(c.pagadoCaja <= turno.efectivo, 'En la caja solo hay ' + lempiras(turno.efectivo) + ' para devolver el anticipo.');
      c.lineas.forEach(l => meter(estado, l, l.n));
      turno.efectivo -= c.pagadoCaja;
      turno.anticiposDevueltos += c.pagadoCaja;
      turno.anticiposOtros -= c.pagadoOtros;
      estado.abiertas = estado.abiertas.filter(x => x !== c);
      estado.comandas = estado.comandas.filter(x => x.cuenta !== c.id || x.lista);
      if (c.pagado) anotar(turno, e, 'Anticipo devuelto', c.cliente + ' · ' + c.nombre, c.pagado);
    },
    devolucion(estado, e, turno) {
      const venta = estado.ventas[e.numero - 1];
      const d = calcularDevolucion(estado, venta, e.lineas);
      exigir(d.efectivo <= turno.efectivo, 'En la caja solo hay ' + lempiras(turno.efectivo) + ' para devolver.');
      for (const l of d.fotos) {
        venta.devueltas[l.k] += l.n;
        if (!e.danado && meter(estado, venta.lineas[l.k], l.n)) turno.costo -= importe(l.costo, l.n, l.unidad);
      }
      venta.devuelto += d.monto;
      venta.devueltoCaja += d.efectivo;
      venta.devueltoOtros += d.otros;
      if (d.deuda) estado.clientes[venta.clienteI].saldo -= d.deuda;
      turno.devoluciones += d.monto;
      turno.devueltoCaja += d.efectivo;
      turno.devueltoOtros += d.otros;
      turno.efectivo -= d.efectivo;
      const nota = {numero: estado.notas.length + 1, hora: e.hora, factura: venta.numero, cliente: venta.cliente, lineas: d.fotos, descuento: d.bruto - d.monto, total: d.monto,
        efectivo: d.efectivo, otros: d.otros, deuda: d.deuda, danado: Boolean(e.danado)};
      estado.notas.push(nota);
      anotar(turno, e, 'Devolución', numeroFactura(venta.numero) + ' · ' + d.fotos.map(renglon).join(', '), d.monto, {nota});
    },
    compra(estado, e, turno) {
      const proveedor = estado.proveedores[e.proveedor];
      exigir(proveedor, 'Elige un proveedor.');
      const [l] = cuentaDe(estado, {lineas: [[e.lineas[0][0], 1, e.lineas[0][2]]]}).lineas;
      const p = estado.productos[l.i];
      l.n = e.lineas[0][1];
      exigir(!p.receta, 'Ese producto se prepara: compra sus insumos.');
      exigir(entero(l.n, 999999), 'Cantidad no válida.');
      const total = costoDe([l]);
      exigir(total <= turno.efectivo, 'No hay suficiente efectivo en caja: faltan ' + lempiras(total - turno.efectivo) + '.');
      if (p.lotes) {
        const lote = limpio(e.lote, 20);
        exigir(lote, 'Escribe el número de lote.');
        exigir(/^\d{4}-\d\d-\d\d$/.test(e.vence || ''), 'Escribe cuándo vence.');
        exigir(e.vence >= hoy, 'Ese producto ya está vencido: no lo recibas.');
        const igual = p.lotes.find(x => x.lote === lote);
        exigir(!igual || igual.vence === e.vence, 'Ese lote ya existe con otra fecha de vencimiento.');
        if (igual) igual.n += l.n; else p.lotes.push({lote, vence: e.vence, n: l.n});
        contar(p);
      } else meter(estado, l, l.n);
      turno.compras += total;
      turno.efectivo -= total;
      anotar(turno, e, 'Compra', proveedor + ' · ' + renglon(l), total);
      estado.hechos.compra = true;
    },
    compraInsumo(estado, e, turno) {
      const x = estado.insumos[e.k];
      exigir(x && entero(e.n, 99), 'Escribe cuántos paquetes, de 1 a 99.');
      const total = x.precio * e.n;
      exigir(total <= turno.efectivo, 'No hay suficiente efectivo en caja: faltan ' + lempiras(total - turno.efectivo) + '.');
      x.n += x.trae * e.n;
      turno.compras += total;
      turno.efectivo -= total;
      anotar(turno, e, 'Compra', x.nombre + ' · ' + e.n + ' × ' + x.paquete, total);
      estado.hechos.compra = estado.hechos.insumo = true;
    },
    merma(estado, e, turno) {
      const lineas = cuentaDe(estado, {lineas: e.lineas}).lineas;
      lineas.forEach(l => sacar(estado, l));
      turno.mermas += costoDe(lineas);
      anotar(turno, e, 'Merma', lineas.map(renglon).join(', '), costoDe(lineas));
    },
    bajaLote(estado, e, turno) {
      const p = estado.productos[e.i];
      const lote = p?.lotes?.find(x => x.lote === e.lote);
      exigir(lote && lote.n, 'Ese lote ya no tiene existencia.');
      const total = p.costo * lote.n;
      anotar(turno, e, 'Merma', lote.n + ' × ' + p.nombre + ' · lote ' + lote.lote, total);
      if (lote.vence && lote.vence < hoy) estado.hechos.vencido = true;
      lote.n = 0;
      contar(p);
      turno.mermas += total;
    },
    venta(estado, e, turno) {
      const cotizacion = e.cotizacion ? estado.cotizaciones[e.cotizacion - 1] : null;
      exigir(!e.cotizacion || (cotizacion && !cotizacion.factura), 'Esa cotización ya se vendió.');
      const abierta = e.cuenta ? buscarAbierta(estado, e.cuenta) : null;
      exigir(!abierta || abierta.lineas.length, 'Esa cuenta no tiene productos.');
      const cuenta = abierta ? {lineas: abierta.lineas, descuento: 0, total: brutoDe(abierta.lineas)} : cotizacion || cuentaDe(estado, e);
      const lineas = cuenta.lineas.map(l => ({...l, lotes: l.lotes?.map(x => [...x])}));
      if (!abierta) lineas.forEach(l => sacar(estado, l));
      const {total} = cuenta;
      const anticipo = abierta ? abierta.pagado : 0;
      const propina = e.propina || 0;
      exigir(propina === 0 || (rubro.propina && dinero(propina) && e.pago !== 'fiado'), 'Propina no válida.');
      const resta = total - anticipo;
      const aPagar = resta + propina;
      const venta = {hora: e.hora, numero: estado.factura + 1, total, pago: e.pago, lineas, descuento: cuenta.descuento, cliente: 'Consumidor final', clienteI: null, efectivo: abierta?.pagadoCaja || 0, otros: abierta?.pagadoOtros || 0,
        anticipo, propina, aPagar, recibido: aPagar, devueltas: lineas.map(() => 0), devuelto: 0, devueltoCaja: 0, devueltoOtros: 0, referencia: limpio(e.referencia, 30), origen: abierta ? abierta.nombre : ''};
      const clienteI = estado.clientes[e.cliente] ? e.cliente : abierta?.clienteI ?? null;
      const cliente = estado.clientes[clienteI];
      if (cliente) { venta.cliente = cliente.nombre; venta.clienteI = clienteI; }
      let caja = 0;
      if (e.pago === 'fiado') {
        exigir(cliente, 'Para fiar, elige a quién.');
        exigir(resta > 0, 'Ya está pagado.');
        cliente.saldo += resta;
        turno.fiado += resta;
        venta.recibido = 0;
        estado.hechos.fiado = true;
      } else if (e.pago === 'efectivo') {
        exigir(Number.isSafeInteger(e.recibido) && e.recibido >= aPagar, 'El efectivo recibido no alcanza.');
        venta.recibido = e.recibido;
        caja = aPagar;
      } else if (e.pago === 'mixto') {
        exigir(entero(e.efectivo, aPagar - 1), 'La parte en efectivo tiene que ser menor que el total.');
        exigir(e.resto === 'tarjeta' || e.resto === 'transferencia', 'Elige cómo paga el resto.');
        venta.resto = e.resto;
        venta.parte = caja = e.efectivo;
      } else exigir(e.pago === 'tarjeta' || e.pago === 'transferencia', 'Elige la forma de pago.');
      if (e.pago !== 'fiado') {
        /* La propina no es venta: se aparta para el personal. */
        const propinaCaja = Math.min(propina, caja);
        turno.propinas += propina;
        turno.propinasCaja += propinaCaja;
        turno.contado += caja - propinaCaja;
        turno.efectivo += caja;
        turno.otros += resta - (caja - propinaCaja);
        venta.efectivo += caja - propinaCaja;
        venta.otros += resta - (caja - propinaCaja);
      }
      turno.anticiposUsados += anticipo;
      estado.factura++;
      estado.ventas.push(venta);
      if (cotizacion) cotizacion.factura = venta.numero;
      if (abierta) estado.abiertas = estado.abiertas.filter(x => x !== abierta);
      if (lineas.some(l => l.unidad)) estado.hechos.medida = true;
      turno.ventas++;
      turno.costo += costoDe(lineas);
      anotar(turno, e, e.pago === 'fiado' ? 'Fiado' : 'Venta', (e.pago === 'fiado' ? venta.cliente + ' · ' : abierta ? abierta.nombre + ' · ' : '') + lineas.map(renglon).join(', '), total, {venta});
      estado.hechos.venta = true;
    }
  };

  function aplicar(estado, e) {
    const turno = estado.turnos.at(-1);
    exigir(Number.isSafeInteger(e.hora), 'Fecha inválida.');
    if (Object.hasOwn(LIBRES, e.tipo)) return LIBRES[e.tipo](estado, e, turno);
    exigir(Object.hasOwn(DE_CAJA, e.tipo), 'Movimiento desconocido.');
    exigir(turno.arqueo === null, 'La caja está cerrada. Ábrela en la sección Caja.');
    DE_CAJA[e.tipo](estado, e, turno);
  }

  const reconstruir = diario => { const estado = inicial(); diario.forEach(e => aplicar(estado, e)); return estado; };
  let diario = [];
  let estado = inicial();
  let aviso = '';
  try {
    /* El día de inicio se guarda: los vencimientos no deben cambiar a mitad de la práctica. */
    const guardado = JSON.parse(sessionStorage.getItem(clave) || 'null');
    if (guardado) {
      hoy = guardado.hoy;
      estado = reconstruir(guardado.diario);
      diario = guardado.diario;
    }
  } catch {
    hoy = diaDe(Date.now());
    estado = inicial();
    aviso = 'No se pudo recuperar la práctica anterior. Empiezas de nuevo.';
  }

  function guardar(siguiente) {
    const candidato = reconstruir(siguiente);
    try { sessionStorage.setItem(clave, JSON.stringify({hoy, diario: siguiente})); }
    catch { throw Error('El navegador no permite guardar. El movimiento no se aplicó.'); }
    diario = siguiente;
    estado = candidato;
  }

  return {
    id, rubro, aviso,
    get hoy() { return hoy; },
    get estado() { return estado; },
    get turno() { return estado.turnos.at(-1); },
    hay: (i, v) => hay(estado, i, v),
    linea: (i, n, v) => foto(estado, [i, n, v]),
    devolucion: (numero, lineas) => calcularDevolucion(estado, estado.ventas[numero - 1], lineas),
    registrar(evento) { guardar([...diario, {...evento, hora: Date.now()}]); },
    reiniciar() { hoy = diaDe(Date.now()); guardar([]); }
  };
}
