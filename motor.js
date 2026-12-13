'use strict';
/* Reglas del negocio de práctica. Sin DOM. El estado se reconstruye desde un diario
   de movimientos y todos los importes van en centavos.
   Producto: nombre, precio, costo, existencia, emoji, categoría, ISV y, si hace falta, extras:
     unidad    'lb' o 'm': la cantidad va en centésimas (150 = 1.50 lb)
     caja      se compra por caja o rollo: {nombre, trae}
     tallas    [[nombre, existencia], …]
     lotes     [[lote, días que faltan para vencer, existencia], …]
     receta    [[insumo, cantidad], …]: no tiene existencia propia
     servicio  true: se cobra, pero no se cuenta en el inventario */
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
      ['Azúcar suelta', 1400, 1050, 4500, '🍚', 'Por libra', 0, {unidad: 'lb', caja: {nombre: 'Saco de 100 lb', trae: 10000}}],
      ['Cerveza en lata', 4000, 3000, 24, '🍺', 'Bebidas', 18]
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
      ['Mano de obra (hora)', 30000, 15000, 0, '🔧', 'Servicios', 15, {servicio: true}],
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
  },
  /* Práctica de autoimpresor: un negocio que hoy llena talonario y empieza a facturar con sistema. */
  autoimpresor: {
    nombre: 'Autoimpresor', resumen: 'Clientes · Cotizaciones · Facturas · Anulaciones', negocio: 'Creaciones Mariela', fondo: 0, esAutoimpresor: true,
    productos: [
      ['Camiseta personalizada', 25000, 14000, 40, '👕', 'Productos', 15],
      ['Taza personalizada', 18000, 9000, 24, '☕', 'Productos', 15],
      ['Caja de regalo', 35000, 20000, 12, '🎁', 'Productos', 15],
      ['Arreglo de globos', 60000, 28000, 8, '🎈', 'Productos', 15],
      ['Canasta de granos', 45000, 33000, 10, '🧺', 'Productos', 0],
      ['Diseño de logo', 150000, 0, 0, '🎨', 'Servicios', 15, {servicio: true}],
      ['Decoración de evento', 850000, 300000, 0, '🎉', 'Servicios', 15, {servicio: true}],
      ['Entrega a domicilio', 10000, 5000, 0, '🛵', 'Servicios', 15, {servicio: true}]
    ],
    clientes: ['Comercial El Roble', 'Colegio Nueva Luz', 'Ana Ejemplo'], proveedores: ['Proveedor local'],
    propio: ['emisor', 'Pon los datos de tu negocio', 'fiscal']
  }
};
/* Clientes de ejemplo que ya traen su RTN (en equis: no es un número de verdad). */
const CON_RTN = ['Taller Don Luis', 'Constructora Lempira', 'Oficina de enfrente', 'Clínica del barrio', 'Transportes del Sur', 'Comercial El Roble', 'Colegio Nueva Luz'];
const LOGOS = {cafeteria: '☕', pulperia: '🏪', ferreteria: '🔩', comedor: '🍛', farmacia: '💊', taller: '🔧', boutique: '👗', autoimpresor: '🎀'};
/* Si pasa de esta cantidad, la factura lleva siempre los datos del cliente (Acuerdo 481-2017, art. 11). */
const TOPE_SIN_DATOS = 1000000;
const MINIMO = 6;
const UNIDADES = {lb: 'libra', m: 'metro'};

function lempiras(c) {
  const signo = c < 0 ? '−' : '';
  return signo + 'L ' + (Math.abs(c) / 100).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
}
const importe = (valor, n, unidad) => unidad ? Math.round(valor * n / 100) : valor * n;
const cantidad = (n, unidad) => unidad ? String(n / 100) + ' ' + unidad : String(n);
const renglon = l => (l.unidad ? cantidad(l.n, l.unidad) + ' de ' : l.n + ' × ') + l.nombre;

