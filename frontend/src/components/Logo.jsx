// Logo Lapplannera: profil wysokości z punktem na szczycie.
// Obwódka kropki = kolor tła pod znakiem (--logo-bg, domyślnie tło strony).
export function LogoMark({ size = 40, ...props }) {
  return (
    <svg className="logo-mark" viewBox="0 0 64 64" width={size} height={size} {...props}>
      <path d="M4 50 L14 41 L22 45 L32 23 L40 31 L48 18 L60 50 Z" />
      <circle cx="48" cy="18" r="4.5" strokeWidth="2" />
    </svg>
  );
}

// Sam znak (nagłówek) albo znak + słowo + opcjonalne hasło (ekran wyboru wyprawy)
export default function Logo({ size, wordmark = false, tagline = false }) {
  if (!wordmark) return <LogoMark size={size} role="img" aria-label="Lapplanner" />;
  return (
    <div className="logo">
      <div className="logo-lockup" role="img" aria-label="Lapplanner">
        <LogoMark size={size} aria-hidden="true" />
        <span className="logo-word" aria-hidden="true">Lapplanner</span>
      </div>
      {tagline && <div className="logo-tagline">Plan · Trasa · Ekipa</div>}
    </div>
  );
}
