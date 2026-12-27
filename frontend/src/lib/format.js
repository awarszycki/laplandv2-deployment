// Zapis liczb po polsku: „4 190,89” (spacje nierozdzielające, zawsze dwa miejsca) — bez Reacta
const twoDecimals = new Intl.NumberFormat("pl-PL", {
  minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always",
});

export const formatAmount = value => twoDecimals.format(value);
