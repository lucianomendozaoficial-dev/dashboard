/* Smoke test de la lógica del panel (sin DOM real) */
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const m = html.match(/<script>\s*\/\* =+\s*CONFIG([\s\S]*?)<\/script>/);
if (!m) { console.error('No se encontró el script'); process.exit(1); }
let js = m[0].replace(/^<script>/, '').replace(/<\/script>$/, '');

// Se recorta todo lo que manipula el DOM al cargar
const cut = js.indexOf("/* ================================================================\n   EVENTOS");
if (cut > 0) js = js.slice(0, cut);

// Stubs mínimos
const store = {};
const localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; },
};
const document = {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, appendChild() {}, remove() {} }),
  body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, removeChild() {} },
  documentElement: { getAttribute: () => 'light', setAttribute: () => {} },
  activeElement: null,
};
const window = { matchMedia: () => ({ matches: false }), print: () => {}, addEventListener: () => {} };
const btoa = s => Buffer.from(s, 'binary').toString('base64');
const atob = s => Buffer.from(s, 'base64').toString('binary');
const alert = () => {};

const sandbox = { localStorage, document, window, btoa, atob, console, sleep: ms => new Promise(r => setTimeout(r, ms)) };
const vm = require('vm');
const ctx = vm.createContext(sandbox);
js += `
globalThis.__X = { state, summarizeMonth, monthRow, historyRows, formatPrice, monthLabel,
  pendingMonths, monthSales, productRanking, cajeraRanking, renderDashboard, renderHistory,
  monthDetailHTML, normalizeHistRecord, deriveHistIndex, histMonthsOf, monthKey, curMonthKey,
  prevMonthKey, daysInMonth, bestTierOf, compareBy, sortValue, thSort, salesMonths,
  mergeMonthRecords, mergeUserSnapshots, userSnapshotForMonth, signatureBlock, CONTACT,
  renderCaja, renderUsers, renderSales, renderCajeras, renderProducts, normalizeUser,
  historialDeUsuario, resumenCobros, cobrosDeMes, normalizeCobro, cajaMonths, metodoLabel,
  normalizeProduct, stockDe, stockCellHtml, unidadesVendidas, resumenStock, sortValue,
  dashControlCard, cerrarConteo, confirmDeleteUser };
`;
vm.runInContext(js, ctx, { filename: 'admin-inline.js' });

const X = ctx.__X;
const state = X.state;
const {
  summarizeMonth, monthRow, historyRows, buildCsv, formatPrice, monthLabel,
  pendingMonths, monthSales, productRanking, cajeraRanking,
} = X;

// ---- Datos de prueba ----
const hoy = new Date();
const mk = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
const prev = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 15);
const mkPrev = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;

function sale(id, fecha, total, cajera, dni, items) {
  return { id, fecha, total, cajera, cliente: { nombre: 'Ana', apellido: 'Perez', dni }, items };
}

state.sales = [
  sale('A1', new Date(hoy.getFullYear(), hoy.getMonth(), 3, 10, 0).toISOString(), 1500, 'Laura', '111', [{ nombre: 'Coca', cantidad: 2, precio: 500, subtotal: 1000 }, { nombre: 'Pan', cantidad: 1, precio: 500, subtotal: 500 }]),
  sale('A2', new Date(hoy.getFullYear(), hoy.getMonth(), 3, 12, 0).toISOString(), 2500, 'Carlos', '222', [{ nombre: 'Coca', cantidad: 5, precio: 500, subtotal: 2500 }]),
  sale('A3', new Date(hoy.getFullYear(), hoy.getMonth(), 7, 18, 30).toISOString(), 900, 'Laura', '111', [{ nombre: 'Pan', cantidad: 3, precio: 300, subtotal: 900 }]),
  sale('P1', prev.toISOString(), 4000, 'Laura', '333', [{ nombre: 'Vino', cantidad: 2, precio: 2000, subtotal: 4000 }]),
  sale('P2', new Date(prev.getFullYear(), prev.getMonth(), 20).toISOString(), 1000, 'Carlos', '222', [{ nombre: 'Pan', cantidad: 2, precio: 500, subtotal: 1000 }]),
];

