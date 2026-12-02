import { Prisma } from '@prisma/client';

/**
 * Libera una mesa y desacopla recursivamente todas las mesas unidas a ella.
 *
 * Se ejecuta SIEMPRE dentro de la misma transacción del checkout: si algo
 * falla, el UPDATE se revierte con el resto de la operación.
 */
export async function detachMesaTree(
  tx: Prisma.TransactionClient,
  tenantId: string,
  rootMesaId: string,
): Promise<void> {
  await tx.$executeRaw`
    WITH RECURSIVE arbol AS (
      SELECT id
        FROM mesas
       WHERE id = ${rootMesaId}::uuid
         AND "tenantId" = ${tenantId}::uuid
      UNION ALL
      SELECT m.id
        FROM mesas m
        JOIN arbol a ON m."mesaPadreId" = a.id
    )
    UPDATE mesas
       SET "mesaPadreId" = NULL,
           estado = 'LIBRE',
           "updatedAt" = NOW()
     WHERE id IN (SELECT id FROM arbol)
  `;
}

/**
 * Devuelve la raíz y todas las mesas unidas a ella (árbol recursivo).
 * Se usa dentro del checkout para cerrar también las comandas de las hijas.
 */
export async function getMesaTreeIds(
  tx: Prisma.TransactionClient,
  tenantId: string,
  rootMesaId: string,
): Promise<string[]> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    WITH RECURSIVE arbol AS (
      SELECT id
        FROM mesas
       WHERE id = ${rootMesaId}::uuid
         AND "tenantId" = ${tenantId}::uuid
      UNION ALL
      SELECT m.id
        FROM mesas m
        JOIN arbol a ON m."mesaPadreId" = a.id
    )
    SELECT id FROM arbol
  `;
  return rows.map((row) => row.id);
}

/**
 * Devuelve true si `possibleAncestorId` está en la cadena de padres de
 * `mesaId`. Sirve para impedir ciclos al unir mesas.
 */
export async function isAncestor(
  tx: Prisma.TransactionClient,
  tenantId: string,
  mesaId: string,
  possibleAncestorId: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    WITH RECURSIVE ancestros AS (
      SELECT id, "mesaPadreId"
        FROM mesas
       WHERE id = ${mesaId}::uuid
         AND "tenantId" = ${tenantId}::uuid
      UNION ALL
      SELECT m.id, m."mesaPadreId"
        FROM mesas m
        JOIN ancestros a ON m.id = a."mesaPadreId"
    )
    SELECT id FROM ancestros
  `;
  return rows.some((row) => row.id === possibleAncestorId);
}
