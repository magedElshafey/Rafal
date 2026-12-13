export type CurrencyDto = { code: string; symbol: string; decimals: number };

export function parseCurrencyDto(value: unknown, path: string): CurrencyDto {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Invalid currency at ${path}.`);
  const row = value as Record<string, unknown>;
  if (typeof row.code !== "string" || !/^[A-Z]{3}$/.test(row.code) ||
      typeof row.symbol !== "string" || !row.symbol.trim() ||
      typeof row.decimals !== "number" || !Number.isInteger(row.decimals) || row.decimals < 0 || row.decimals > 3) {
    throw new Error(`Invalid currency at ${path}.`);
  }
  return { code: row.code, symbol: row.symbol, decimals: row.decimals };
}

export function formatCurrencyAmount(locale: string, amount: string | number, currency: CurrencyDto) {
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency", currency: currency.code, useGrouping: false,
    minimumFractionDigits: currency.decimals, maximumFractionDigits: currency.decimals,
  });
  return formatter.formatToParts(amount as number | `${number}`)
    .map(part => part.type === "currency" ? currency.symbol : part.value).join("");
}