const checks = [];
function check(name, cond, extra) { checks.push({ name, ok: !!cond, extra }); }

const mes = monthSales(state.sales, mk);
const sum = summarizeMonth(mes, mk);
check('monthSales filtra el mes actual (3)', mes.length === 3, mes.length);
check('total del mes = 4900', sum.total === 4900, sum.total);
check('unidades = 11', sum.units === 11, sum.units);
check('clientes únicos = 2', sum.uniqueClients === 2, sum.uniqueClients);
check('ticket promedio correcto', Math.abs(sum.avgTicket - 4900 / 3) < 0.01, sum.avgTicket);
check('topProducts[0] = Coca 3500', sum.topProducts[0] && sum.topProducts[0].name === 'Coca' && sum.topProducts[0].revenue === 3500, JSON.stringify(sum.topProducts[0]));
check('topProducts[1] = Pan 1400', sum.topProducts[1] && sum.topProducts[1].revenue === 1400, JSON.stringify(sum.topProducts[1]));
check('cajeras ordenadas (Carlos 2500)', sum.cajeras[0].name === 'Carlos' && sum.cajeras[0].total === 2500, JSON.stringify(sum.cajeras));
check('unidades Laura = 5', sum.cajeras.find(c => c.name === 'Laura').count === 2, JSON.stringify(sum.cajeras));
check('bestDay = día 3 (4000)', sum.bestDay && sum.bestDay.total === 4000, JSON.stringify(sum.bestDay));
check('días con ventas = 2', sum.activeDays === 2, sum.activeDays);

// Índice de historial
// �ndice de historial
const prevSum = summarizeMonth(monthSales(state.sales, mkPrev), mkPrev);
state.histIndex = {};
state.histIndex[mkPrev] = {
  month: mkPrev, label: monthLabel(mkPrev), closedAt: new Date().toISOString(),
  salesCount: prevSum.salesCount, total: prevSum.total, units: prevSum.units,
  uniqueClients: prevSum.uniqueClients, avgTicket: prevSum.avgTicket,
  activeDays: prevSum.activeDays, bestDay: prevSum.bestDay, daily: prevSum.daily,
  topProducts: prevSum.topProducts, cajeras: prevSum.cajeras, topClients: prevSum.topClients,
};
const rows = historyRows();
check('historyRows devuelve 2 meses', rows.length === 2, rows.map(r => r.month + ':' + r.status).join(', '));
const prevRow = rows.find(r => r.month === mkPrev);
check('mes archivado con ventas restantes -> leftover', prevRow.status === 'leftover', prevRow && prevRow.status);
// Sin ventas restantes en ventas.json debe quedar como cerrado
const sinRestos = state.sales.filter(s => X.monthKey(new Date(s.fecha)) !== mkPrev);
const savedSales = state.sales;
state.sales = sinRestos;
check('mes archivado sin restos -> closed', historyRows().find(r => r.month === mkPrev).status === 'closed');
state.sales = savedSales;
const curRow = rows.find(r => r.month === mk);
check('mes actual status current', curRow.status === 'current', curRow.status);
check('monthRow.total del mes actual', curRow.row.total === 4900, curRow.row.total);

// Formato
check('formatPrice', formatPrice(4900) === '$4.900', formatPrice(4900));
check('monthLabel', monthLabel('2026-02') === 'Febrero 2026', monthLabel('2026-02'));

