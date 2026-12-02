import { Prisma } from '@prisma/client';

export type DecimalInput = string | number | Prisma.Decimal;

/** Convierte entrada externa a Decimal sin pasar por float. */
export function toDecimal(value: DecimalInput): Prisma.Decimal {
  if (value instanceof Prisma.Decimal) return value;
  return new Prisma.Decimal(String(value));
}

/** Dinero: 2 decimales, redondeo half-up. */
export function money(value: DecimalInput): Prisma.Decimal {
  return toDecimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

/** Cantidades de stock/receta: 3 decimales. */
export function qty(value: DecimalInput): Prisma.Decimal {
  return toDecimal(value).toDecimalPlaces(3, Prisma.Decimal.ROUND_HALF_UP);
}

export function moneySum(values: Prisma.Decimal[]): Prisma.Decimal {
  return money(values.reduce((acc, value) => acc.add(value), new Prisma.Decimal(0)));
}
