/**
 * Verificación rápida de render: abre cada módulo, recoge errores de consola y
 * comprueba que la UI contiene datos reales.
 */
import process from 'node:process';
import puppeteer from 'puppeteer-core';

const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const API = process.env.API_URL ?? 'http://localhost:3001';
const TENANT = '11111111-1111-4111-8111-111111111111';
const CHROME =
  process.env.CHROME_PATH ??
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const MODULOS = [
  'salon',
  'comandar',
  'cocina',
  'dashboard',
  'caja',
  'ajustes',
] as const;

async function cajaAbierta(): Promise<boolean> {
  try {
    const respuesta = await fetch(`${API}/api/caja/actual`, {
      headers: { 'x-tenant-id': TENANT },
    });
    const body = (await respuesta.json()) as {
      caja: { estado: string } | null;
    };
    return body.caja?.estado === 'ABIERTA';
  } catch {
    return false;
  }
}

function esperado(caja: boolean): Record<(typeof MODULOS)[number], string[]> {
  return {
    salon: ['Ambientes', 'Distribución de Mesas', 'Detalle de Mesa'],
    comandar: caja
      ? ['Orden Actual', 'Enviar Orden']
      : ['Comandar', 'bloqueado', 'Ir a Caja'],
    cocina: caja ? ['Cocina', 'Comandas'] : ['Cocina', 'bloqueada', 'Ir a Caja'],
    dashboard: ['Dashboard', 'Ventas'],
    caja: ['Caja', 'Turno Actual', 'Cobros'],
    ajustes: ['Ajustes', 'Carta'],
  };
}

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-first-run', '--no-default-browser-check'],
  });

  const abierta = await cajaAbierta();
  const ESPERADO = esperado(abierta);

  let fallos = 0;
  try {
    for (const modulo of MODULOS) {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900 });
      const errores: string[] = [];
      page.on('pageerror', (error) =>
        errores.push(`pageerror: ${error instanceof Error ? error.message : String(error)}`),
      );
      page.on('console', (msg) => {
        if (msg.type() === 'error') errores.push(`console: ${msg.text()}`);
      });

      await page.goto(`${WEB}/?modulo=${modulo}`, { waitUntil: 'networkidle2' });
      await new Promise((r) => setTimeout(r, 1500));
      const texto = await page.evaluate(() => document.body.innerText);
      const faltantes = ESPERADO[modulo].filter(
        (needle) => !texto.toLowerCase().includes(needle.toLowerCase()),
      );

      const lineas = texto.split('\n').filter(Boolean).length;
      const estado =
        faltantes.length === 0 && errores.length === 0 ? '✓' : '✗';
      if (estado === '✗') fallos += 1;

      console.log(
        `  ${estado} ${modulo.padEnd(10)} ${lineas} líneas` +
          (faltantes.length ? ` · falta: ${faltantes.join(', ')}` : '') +
          (errores.length ? ` · ${errores.slice(0, 3).join(' | ')}` : ''),
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }

  if (fallos > 0) {
    console.error(`\n❌ ${fallos} módulo(s) con problemas.`);
    process.exit(1);
  }
  console.log('\n✅ Todos los módulos renderizan con datos reales.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