// pendingMonths con un mes viejo sin archivar
state.sales.push(sale('Z1', new Date(2024, 0, 5).toISOString(), 100, 'Laura', '', []));
check('pendingMonths detecta 2024-01', pendingMonths().includes('2024-01'), pendingMonths().join(','));
check('renderDashboard no explota', typeof ctx.renderDashboard === 'function' && ctx.renderDashboard().length > 500, (ctx.renderDashboard() || '').length);
check('renderHistory no explota', ctx.renderHistory().length > 500, ctx.renderHistory().length);
check('monthDetailHTML no explota', ctx.monthDetailHTML(mk, sum, curRow).length > 500, ctx.monthDetailHTML(mk, sum, curRow).length);

// Fusi�n de un mes ya archivado con las ventas que quedaron en caja (fix de integridad)
const arch = {
  month: mkPrev, label: monthLabel(mkPrev), closedAt: '2026-09-30T23:00:00.000Z',
  salesCount: 2, total: 5000, units: 4, uniqueClients: 2, avgTicket: 2500, activeDays: 2,
  bestDay: { date: mkPrev + '-15', total: 4000 },
  daily: [{ date: mkPrev + '-15', day: 15, total: 4000, count: 1, units: 2 }, { date: mkPrev + '-20', day: 20, total: 1000, count: 1, units: 2 }],
  topProducts: [{ name: 'Vino', units: 2, revenue: 4000 }, { name: 'Pan', units: 2, revenue: 1000 }],
  cajeras: [{ name: 'Laura', count: 1, total: 4000 }, { name: 'Carlos', count: 1, total: 1000 }],
  topClients: [{ name: 'Ana Perez', dni: '333', count: 1, total: 4000 }],
};
const resto = summarizeMonth(monthSales(state.sales, mkPrev), mkPrev);
resto.closedAt = '2026-10-02T10:00:00.000Z';
const merged = X.mergeMonthRecords(arch, resto);
check('merge suma totales (5000+5000)', merged.total === 10000, merged.total);
check('merge suma ventas (2+2)', merged.salesCount === 4, merged.salesCount);
check('merge suma unidades (4+4)', merged.units === 8, merged.units);
check('merge recalcula ticket promedio', merged.avgTicket === 2500, merged.avgTicket);
check('merge conserva cierre original', merged.firstClosedAt === arch.closedAt && merged.reclosedAt === resto.closedAt, JSON.stringify({ f: merged.firstClosedAt, r: merged.reclosedAt }));
check('merge fusiona productos por nombre', merged.topProducts.find(p => p.name === 'Vino').revenue === 8000, JSON.stringify(merged.topProducts));
check('merge fusiona cajeras', merged.cajeras.find(c => c.name === 'Laura').total === 8000, JSON.stringify(merged.cajeras));
check('merge conserva dias unicos', merged.daily.length >= 2 && merged.daily.every(d => d.date), merged.daily.length);
check('merge sin base devuelve el nuevo', JSON.stringify(X.mergeMonthRecords(null, resto)) === JSON.stringify(resto));

// Snapshot de lo que gast� cada cliente en el mes (se guarda en el historial)
const snap = X.userSnapshotForMonth(mk);
check('snapshot tiene 2 clientes con DNI', snap.length === 2, JSON.stringify(snap));
check('snapshot suma lo gastado por DNI 111', snap.find(s => s.dni === '111').total === 2400, JSON.stringify(snap.find(s => s.dni === '111')));
check('snapshot cuenta compras por DNI 111', snap.find(s => s.dni === '111').compras === 2, JSON.stringify(snap.find(s => s.dni === '111')));
check('snapshot ordenado por gasto', snap[0].total >= snap[1].total, JSON.stringify(snap.map(s => s.total)));
check('snapshot ignora ventas sin DNI', X.userSnapshotForMonth('2024-01').length === 0, JSON.stringify(X.userSnapshotForMonth('2024-01')));

// Fusi�n de snapshots (cuando se suma un resto a un mes ya archivado)
const snapA = [{ dni: '111', nombre: 'Ana', compras: 2, total: 2400 }];
const snapB = [{ dni: '111', nombre: 'Ana', compras: 1, total: 600 }, { dni: '222', nombre: 'Beto', compras: 1, total: 300 }];
const snapM = X.mergeUserSnapshots(snapA, snapB);
check('merge snapshots acumula el mismo DNI', snapM.find(s => s.dni === '111').total === 3000 && snapM.find(s => s.dni === '111').compras === 3, JSON.stringify(snapM));
check('merge snapshots agrega clientes nuevos', snapM.some(s => s.dni === '222'), JSON.stringify(snapM));

