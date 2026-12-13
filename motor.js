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

/* Los precios de venta incluyen ISV. Tasas de ejemplo: exento o 15 %. */
function desglose(rubro, lineas) {
  let exento = 0;
  let conImpuesto = 0;
  for (const [i, n] of lineas) {
    const p = rubro.productos[i];
    if (p[6]) conImpuesto += p[1] * n;
    else exento += p[1] * n;
  }
  const gravado = Math.round(conImpuesto / 1.15);
  return {exento, gravado, isv: conImpuesto - gravado, total: exento + conImpuesto};
}
const numeroFactura = n => 'PRAC-' + String(n).padStart(6, '0');

function crearNegocio(id) {
  const rubro = RUBROS[id];
  const clave = 'legacy.practica.v3.' + id;

  function exigir(ok, mensaje) { if (!ok) throw Error(mensaje); }
  const entero = (n, max) => Number.isSafeInteger(n) && n > 0 && n <= max;

  function turnoNuevo(fondo) {
    return {fondo, efectivo: fondo, contado: 0, fiado: 0, otros: 0, abonos: 0, compras: 0, costo: 0, mermas: 0, ventas: 0, arqueo: null, movimientos: []};
  }
  function inicial() {
    return {
      existencias: rubro.productos.map(p => p[3]),
      factura: 0,
      clientes: rubro.clientes.map(nombre => ({nombre, saldo: 0})),
      proveedores: [...rubro.proveedores],
      turnos: [turnoNuevo(rubro.fondo)],
      hechos: {venta: false, compra: false, fiado: false, abono: false, cierre: false}
    };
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
    exigir(['venta', 'compra', 'merma'].includes(e.tipo), 'Movimiento desconocido.');
    exigir(Array.isArray(e.lineas) && e.lineas.length > 0, 'Agrega al menos un producto.');
    let total = 0;
    let costo = 0;
    const partes = [];
    for (const [i, n] of e.lineas) {
      const p = rubro.productos[i];
      exigir(p && entero(n, 999), 'Cantidad no válida.');
      const sale = e.tipo !== 'compra';
      exigir(!sale || n <= estado.existencias[i], 'Solo quedan ' + estado.existencias[i] + ' de ' + p[0] + '.');
      estado.existencias[i] += sale ? -n : n;
      total += (e.tipo === 'venta' ? p[1] : p[2]) * n;
      costo += p[2] * n;
      partes.push(n + ' × ' + p[0]);
    }
    const detalle = partes.join(', ');
    if (e.tipo === 'venta') {
      const venta = {hora: e.hora, numero: estado.factura + 1, total, pago: e.pago, lineas: e.lineas.map(l => [...l]), cliente: 'Consumidor final', recibido: total, referencia: String(e.referencia || '').slice(0, 30)};
      const cliente = estado.clientes[e.cliente];
      if (cliente) venta.cliente = cliente.nombre;
      if (e.pago === 'fiado') {
        exigir(cliente, 'Para fiar, elige a quién.');
        cliente.saldo += total;
        turno.fiado += total;
        venta.recibido = 0;
        estado.hechos.fiado = true;
      } else if (e.pago === 'efectivo') {
        exigir(Number.isSafeInteger(e.recibido) && e.recibido >= total, 'El efectivo recibido no alcanza.');
        venta.recibido = e.recibido;
        turno.contado += total;
        turno.efectivo += total;
      } else {
        exigir(e.pago === 'tarjeta' || e.pago === 'transferencia', 'Elige la forma de pago.');
        turno.otros += total;
      }
      estado.factura++;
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
    registrar(evento) { guardar([...diario, {...evento, hora: Date.now()}]); },
    reiniciar() { guardar([]); }
  };
}