/* Los precios de venta incluyen ISV. Tasas de ejemplo: exento, 15 % o 18 %.
   Cada línea guarda nombre, precio y costo del momento, para que un cambio de precio no altere ventas viejas.
   El descuento se reparte entre los grupos según su peso. Lo exonerado ya viene sin impuesto. */
const brutoDe = lineas => lineas.reduce((s, l) => s + importe(l.precio, l.n, l.unidad), 0);
const costoDe = lineas => lineas.reduce((s, l) => s + importe(l.costo, l.n, l.unidad), 0);
function desglose(lineas, descuento = 0) {
  const subtotal = brutoDe(lineas);
  const suma = cual => brutoDe(lineas.filter(cual));
  const parte = bruto => subtotal ? Math.round(descuento * bruto / subtotal) : 0;
  const libre = suma(l => !l.isv && !l.exonerado), exon = suma(l => l.exonerado), alto = suma(l => l.isv === 18);
  const exento = libre - parte(libre), exonerado = exon - parte(exon), con18 = alto - parte(alto);
  const con15 = subtotal - descuento - exento - exonerado - con18;
  const gravado = Math.round(con15 / 1.15), gravado18 = Math.round(con18 / 1.18);
  return {subtotal, descuento, exento, exonerado, gravado, isv: con15 - gravado, gravado18, isv18: con18 - gravado18, total: subtotal - descuento};
}
const sinImpuesto = l => ({...l, precio: l.isv ? Math.round(l.precio / (1 + l.isv / 100)) : l.precio, exonerado: l.isv > 0, isv: 0});

/* Importe en letras, como se escribe en la factura. */
function enLetras(c) {
  const U = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE', 'VEINTIÚN', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
  const D = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
  const C = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
  const menor = n => n < 30 ? U[n] : D[Math.floor(n / 10)] + (n % 10 ? ' Y ' + U[n % 10] : '');
  const centena = n => n === 100 ? 'CIEN' : [C[Math.floor(n / 100)], menor(n % 100)].filter(Boolean).join(' ');
  const n = Math.floor(c / 100);
  const millones = Math.floor(n / 1e6), miles = Math.floor(n / 1000) % 1000, resto = n % 1000;
  const texto = [millones && (millones === 1 ? 'UN MILLÓN' : centena(millones) + ' MILLONES'), miles && (miles === 1 ? 'MIL' : centena(miles) + ' MIL'), resto && centena(resto)].filter(Boolean).join(' ') || 'CERO';
  return texto + (millones && !(n % 1e6) ? ' DE' : '') + (n === 1 ? ' LEMPIRA' : ' LEMPIRAS') + ' CON ' + String(c % 100).padStart(2, '0') + '/100';
}
const serie = (letras, n) => letras + String(n).padStart(6, '0');
/* Mismo orden que una factura de verdad: establecimiento, punto de emisión, tipo (01 factura, 06 nota de crédito) y número. Las equis dicen que es práctica. */
const fiscal = (tipo, n) => 'XXX-XXX-' + tipo + '-' + String(n).padStart(8, '0');
const numeroFactura = n => fiscal('01', n);
const numeroNota = n => fiscal('06', n);
const CAI = 'XXXXXX-XXXXXX-XXXXXX-XXXXXX-XXXXXX-XX';
const tipoDocumento = d => d.length === 13 ? 'Identidad' : 'RTN';
const numeroCotizacion = n => serie('COT-', n);
const numeroOrden = n => serie('ORD-', n);