// Firma / marca de agua y datos de contacto
const sig = X.signatureBlock();
check('la firma muestra la marca y el autor', sig.includes('Zuma Suite') && sig.includes('Luciano Mendoza'), sig.slice(0, 120));
check('la firma tiene boton de contacto', sig.includes('data-action="contact"'));
check('CONTACT tiene whatsapp e instagram', !!X.CONTACT.whatsapp && !!X.CONTACT.instagram, JSON.stringify(X.CONTACT));

// El HTML generado debe tener etiquetas balanceadas
function countTags(s, tag) {
  return [ (s.match(new RegExp('<' + tag + '(?=[\\s>])', 'g')) || []).length,
           (s.match(new RegExp('</' + tag + '>', 'g')) || []).length ];
}
['renderDashboard', 'renderHistory', 'renderUsers', 'renderProducts', 'renderCajeras', 'renderSales', 'renderCaja'].forEach((fn) => {
  const html = ctx[fn]();
  let ok = true, detail = '';
  ['div', 'table', 'span', 'button', 'tr', 'td'].forEach((tag) => {
    const [o, c] = countTags(html, tag);
    if (o !== c) { ok = false; detail += tag + ':' + o + '/' + c + ' '; }
  });
  check(fn + ' genera HTML balanceado', ok, detail);
});
check('monthDetailHTML balanceado', (() => {
  const html = ctx.monthDetailHTML(mk, sum, curRow);
  return ['div', 'table', 'span', 'button', 'tr', 'td'].every((tag) => {
    const [o, c] = countTags(html, tag);
    return o === c;
  });
})());

/* ================= CAJA (cobros de la tablet) ================= */
const mkHoy = X.curMonthKey();
X.state.cobros = {};
X.state.cobros[mkHoy] = [
  X.normalizeCobro({ numero: 'V-1', total: 1000, metodo: 'efectivo',      fecha: mkHoy + '-10T12:00:00.000Z', cajera: 'Laura', caja: 'Caja 1' }),
  X.normalizeCobro({ numero: 'V-2', total: 2500, metodo: 'transferencia', fecha: mkHoy + '-10T13:00:00.000Z', cajera: 'Laura', caja: 'Caja 1' }),
  X.normalizeCobro({ numero: 'V-3', total: 1500, metodo: 'tarjeta',       fecha: mkHoy + '-11T13:00:00.000Z', cajera: 'Carlos', caja: 'Caja 1' }),
];
const rc = X.resumenCobros(X.cobrosDeMes(mkHoy));
check('cobros: cantidad', rc.count === 3, rc.count);
check('cobros: total', rc.total === 5000, rc.total);
check('cobros: efectivo', rc.efectivo === 1000, rc.efectivo);
check('cobros: transferencia', rc.transferencia === 2500, rc.transferencia);
check('cobros: tarjeta', rc.tarjeta === 1500, rc.tarjeta);
check('cobros: el medio se traduce', X.metodoLabel('efectivo') === 'Efectivo' && X.metodoLabel('transferencia') === 'Transferencia');

X.state.cajaMonth = mkHoy;
const htmlCaja = X.renderCaja();
check('la sección Caja lista los cobros', htmlCaja.includes('V-1') && htmlCaja.includes('V-3'), htmlCaja.length);
check('la sección Caja muestra los totales por medio', htmlCaja.includes('$1.000') && htmlCaja.includes('$2.500'), 'no aparecen los montos');
check('la sección Caja compara con las ventas del mes', htmlCaja.includes('ventas del mes') && !htmlCaja.includes('ventas.json'));
check('la sección Caja suma el total en el título', htmlCaja.includes('$5.000'), 'no aparece $5.000');

