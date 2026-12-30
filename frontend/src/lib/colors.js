// Wspólna paleta avatarów i odznak. Wartości kolorów są tokenami w App.css
// (--c-1 … --c-8), tu tylko wybór koloru — jedno miejsce do strojenia.

const PALETTE_SIZE = 8;

const slotOf = id => ((Number(id) - 1) % PALETTE_SIZE + PALETTE_SIZE) % PALETTE_SIZE;
const token = slot => `var(--c-${slot + 1})`;

/** Kolor (zmienna CSS) wyprawy: ten sam id → ten sam kolor. Dla osób: useMemberColor. */
export function getAvatarColor(id) {
  return token(slotOf(id));
}

/**
 * Kolory osób jednej wyprawy: Map id → zmienna CSS, bez powtórzeń, dopóki wystarcza palety.
 * Kolejność po id: kolor zależy tylko od osób dodanych wcześniej, więc nowa nie zmienia pozostałych.
 * Zajęty kolor → następny najrzadziej użyty.
 */
export function memberColors(members) {
  const used = Array(PALETTE_SIZE).fill(0);
  const colors = new Map();
  members.map(m => Number(m.id)).sort((a, b) => a - b).forEach(id => {
    const least = Math.min(...used);
    let slot = slotOf(id);
    while (used[slot] > least) slot = (slot + 1) % PALETTE_SIZE;
    used[slot]++;
    colors.set(id, token(slot));
  });
  return colors;
}

export function initials(name) {
  return name.slice(0, 2).toUpperCase();
}