/* Fechas de calendario en texto AAAA-MM-DD, para poder compararlas y restarlas sin horas. */
const diaDe = (t, mas = 0) => { const d = new Date(t); d.setHours(12); d.setDate(d.getDate() + mas); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

function crearNegocio(id) {
  const rubro = RUBROS[id];
  const clave = 'legacy.practica.v5.' + id;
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
      productos: rubro.productos.map(([nombre, precio, costo, , emoji, categoria, isv, extra], i) => ({nombre, precio, costo, emoji, categoria, isv, codigo: String(1001 + i), quitado: false, unidad: extra?.unidad || '', caja: extra?.caja || null, receta: extra?.receta || null, servicio: Boolean(extra?.servicio),
        tallas: extra?.tallas ? extra.tallas.map(([t, n]) => ({nombre: t, n})) : null, lotes: extra?.lotes ? extra.lotes.map(([lote, dias, n]) => ({lote, vence: diaDe(hoy + 'T12:00', dias), n})) : null, hay: rubro.productos[i][3]})),
      insumos: (rubro.insumos || []).map(x => ({...x})),
      factura: 0, ventas: [], notas: [], cotizaciones: [],
      esperas: [], turnoEspera: 0,
      abiertas: [], numeroAbierta: 0, numeroOrden: 0, comandas: [],
      clientes: rubro.clientes.map(nombre => ({nombre, documento: CON_RTN.includes(nombre) ? 'X'.repeat(14) : '', telefono: '', correo: '', saldo: 0})),
      emisor: {nombre: rubro.negocio, logo: LOGOS[id], direccion: 'Dirección inventada, Honduras', telefono: 'XXXX-XXXX', correo: 'correo@ejemplo', pie: '¡Gracias por su compra!'},
      /* Autorizaciones de impresión: la que se usa y la que se pide antes de que venza. */
      rangos: [{desde: 1, hasta: 100, limite: diaDe(hoy + 'T12:00', 45)}],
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
    if (p.servicio) return 999;
    if (p.receta) return Math.min(...p.receta.map(([k, q]) => Math.floor(estado.insumos[k].n / q)));
    return p.tallas && v != null ? p.tallas[v].n : p.hay;
  }
  /* Saca del inventario. En farmacia sale primero lo que vence primero, y queda anotado de qué lote. */
  function sacar(estado, l) {
    const p = estado.productos[l.i];
    const quedan = hay(estado, l.i, l.v);
    exigir(l.n <= quedan, (quedan ? 'Solo quedan ' + cantidad(quedan, p.unidad) : 'Ya no queda') + ' de ' + l.nombre + '.');
    if (p.servicio) return;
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
    if (p.receta || p.servicio) return false;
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
  /* El rango que toca usar: el primero que no se ha acabado ni ha vencido. */
  const rangoDe = estado => estado.rangos.find(x => x.hasta > estado.factura && x.limite >= hoy) || null;
  const ventaDe = (estado, numero) => estado.ventas.find(v => v.numero === numero);
  function documentoDe(texto) {
    const d = limpio(texto, 30).replace(/[\s-]/g, '').toUpperCase();
    exigir(!d || /^[\dX]{13,14}$/.test(d), 'El RTN lleva 14 números y la identidad 13.');
    return d;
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
      const viejo = estado.clientes[e.i];
      const nombre = limpio(e.nombre, 61);
      exigir(nombre.length >= 2 && nombre.length <= 60, 'El nombre debe tener entre 2 y 60 caracteres.');
      exigir(!estado.clientes.some(c => c !== viejo && c.nombre.toLowerCase() === nombre.toLowerCase()), 'Ese cliente ya existe.');
      const ficha = {nombre, documento: documentoDe(e.documento), telefono: limpio(e.telefono, 20), correo: limpio(e.correo, 60)};
      exigir(!ficha.documento || /^X+$/.test(ficha.documento) || !estado.clientes.some(c => c !== viejo && c.documento === ficha.documento), 'Ese RTN o identidad ya lo tiene otro cliente.');
      if (viejo) Object.assign(viejo, ficha); else estado.clientes.push({...ficha, saldo: 0});
      if (ficha.documento) estado.hechos.cliente = true;
    },
    emisor(estado, e) {
      const nombre = limpio(e.nombre, 50);
      exigir(nombre.length >= 2, 'Escribe el nombre de tu negocio.');
      estado.emisor = {nombre, logo: limpio(e.logo, 8) || estado.emisor.logo, direccion: limpio(e.direccion, 80) || 'Dirección inventada, Honduras', telefono: limpio(e.telefono, 20) || 'XXXX-XXXX', correo: limpio(e.correo, 60) || 'correo@ejemplo', pie: limpio(e.pie, 80) || '¡Gracias por su compra!'};
      estado.hechos.emisor = true;
    },
    /* Se puede pedir el siguiente rango cuando falten dos meses o menos, o cuando se acabe (art. 59). */
    rango(estado) {
      const r = rangoDe(estado);
      const ultimo = estado.rangos.at(-1);
      exigir(!r || r === ultimo, 'Ya tienes pedido el siguiente rango.');
      exigir(!r || diasEntre(hoy, r.limite) <= 60, 'Todavía falta para el vencimiento: se pide en los últimos dos meses o cuando se acaba.');
      estado.rangos.push({desde: ultimo.hasta + 1, hasta: ultimo.hasta + 100, limite: diaDe(hoy + 'T12:00', 365)});
      estado.hechos.rango = true;
    },
    vencerRango(estado) {
      exigir(rangoDe(estado), 'Ya no tienes un rango vigente.');
      rangoDe(estado).limite = diaDe(hoy + 'T12:00', -1);
    },
    /* Mercadería que entra sin pagarse de una caja: solo en la práctica de autoimpresor. */
    entrada(estado, e) {
      const p = estado.productos[e.i];
      exigir(p && !p.receta && !p.servicio && !p.tallas && !p.lotes && entero(e.n, 999), 'Escribe cuántos entraron, de 1 a 999.');
      p.hay += e.n;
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
      const ficha = {nombre, precio: e.precio, costo: e.costo, emoji: limpio(e.emoji, 8) || '📦', categoria: limpio(e.categoria, 24) || 'Otros', isv: [15, 18].includes(Number(e.isv)) ? Number(e.isv) : e.isv === true ? 15 : 0, codigo};
      if (viejo) { Object.assign(viejo, ficha); return; }
      exigir(estado.productos.length < 100, 'La demo admite hasta 100 productos.');
      exigir(e.servicio || Number.isSafeInteger(e.existencia) && e.existencia >= 0 && e.existencia <= 99900, 'Escribe cuántos tienes.');
      const tallas = [...new Set((e.tallas || []).map(t => limpio(t, 20)).filter(Boolean))].slice(0, 20);
      exigir(!e.vence || e.vence >= hoy, 'Esa fecha de vencimiento ya pasó.');
      const nuevo = {...ficha, quitado: false, unidad: !tallas.length && UNIDADES[e.unidad] ? e.unidad : '', caja: null, receta: null, servicio: Boolean(e.servicio), hay: e.servicio ? 0 : e.existencia,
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
        cliente: estado.clientes[e.cliente]?.nombre || 'Consumidor final', documento: estado.clientes[e.cliente]?.documento || '', factura: null});
      estado.hechos.cotizacion = true;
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
      const venta = ventaDe(estado, e.numero);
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
      const nota = {numero: estado.notas.length + 1, hora: e.hora, factura: venta.numero, horaFactura: venta.hora, emisor: venta.emisor, limite: venta.limite, motivo: limpio(e.motivo, 60) || (e.danado ? 'Devolución: producto dañado' : 'Devolución de producto'), cliente: venta.cliente, documento: venta.documento, lineas: d.fotos, descuento: d.bruto - d.monto, total: d.monto,
        efectivo: d.efectivo, otros: d.otros, deuda: d.deuda, danado: Boolean(e.danado)};
      estado.notas.push(nota);
      anotar(turno, e, 'Devolución', numeroFactura(venta.numero) + ' · ' + d.fotos.map(renglon).join(', '), d.monto, {nota});
    },
    /* Anular no borra: la factura conserva su número, queda marcada y se deshace todo lo que movió. */
    anular(estado, e, turno) {
      const venta = ventaDe(estado, e.numero);
      exigir(venta, 'No se encontró esa factura.');
      exigir(!venta.anulada, 'Esa factura ya está anulada.');
      exigir(!venta.devuelto, 'Ya tiene una nota de crédito: no se puede anular.');
      const motivo = limpio(e.motivo, 60);
      exigir(motivo, 'Escribe por qué la anulas.');
      const d = calcularDevolucion(estado, venta, venta.lineas.map((l, k) => [k, l.n]));
      exigir(d.efectivo <= turno.efectivo, 'En la caja solo hay ' + lempiras(turno.efectivo) + ' para devolver.');
      venta.lineas.forEach((l, k) => {
        venta.devueltas[k] = l.n;
        if (e.entregado) return;
        const {receta} = estado.productos[l.i];
        if (receta) receta.forEach(([x, q]) => { estado.insumos[x].n += q * l.n; }); else meter(estado, l, l.n);
        turno.costo -= importe(l.costo, l.n, l.unidad);
      });
      Object.assign(venta, {anulada: {motivo, hora: e.hora}, devuelto: d.monto, devueltoCaja: d.efectivo, devueltoOtros: d.otros});
      if (d.deuda) estado.clientes[venta.clienteI].saldo -= d.deuda;
      turno.devoluciones += d.monto;
      turno.devueltoCaja += d.efectivo;
      turno.devueltoOtros += d.otros;
      turno.efectivo -= d.efectivo;
      const cotizacion = estado.cotizaciones.find(c => c.factura === venta.numero);
      if (cotizacion) cotizacion.factura = null;
      anotar(turno, e, 'Anulación', numeroFactura(venta.numero) + ' · ' + motivo, d.monto, {venta});
      estado.hechos.anulada = true;
    },
    compra(estado, e, turno) {
      const proveedor = estado.proveedores[e.proveedor];
      exigir(proveedor, 'Elige un proveedor.');
      const [l] = cuentaDe(estado, {lineas: [[e.lineas[0][0], 1, e.lineas[0][2]]]}).lineas;
      const p = estado.productos[l.i];
      l.n = e.lineas[0][1];
      exigir(!p.receta, 'Ese producto se prepara: compra sus insumos.');
      exigir(!p.servicio, 'Un servicio no se compra para el inventario.');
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
      const rango = rangoDe(estado);
      exigir(rango, 'Tu CAI venció o se acabó el rango. Pide el siguiente en Facturación.');
      const cuenta = abierta ? {lineas: abierta.lineas, descuento: 0, total: brutoDe(abierta.lineas)} : cotizacion || cuentaDe(estado, e);
      /* Al cliente exonerado no se le cobra el ISV, pero la factura tiene que llevar su orden de compra exenta. */
      const exonerado = e.exonerado ? {orden: limpio(e.exonerado.orden, 30), constancia: limpio(e.exonerado.constancia, 30), sag: limpio(e.exonerado.sag, 30)} : null;
      exigir(!exonerado || !abierta && !cuenta.descuento, 'La venta exonerada se hace desde Vender y sin descuento.');
      exigir(!exonerado || exonerado.orden || exonerado.sag, 'Escribe la orden de compra exenta o el registro de la SAG.');
      const lineas = cuenta.lineas.map(l => ({...(exonerado ? sinImpuesto(l) : l), lotes: l.lotes?.map(x => [...x])}));
      if (!abierta) lineas.forEach(l => sacar(estado, l));
      const total = exonerado ? brutoDe(lineas) : cuenta.total;
      const anticipo = abierta ? abierta.pagado : 0;
      const propina = e.propina || 0;
      exigir(propina === 0 || (rubro.propina && dinero(propina) && e.pago !== 'fiado'), 'Propina no válida.');
      const resta = total - anticipo;
      const aPagar = resta + propina;
      const venta = {hora: e.hora, numero: Math.max(estado.factura + 1, rango.desde), limite: rango.limite, rango: [rango.desde, rango.hasta], emisor: {...estado.emisor}, exonerado, documento: '', nota: limpio(e.nota, 120), anulada: null, total, pago: e.pago, lineas, descuento: cuenta.descuento, cliente: 'Consumidor final', clienteI: null, efectivo: abierta?.pagadoCaja || 0, otros: abierta?.pagadoOtros || 0,
        anticipo, propina, aPagar, recibido: aPagar, devueltas: lineas.map(() => 0), devuelto: 0, devueltoCaja: 0, devueltoOtros: 0, referencia: limpio(e.referencia, 30), origen: abierta ? abierta.nombre : ''};
      const clienteI = estado.clientes[e.cliente] ? e.cliente : abierta?.clienteI ?? null;
      const cliente = estado.clientes[clienteI];
      if (cliente) { venta.cliente = cliente.nombre; venta.documento = cliente.documento; venta.clienteI = clienteI; }
      exigir(total <= TOPE_SIN_DATOS || venta.documento, 'Pasa de L 10,000: la factura tiene que llevar el nombre y el RTN o la identidad del cliente.');
      exigir(!exonerado || venta.documento, 'El cliente exonerado necesita su RTN.');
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
      estado.factura = venta.numero;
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
    devolucion: (numero, lineas) => calcularDevolucion(estado, ventaDe(estado, numero), lineas),
    venta: numero => ventaDe(estado, numero),
    /* Cómo va la autorización: número que sigue, cuántas quedan y cuántos días faltan. */
    get autorizacion() {
      const r = rangoDe(estado);
      const vigente = r || estado.rangos.at(-1);
      const sigue = Math.max(estado.factura + 1, vigente.desde);
      return {vigente: Boolean(r), desde: vigente.desde, hasta: vigente.hasta, limite: vigente.limite, sigue, usadas: sigue - vigente.desde, quedan: vigente.hasta - sigue + 1, dias: diasEntre(hoy, vigente.limite),
        siguiente: r && r !== estado.rangos.at(-1) ? estado.rangos.at(-1) : null, sinUsar: estado.rangos.filter(x => x.limite < hoy).reduce((s, x) => s + Math.max(0, x.hasta - Math.max(x.desde - 1, estado.ventas.filter(v => v.numero <= x.hasta).at(-1)?.numero || 0)), 0)};
    },
    /* Libro de ventas: una fila por documento. Las anuladas salen en cero y las notas de crédito restan. */
    get libro() {
      const cero = {exento: 0, exonerado: 0, gravado: 0, isv: 0, gravado18: 0, isv18: 0, total: 0};
      const filas = [...estado.ventas.map(v => ({hora: v.hora, tipo: 'Factura', numero: numeroFactura(v.numero), cliente: v.cliente, documento: v.documento, estado: v.anulada ? 'Anulada' : 'Vigente', ...(v.anulada ? cero : desglose(v.lineas, v.descuento))})),
        ...estado.notas.map(n => { const d = desglose(n.lineas, n.descuento); return {hora: n.hora, tipo: 'Nota de crédito', numero: numeroNota(n.numero), cliente: n.cliente, documento: n.documento, estado: 'Vigente', ...Object.fromEntries(Object.keys(cero).map(k => [k, -d[k]]))}; })].sort((a, b) => a.hora - b.hora);
      return {filas, totales: Object.fromEntries(Object.keys(cero).map(k => [k, filas.reduce((s, f) => s + f[k], 0)]))};
    },
    registrar(evento) { guardar([...diario, {...evento, hora: Date.now()}]); },
    reiniciar() { hoy = diaDe(Date.now()); guardar([]); }
  };
}