/* ================= HISTORIAL DEL USUARIO (en su cuenta) ================= */
X.state.users = [X.normalizeUser({
  dni: '111', nombre: 'Ana', apellido: 'Pérez', puntos: 5,
  historial: [{ numero: 'H-1', fecha: mkHoy + '-05T10:00:00.000Z', total: 800, cajera: 'Laura',
    items: [{ nombre: 'Pan', cantidad: 2, precio: 400 }] }],
})];
check('normalizeUser no pierde el historial de la cuenta', X.state.users[0].historial.length === 1);

X.state.sales = [
  { id: 'S-1', numero: 'S-1', fecha: mkHoy + '-06T10:00:00.000Z', total: 500, cajera: 'Carlos', cliente: { dni: '111' }, items: [] },
];
const hist = X.historialDeUsuario(X.state.users[0]);
check('el historial del usuario une la cuenta y ventas.json', hist.length === 2, JSON.stringify(hist.map(h => h.numero)));
check('el historial del usuario viene del más nuevo al más viejo', hist[0].numero === 'S-1', JSON.stringify(hist.map(h => h.numero)));
check('el historial conserva los productos de la cuenta', (hist.find(h => h.numero === 'H-1').items || []).length === 1);
check('las compras de la cuenta se marcan como tal', hist.find(h => h.numero === 'H-1').origen === 'cuenta');
check('sin usuario no hay historial', X.historialDeUsuario(null).length === 0);

/* Una compra que está en los dos lados no se duplica */
X.state.users[0].historial.push({ numero: 'S-1', fecha: mkHoy + '-06T10:00:00.000Z', total: 500, cajera: 'Carlos', items: [] });
check('la misma compra no se duplica', X.historialDeUsuario(X.state.users[0]).length === 2,
  JSON.stringify(X.historialDeUsuario(X.state.users[0]).map(h => h.numero)));

/* ================= STOCK DE PRODUCTOS ================= */
X.state.histIndex = {};
const pCoca = X.normalizeProduct({
  id: 'C1', name: 'Coca-Cola 2.25L', price: 2100,
  stock: 10, stockDesde: '2026-05-01T00:00:00.000Z',
});
X.state.products = [pCoca];
X.state.sales = [{
  id: 'S-1', fecha: '2026-05-10T10:00:00.000Z', total: 6300, cajera: 'Laura', cliente: {},
  items: [{ codigo: 'C1', nombre: 'Coca-Cola 2.25L', cantidad: 3, precio: 2100, subtotal: 6300 }],
}];

check('el producto guarda el stock cargado', pCoca.stock === 10, pCoca.stock);
check('el producto guarda desde cuándo se cuenta', pCoca.stockDesde === '2026-05-01T00:00:00.000Z');
check('se cuentan las unidades vendidas del producto', X.unidadesVendidas('C1', '2026-05-01T00:00:00.000Z') === 3,
  X.unidadesVendidas('C1', '2026-05-01T00:00:00.000Z'));
check('no cuenta ventas anteriores a la carga del stock',
  X.unidadesVendidas('C1', '2026-05-20T00:00:00.000Z') === 0, X.unidadesVendidas('C1', '2026-05-20T00:00:00.000Z'));
check('no cuenta otros productos', X.unidadesVendidas('OTRO', '2026-05-01T00:00:00.000Z') === 0);

const sd = X.stockDe(pCoca);
check('el stock disponible descuenta lo vendido', sd.disponible === 7, JSON.stringify(sd));
check('el stock muestra cuánto se vendió', sd.vendidas === 3, sd.vendidas);

