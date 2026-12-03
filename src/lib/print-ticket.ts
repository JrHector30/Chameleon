/**
 * Impresión de tickets térmicos de 80 mm desde el navegador.
 *
 * El navegador no puede elegir una impresora por nombre: imprime en la
 * impresora predeterminada de Windows. Para que salga en la "Series Printer"
 * hay que dejarla como predeterminada y, si se quiere sin diálogo, abrir
 * Chrome/Edge con `--kiosk-printing`.
 */

export interface TicketItem {
  cantidad: number;
  nombre: string;
  notas?: string | null;
  area?: string;
}

export interface ComandaTicket {
  negocio: string;
  mesa: string;
  mozo: string;
  fecha: string;
  comandaId: string;
  items: TicketItem[];
  /** Si se envía, se imprime al pie (ticket de cliente). */
  total?: string;
}

function escapar(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function linea(caracter = '-'): string {
  return caracter.repeat(42);
}

function htmlComanda(ticket: ComandaTicket): string {
  const items = ticket.items
    .map((item) => {
      const area = item.area ? ` [${item.area}]` : '';
      const notas = item.notas
        ? `<div class="nota">* ${escapar(item.notas)}</div>`
        : '';
      return `<div class="item">
        <span class="cant">${item.cantidad}x</span>
        <span class="nombre">${escapar(item.nombre)}${escapar(area)}</span>
      </div>${notas}`;
    })
    .join('');

  const total = ticket.total
    ? `<div class="total"><span>TOTAL</span><span>${escapar(ticket.total)}</span></div>`
    : '';

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Comanda ${escapar(ticket.mesa)}</title>
<style>
  @page { size: 80mm auto; margin: 2mm; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 72mm;
    color: #000;
    background: #fff;
    font-family: "Courier New", ui-monospace, monospace;
    font-size: 12px;
    line-height: 1.35;
  }
  .centro { text-align: center; }
  .negocio { font-size: 15px; font-weight: 700; letter-spacing: 0.5px; }
  .titulo { font-size: 13px; font-weight: 700; margin: 2px 0 4px; }
  .sep { border-top: 1px dashed #000; margin: 5px 0; }
  .fila { display: flex; justify-content: space-between; gap: 8px; }
  .item { display: flex; gap: 6px; margin-top: 3px; }
  .cant { width: 22px; flex: 0 0 22px; font-weight: 700; }
  .nombre { flex: 1; word-break: break-word; }
  .nota { margin-left: 28px; font-style: italic; word-break: break-word; }
  .total {
    display: flex;
    justify-content: space-between;
    font-weight: 700;
    font-size: 14px;
    margin-top: 6px;
  }
  .pie { margin-top: 6px; font-size: 10px; text-align: center; }
</style>
</head>
<body>
  <div class="centro negocio">${escapar(ticket.negocio)}</div>
  <div class="centro titulo">COMANDA DE COCINA</div>
  <div class="sep"></div>
  <div class="fila"><span>Mesa: <b>${escapar(ticket.mesa)}</b></span><span>${escapar(ticket.mozo)}</span></div>
  <div class="fila"><span>${escapar(ticket.fecha)}</span><span>#${escapar(ticket.comandaId)}</span></div>
  <div class="sep"></div>
  ${items}
  <div class="sep"></div>
  <div class="fila"><span>Ítems</span><span>${ticket.items.reduce((acc, item) => acc + item.cantidad, 0)}</span></div>
  ${total}
  <div class="pie">${linea()}</div>
</body>
</html>`;
}

/**
 * Abre un iframe oculto con el ticket y lanza la impresión.
 * Requiere un gesto del usuario o `--kiosk-printing` para no mostrar diálogo.
 */
export function imprimirTicketComanda(ticket: ComandaTicket): void {
  if (typeof document === 'undefined') return;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  // Importante: debe tener tamaño y estar “renderizado”. Un iframe 0x0 o
  // opacity:0 puede imprimir en blanco o ser ignorado por Chrome.
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '80mm';
  iframe.style.height = '200mm';
  iframe.style.border = '0';
  iframe.style.background = '#ffffff';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(htmlComanda(ticket));
  doc.close();

  const win = iframe.contentWindow;
  if (!win) {
    iframe.remove();
    return;
  }

  let eliminado = false;
  const limpiar = () => {
    if (eliminado) return;
    eliminado = true;
    iframe.remove();
  };

  win.addEventListener('afterprint', limpiar, { once: true });

  const disparar = () => {
    try {
      win.focus();
      win.print();
    } catch {
      // Si el navegador bloquea la impresión, el ticket ya está generado.
    }
    // Respaldo por si `afterprint` no se dispara en algunos navegadores.
    window.setTimeout(limpiar, 60_000);
  };

  // Deja que el documento termine de maquetar antes de abrir el diálogo.
  if (doc.readyState === 'complete') {
    window.setTimeout(disparar, 300);
  } else {
    win.addEventListener('load', () => window.setTimeout(disparar, 300), {
      once: true,
    });
  }
}

/** Ticket de prueba para validar papel, márgenes y driver. */
export function imprimirTicketPrueba(negocio: string): void {
  imprimirTicketComanda({
    negocio,
    mesa: 'PRUEBA',
    mozo: 'Terminal',
    fecha: new Date().toLocaleString('es-PE'),
    comandaId: 'TEST',
    items: [
      { cantidad: 1, nombre: 'Impresión 80 mm correcta', area: 'COCINA' },
      { cantidad: 1, nombre: 'Segunda línea de prueba', notas: 'Con nota de ejemplo' },
    ],
  });
}
