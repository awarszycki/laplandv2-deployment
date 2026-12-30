// Zapis liczb po polsku: „4 190,89” (spacje nierozdzielające, zawsze dwa miejsca) — bez Reacta
const twoDecimals = new Intl.NumberFormat("pl-PL", {
  minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always",
});

export const formatAmount = value => twoDecimals.format(value);

// Odmiana po liczbie: plural(5, "plik", "pliki", "plików") → „plików”
export function plural(n, one, few, many) {
  if (n === 1) return one;
  const d = n % 10, h = n % 100;
  return d >= 2 && d <= 4 && !(h >= 12 && h <= 14) ? few : many;
}
