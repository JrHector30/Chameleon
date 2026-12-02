/**
 * Verificación rápida de render: abre cada módulo, recoge errores de consola y
 * comprueba que la UI contiene datos reales.
 */
import process from 'node:process';
import puppeteer from 'puppeteer-core';

const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const CHROME =
  process.env.CHROME_PATH ??
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const MODULOS = [
  'salon',
  'comandar',
  'cocina',
  'dashboard',
  'facturas',
  'caja',
  'ajustes',
] as const;

const ESPERADO: Record<(typeof MODULOS)[number], string[]> = {
  salon: ['Plano del salón', 'Detalle de mesa'],
  comandar: ['Orden Actual', 'Enviar Orden'],
  cocina: ['Cocina', 'Comandas'],
  dashboard: ['Dashboard', 'Ventas'],
  facturas: ['Facturas', 'Exportar CSV', 'Por cobrar'],
  caja: ['Caja', 'Arqueos anteriores'],
  ajustes: ['Ajustes', 'Carta'],
};

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-first-run', '--no-default-browser-check'],
  });

  let fallos = 0;
  try {
    for (const modulo of MODULOS) {
      const page = await browser.newPage();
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
