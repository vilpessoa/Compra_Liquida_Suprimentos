import Decimal from "decimal.js";

/**
 * Decimal da camada de Suprimentos. Aritmética exata (precisão alta); o ÚNICO arredondamento feito aqui é o
 * `valor fiscal` (2 casas, HALF_EVEN, mesma política do motor oficial: ArredondamentoUtils) aplicado ao total do item
 * (quantidade × valor unitário) — o motor oficial exige baseCalculo com no máximo 2 casas (@Digits(13,2)).
 * Somas de valores já arredondados pelo motor são exatas.
 */
export const Dc = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_EVEN, toExpNeg: -9e15, toExpPos: 9e15 });
export type Dc = Decimal;

export const ZERO = new Dc(0);

export const moeda = (v: Dc): string => v.toFixed(2);

export function paraDecimal(v: string | number): Dc | null {
  const s = typeof v === "number" ? String(v) : v.trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return new Dc(s);
}

export function arredondarValorFiscal(v: Dc): Dc {
  return v.toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN);
}

export function casasDecimais(v: Dc): number {
  return Math.max(0, v.decimalPlaces());
}
