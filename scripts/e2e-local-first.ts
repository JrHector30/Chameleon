/**
 * Prueba end-to-end local-first (Fase 4).
 *
 * 1. Abre la terminal con red y espera a que IndexedDB tenga los datos.
 * 2. Pasa a offline: crea una comanda y verifica que queda en la cola.
 * 3. Vuelve a online: la cola se vacía y el backend recibe la comanda.
 * 4. Offline de nuevo: cobra la mesa y verifica el checkout en cola.
 * 5. Online: el checkout se sincroniza y la mesa queda libre.
 */
import process from 'node:process';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';

const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const API = process.env.API_URL ?? 'http://localhost:3001';
const TENANT = '11111111-1111-4111-8111-111111111111';
const CHROME =
  process.env.CHROME_PATH ??
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

let checks = 0;
function ok(label: string, extra = '') {
  checks += 1;
  console.log(`  ✓ ${label}${extra ? ` (${extra})` : ''}`);
}
function fail(label: string): never {
  throw new Error(label);
}
function assert(condition: unknown, label: string): asserts condition {
  if (!condition) fail(label);
}

interface LocalSnapshot {
  bootstrap: number;
  mesas: number;
  comandas: number;
  ventas: number;
  outbox: Array<{ tipo: string; estado: string }>;
}