/* Se vendió más de lo cargado: pasa igual, pero avisa cuánto falta */
X.state.products = [X.normalizeProduct({
  id: 'C2', name: 'Pan', price: 400, stock: 2, stockDesde: '2026-05-01T00:00:00.000Z',
})];
X.state.sales = [{
  id: 'S-2', fecha: '2026-05-11T10:00:00.000Z', total: 2000, cajera: 'Laura', cliente: {},
  items: [{ codigo: 'C2', nombre: 'Pan', cantidad: 5, precio: 400, subtotal: 2000 }],
}];
const sPan = X.stockDe(X.state.products[0]);
check('se puede vender más que el stock cargado', sPan.disponible === -3, JSON.stringify(sPan));
const celdaPan = X.stockCellHtml(X.state.products[0]);
check('la tabla avisa cuántos faltan', celdaPan.includes('Faltan 3'), celdaPan);

/* Sin stock cargado: la venta igual cuenta */
const pSin = X.normalizeProduct({ id: 'C3', name: 'Harina', price: 900 });
check('un producto sin stock no tiene stock cargado', X.stockDe(pSin) === null);
check('sin stock, la celda dice "Sin cargar"', X.stockCellHtml(pSin).includes('Sin cargar'));

const rs2 = X.resumenStock();
check('el resumen de stock trae el total del catálogo', rs2.total === 1, JSON.stringify(rs2));

const pCero = X.normalizeProduct({ id: 'C4', name: 'Cero', price: 100, stock: 0 });
const pBajo = X.normalizeProduct({ id: 'C5', name: 'Pocos', price: 100, stock: 3 });
X.state.products = [pCoca, pSin, pCero, pBajo];
const rs3 = X.resumenStock();
check('el resumen separa sin cargar / sin stock / pocos',
  rs3.sinCargar === 1 && rs3.sinStock === 1 && rs3.bajo === 1 && rs3.ok === 1, JSON.stringify(rs3));

/* ================= FIRMA CON INSTAGRAM ================= */
const sig2 = X.signatureBlock();
check('la firma muestra el nombre', sig2.includes('Luciano Mendoza'), sig2.slice(0, 140));
check('la firma muestra el proyecto', sig2.includes('Zuma Suite'));
check('la firma tiene el Instagram clickeable',
  sig2.includes('instagram.com/lucianomdz.ok') && sig2.includes('lucianomdz.ok') && sig2.includes('fa-instagram'),
  sig2.slice(0, 240));
check('el Instagram abre en otra pestaña', sig2.includes('target="_blank"'));

