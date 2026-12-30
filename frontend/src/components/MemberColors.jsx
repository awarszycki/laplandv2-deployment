import { createContext, useCallback, useContext, useMemo } from "react";
import { getAvatarColor, memberColors } from "../lib/colors";

const MemberColorsContext = createContext(new Map());

// Kolory osób liczone raz na wyprawę (Dashboard), żeby osoba miała wszędzie ten sam
export function MemberColorsProvider({ members, children }) {
  const colors = useMemo(() => memberColors(members), [members]);
  return <MemberColorsContext.Provider value={colors}>{children}</MemberColorsContext.Provider>;
}

/** Zwraca funkcję: id uczestnika → kolor (zmienna CSS). */
export function useMemberColor() {
  const colors = useContext(MemberColorsContext);
  return useCallback(id => colors.get(Number(id)) ?? getAvatarColor(id), [colors]);
}