function leerDb(page: Page): Promise<LocalSnapshot> {
  return page.evaluate(
    () =>
      new Promise<LocalSnapshot>((resolve, reject) => {
        const req = indexedDB.open('chameleon_pos_v2');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const nombres = ['bootstrap', 'mesas', 'comandas', 'ventas', 'outbox'];
          const tx = db.transaction(nombres, 'readonly');
          const counts: Record<string, number> = {};
          let pendientes = 0;

          for (const nombre of nombres) {
            const store = tx.objectStore(nombre);
            const peticion = store.getAll();
            peticion.onsuccess = () => {
              counts[nombre] = peticion.result.length;
              pendientes += 1;
            };
          }

          const outboxReq = tx.objectStore('outbox').getAll();
          let outbox: Array<{ tipo: string; estado: string }> = [];
          outboxReq.onsuccess = () => {
            outbox = outboxReq.result.map((item) => ({
              tipo: item.tipo,
              estado: item.estado,
            }));
          };

          tx.oncomplete = () => {
            db.close();
            resolve({
              bootstrap: counts.bootstrap ?? 0,
              mesas: counts.mesas ?? 0,
              comandas: counts.comandas ?? 0,
              ventas: counts.ventas ?? 0,
              outbox,
            });
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
}

async function esperar(
  fn: () => Promise<boolean>,
  etiqueta: string,
  timeoutMs = 15_000,
): Promise<void> {
  const inicio = Date.now();
  while (Date.now() - inicio < timeoutMs) {
    try {
      if (await fn()) return;
    } catch {
      // reintentar
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  fail(`Timeout esperando: ${etiqueta}`);
}

async function clickTexto(page: Page, texto: string): Promise<void> {
  const clicked = await page.evaluate((txt) => {
    const botones = Array.from(document.querySelectorAll('button'));
    const boton = botones.find((b) => {
      if (b.hasAttribute('disabled')) return false;
      if ((b as HTMLElement).offsetParent === null) return false;
      return (
        (b.textContent ?? '').includes(txt) ||
        (b.getAttribute('aria-label') ?? '').includes(txt)
      );
    });
    if (!boton) return false;
    (boton as HTMLButtonElement).click();
    return true;
  }, texto);
  assert(clicked, `No se encontró el botón "${texto}"`);
}

async function apiJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API}/api${path}`, {
    headers: { 'x-tenant-id': TENANT },
  });
  assert(res.ok, `API ${path} -> ${res.status}`);
  return (await res.json()) as T;
}

async function main() {
  let browser: Browser | null = null;
  try {
    // El KDS/Comandar sólo opera con un turno de caja abierto.
    const actual = await apiJson<{ caja: { estado: string } | null }>('/caja/actual');
    if (actual.caja?.estado !== 'ABIERTA') {
      const res = await fetch(`${API}/api/caja/abrir`, {
        method: 'POST',
        headers: { 'x-tenant-id': TENANT, 'content-type': 'application/json' },
        body: JSON.stringify({ montoApertura: 50 }),
      });
      assert(res.ok, `no se pudo abrir caja -> ${res.status}`);
    }

    browser = await puppeteer.launch({
      executablePath: CHROME,
      headless: true,
      args: ['--no-first-run', '--no-default-browser-check'],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    console.log(`\n🔎 E2E local-first → ${WEB}`);

    await page.goto(`${WEB}/?modulo=comandar`, { waitUntil: 'networkidle2' });

    // 1) Caché poblada desde el backend.
    await esperar(
      async () => (await leerDb(page)).bootstrap === 1,
      'bootstrap en IndexedDB',
    );
    let local = await leerDb(page);
    assert(local.mesas === 12, `esperaba 12 mesas locales, hay ${local.mesas}`);
    assert(local.outbox.length === 0, 'la cola debe iniciar vacía');
    ok('IndexedDB poblada desde el backend', `${local.mesas} mesas, ${local.comandas} comandas`);

    // Mesa 1 fija para que la prueba sea determinista.
    const mesasIniciales = await apiJson<{ mesas: Array<{ id: string; numero: number }> }>(
      '/mesas',
    );
    const mesa1Id = mesasIniciales.mesas.find((mesa) => mesa.numero === 1)?.id;
    assert(mesa1Id, 'no se encontró la mesa 1 en el API');
    await page.click('button[aria-label="Seleccionar mesa"]');
    await esperar(
      async () =>
        page.evaluate(() => document.querySelectorAll('[role="option"]').length > 0),
      'dropdown de mesas abierto',
    );
    const seleccionada = await page.evaluate(() => {
      const opciones = Array.from(document.querySelectorAll('[role="option"]'));
      const opcion = opciones.find((item) =>
        (item.textContent ?? '').includes('Mesa 1'),
      );
      if (!opcion) return false;
      (opcion as HTMLElement).click();
      return true;
    });
    assert(seleccionada, 'no se pudo seleccionar la Mesa 1 en el dropdown animado');

    // 2) Offline: crear comanda optimista.
    await page.setOfflineMode(true);
    await new Promise((r) => setTimeout(r, 400));

    await clickTexto(page, 'Agregar Sopa de casa');
    await clickTexto(page, 'Enviar Orden');

    await esperar(
      async () => (await leerDb(page)).outbox.some((item) => item.tipo === 'comanda.crear'),
      'comanda.crear en la cola',
    );
    local = await leerDb(page);
    assert(local.comandas >= 1, 'la comanda optimista debe estar en IndexedDB');
    const enCola = local.outbox.filter((item) => item.estado !== 'error').length;
    ok('Comanda creada sin red', `${enCola} operación(es) en cola`);

    // 3) Online: la cola se vacía y el backend recibe la comanda.
    await page.setOfflineMode(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await esperar(
      async () => (await leerDb(page)).outbox.length === 0,
      'vaciar la cola al reconectar',
      20_000,
    );
    const comandasApi = await apiJson<{ comandas: Array<{ mesa?: { numero: number } }> }>(
      '/comandas',
    );
    const enMesa1 = comandasApi.comandas.filter((c) => c.mesa?.numero === 1);
    assert(enMesa1.length >= 1, 'el backend debe tener la comanda de la mesa 1');
    ok('Sincronización al reconectar', `comanda visible en el API: ${enMesa1.length}`);

    // 4) Offline: volver al Salón y cobrar la mesa desde su panel de detalle.
    await page.setOfflineMode(true);
    await new Promise((r) => setTimeout(r, 400));
    await clickTexto(page, 'Volver al Salón');
    await clickTexto(page, 'Cobrar Mesa');
    await clickTexto(page, 'Confirmar cobro');

    await esperar(
      async () => (await leerDb(page)).outbox.some((item) => item.tipo === 'checkout'),
      'checkout en la cola',
    );
    local = await leerDb(page);
    assert(local.outbox.some((item) => item.tipo === 'checkout'), 'checkout encolado');
    ok('Cobro aplicado sin red', 'venta y mesa libre en local');

    // 5) Online: checkout sincronizado.
    await page.setOfflineMode(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await esperar(
      async () => (await leerDb(page)).outbox.length === 0,
      'sincronizar checkout',
      20_000,
    );
    const mesasApi = await apiJson<{ mesas: Array<{ numero: number; estado: string }> }>(
      '/mesas',
    );
    const mesa1 = mesasApi.mesas.find((mesa) => mesa.numero === 1);
    assert(mesa1?.estado === 'LIBRE', `mesa 1 debería estar LIBRE, está ${mesa1?.estado}`);
    local = await leerDb(page);
    assert(local.ventas >= 1, 'la venta debe estar en IndexedDB');
    ok('Checkout sincronizado', `mesa 1 LIBRE, ${local.ventas} venta(s) local(es)`);

    console.log(`\n✅ Fase 4 verificada: ${checks} comprobaciones.`);
  } finally {
    if (browser) await browser.close();
  }
}

main().catch((error) => {
  console.error(`\n❌ ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