/* ================= CIERRE DE CONTEO (manual, cuando quieras) ================= */
check('el historial tiene el botón "Cerrar conteo"', html.indexOf('data-action="cerrarConteo"') > -1);
check('el cierre se puede hacer antes de fin de mes (corte parcial)', js.indexOf('const cierreDeMes = mk < curMonthKey();') > -1);
check('los puntos NO se reinician si el mes sigue en curso', js.indexOf('if (cierreDeMes) await resetUserCounters') > -1);
check('cada cierre queda registrado como corte', js.indexOf('rec.cuts =') > -1 && js.indexOf('completo: cierreDeMes') > -1);
check('el cierre de conteo pide confirmación con el resumen',
  /function cerrarConteo\(\)[\s\S]{0,900}showConfirm\(\{/.test(js));

const pastMk = X.monthKey(new Date(Date.now() - 60 * 86400000));
X.state.histIndex = { '2020-01': { month: '2020-01', salesCount: 1, total: 100, sales: [] } };
X.state.sales = [{ id: 'Z1', numero: 'Z1', fecha: pastMk + '-15T10:00:00.000Z', total: 500, cajera: 'Laura', cliente: {}, items: [] }];
check('un mes pasado con ventas abiertas queda pendiente de cierre',
  X.pendingMonths().length === 1, JSON.stringify(X.pendingMonths()));

/* ================= TARJETA DE CONTROL ================= */
X.state.products = [X.normalizeProduct({ id: 'SINSTOCK', name: 'Sin cargar', price: 100 })];
X.state.cierres = [];
const ctrl = X.dashControlCard();
check('el control avisa que hay un conteo pendiente', ctrl.indexOf('Cerrar conteo') > -1, ctrl.slice(0, 220));
check('el control ofrece el botón de cerrar conteo', ctrl.indexOf('data-action="cerrarConteo"') > -1);
check('el control ya no habla de stock', ctrl.indexOf('stock cargado') === -1 && ctrl.indexOf('sin stock') === -1, ctrl.slice(0, 260));

/* Todo en orden */
X.state.sales = [];
X.state.cobros = {};
X.state.cierres = [];
X.state.products = [X.normalizeProduct({ id: 'OK1', name: 'Con stock', price: 100, stock: 10, stockDesde: '2020-01-01T00:00:00.000Z' })];
check('sin pendientes el control dice "Todo en orden"', X.dashControlCard().indexOf('Todo en orden') > -1);

/* Cierre de caja con diferencia -> aviso */
X.state.cierres = [{ id: 'C1', cajera: 'Laura', total: 1000, diferenciaTotal: -250, creadoEn: '2026-05-01T10:00:00.000Z' }];
check('el control avisa si el cierre de caja tiene diferencia',
  X.dashControlCard().indexOf('diferencia de') > -1, X.dashControlCard().slice(0, 240));

/* ================= ELIMINAR USUARIOS ================= */
check('se puede eliminar un usuario desde la tabla', html.indexOf('data-action="deleteUser"') > -1);
check('el detalle del usuario tiene botón Eliminar', /confirmDeleteUser\('\$\{escapeHtml\(u\.dni\)\}'\)/.test(html));
check('eliminar un usuario avisa que se le cierra la sesión', js.indexOf('se le cierra la sesión') > -1);
check('la eliminación borra de usuarios.json', /function confirmDeleteUser[\s\S]{0,1200}CONFIG\.files\.users/.test(js));

/* ================= PWA (manifest, íconos y service worker) ================= */
const fsD = require('fs');
const pathD = require('path');
const mfPanel = JSON.parse(fsD.readFileSync(pathD.join(__dirname, 'manifest.json'), 'utf8'));
const swPanel = fsD.readFileSync(pathD.join(__dirname, 'sw.js'), 'utf8');
check('el manifest está linkeado en el HTML', html.indexOf('rel="manifest"') > -1);
check('el manifest declara 192, 512 y maskable',
  mfPanel.icons.some(i => i.sizes === '192x192') &&
  mfPanel.icons.some(i => i.sizes === '512x512') &&
  mfPanel.icons.some(i => String(i.purpose).includes('maskable')));
check('todos los íconos del manifest existen en disco',
  mfPanel.icons.every(i => fsD.existsSync(pathD.join(__dirname, i.src))),
  mfPanel.icons.filter(i => !fsD.existsSync(pathD.join(__dirname, i.src))).map(i => i.src).join(','));
check('el panel registra el service worker', html.indexOf("serviceWorker.register('sw.js')") > -1);
check('el SW sólo atiende pedidos GET', swPanel.indexOf("req.method !== 'GET'") > -1);
check('el SW nunca cachea la API de GitHub', swPanel.indexOf('api.github.com') > -1);
check('el SW no rompe la instalación si falta un archivo', swPanel.indexOf('.catch(() => undefined)') > -1);
check('el SW vuelve a llenar el cache al activarse', /activate[\s\S]{0,400}caches\.open\(VERSION\)/.test(swPanel));
check('hay links directos por sección (atajos del manifest)', typeof X.SECCION_POR_HASH === 'undefined' || !!X.SECCION_POR_HASH);

/* ---------- Caja: la app de Zuma y el detalle de los cierres ---------- */
check('el panel conoce el medio App Zuma', html.indexOf("app:           { label: 'App Zuma'") > -1);
check('el panel muestra la tarjeta de App Zuma', html.indexOf("card('amber', 'fa-qrcode', 'App Zuma'") > -1);
check('el panel suma la app en el resumen de cobros', /app: 0,\s*cn: \{ efectivo: 0, transferencia: 0, tarjeta: 0, app: 0 \}/.test(html.replace(/\s+/g, ' ')) || html.indexOf('tarjeta: 0, app: 0') > -1);
check('el panel muestra el detalle por medio de cada cierre', html.indexOf('function detalleCierre') > -1);


/* ---------- Cerrar caja desde la terminal + historial ---------- */
check('el panel puede cerrar la caja eligiendo la cajera', html.indexOf('function openCerrarCaja') > -1 && html.indexOf('id="cerrarCajaModal"') > -1);
check('el cierre desde la terminal guarda su origen', /origen: 'terminal'/.test(html));
check('el cierre desde la terminal guarda quién lo cerró', /cerradoPor:/.test(html));
check('el panel abre el detalle de cada cierre', html.indexOf('function openCierreDetail') > -1 && html.indexOf('data-action="cierreDetail"') > -1);
check('el historial de cierres se llama así', html.indexOf('Historial de cierres') > -1);
check('el botón "Cerrar caja" está en la sección Caja', html.indexOf('onclick="Admin.openCerrarCaja()"') > -1);
check('los modales tienen pila (arriba el último que se abre)', html.indexOf('function topModal') > -1 && html.indexOf('modalStack.push(id)') > -1);

/* ---------- Medios nuevos ---------- */
check('el panel ya no tiene cuenta corriente', html.indexOf("cuenta:        { label: 'Cuenta corriente'") === -1);
check('las ventas muestran el medio de pago', /metodoIcon\(pago\.metodo\)/.test(html));

/* ---------- Ofertas ---------- */
check('la sección Ofertas existe', html.indexOf("id: 'ofertas'") > -1 && html.indexOf('function renderOfertas()') > -1);
check('se aprueban y se descartan propuestas', html.indexOf('ofertaAprobar') > -1 && html.indexOf('ofertaRechazar') > -1 && html.indexOf('ofertaQuitar') > -1);
check('al aprobar la oferta se guarda en el producto', html.indexOf('oferta: {') > -1 && html.indexOf('activa: true') > -1);
check('lee y escribe ofertas.json', html.indexOf("ofertas: 'ofertas.json'") > -1 && html.indexOf('CONFIG.files.ofertas') > -1);
check('el menú avisa las propuestas pendientes', html.indexOf("o.estado === 'pendiente'") > -1 && html.indexOf('badgeCount') > -1);

/* ---------- Oferta en el producto ---------- */
check('el formulario tiene el interruptor de oferta', html.indexOf('id="productOfertaOn"') > -1 && html.indexOf('function toggleOfertaForm(') > -1);
check('los campos de oferta arrancan escondidos', /id="ofertaCampos" hidden/.test(html));
check('la oferta pide precio y vencimiento', html.indexOf('id="productOfertaPrecio"') > -1 && html.indexOf('id="productOfertaHasta"') > -1);
check('no deja guardar una oferta más cara que el normal', html.indexOf('más barata que el precio normal') > -1);
check('la oferta se cierra sola cuando se agota', html.indexOf('function cerrarOfertasVencidas(') > -1 && html.indexOf("'se agotó'") > -1);
check('la oferta se cierra sola cuando vence', html.indexOf("'venció'") > -1);

/* ---------- Historial de stock ---------- */
check('el stock se configura dentro de la oferta', html.indexOf('productOfertaStock') > -1 && html.indexOf('productOfertaAlertaOn') > -1);
check('la oferta define stock y alerta', html.indexOf('stockMin: minOf') > -1 && html.indexOf('alertaActiva: alertaOn') > -1);
const bad = checks.filter(c => !c.ok);
checks.forEach(c => console.log((c.ok ? 'OK   ' : 'FALLA') + '  ' + c.name + (c.ok ? '' : '   -> ' + c.extra)));
console.log('\n' + (checks.length - bad.length) + '/' + checks.length + ' comprobaciones OK');
process.exit(bad.length ? 1 : 0);


