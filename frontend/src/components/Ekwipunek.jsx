import { useEffect, useRef, useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import { getAvatarColor } from "../lib/colors";
import { formatAmount } from "../lib/format";
import {
  LuShirt, LuTent, LuUtensils, LuCompass,
  LuBatteryFull, LuDroplets, LuLuggage, LuFileText,
  LuHandshake, LuPackageOpen,
  LuPencil, LuCheck, LuX,
} from "react-icons/lu";
import Reveal from "./Reveal";


export const CATEGORIES = [
  { id: "clothing",    label: "Odzież",      icon: <LuShirt /> },
  { id: "camp",        label: "Biwak",       icon: <LuTent /> },
  { id: "food",        label: "Jedzenie",    icon: <LuUtensils /> },
  { id: "nav",         label: "Nawigacja",   icon: <LuCompass /> },
  { id: "electronics", label: "Elektronika", icon: <LuBatteryFull /> },
  { id: "hygiene",     label: "Higiena",     icon: <LuDroplets /> },
  { id: "bag",         label: "Bagaż",       icon: <LuLuggage /> },
  { id: "docs",        label: "Dokumenty",   icon: <LuFileText /> },
];

const CAT_SUGGESTIONS = {
  clothing:    ["Bielizna termiczna", "Koszulka z długim rękawem", "Kurtka przeciwdeszczowa", "Spodnie trekkingowe"],
  camp:        ["Śpiwór (letni/3-sezonowy)", "Karimat / mata śpiąca", "Latarka czołowa do namiotu"],
  food:        ["Liofilizaty (x5)", "Kuchenka gazowa", "Kartusz gazowy", "Termos", "Butelka na wodę"],
  nav:         ["Mapa topograficzna", "Kompas", "Latarka czołowa", "Nóż / multitool"],
  electronics: ["Telefon", "Powerbank", "Kabel USB-C", "Ładowarka"],
  hygiene:     ["Apteczka osobista", "Plastry / opatrunki", "Pasta do zębów + szczoteczka", "Ręcznik szybkoschnący"],
  bag:         ["Plecak trekkingowy (40-60L)", "Pokrowiec przeciwdeszczowy", "Worki wodoszczelne"],
  docs:        ["Paszport", "Ubezpieczenie podróżne", "Karta płatnicza", "Gotówka (EUR)"],
};

/** Sumuje wagę elementów z wagą (weight_g > 0), zwraca gramy */
function sumWeight(items) {
  return items.reduce((s, i) => s + (i.weight_g || 0), 0);
}
function gToKg(g) {
  return formatAmount(g / 1000);
}

// Dobicie do 100% raz rozbłyska na zielono. Przy przełączaniu list nadaj `key`,
// inaczej przejście na spakowaną listę wyglądałoby jak spakowanie ostatniej rzeczy.
function ProgressBar({ done, total }) {
  const complete = total > 0 && done === total;
  const before = useRef(complete);
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    if (complete && !before.current) setFlash(n => n + 1);
    before.current = complete;
  }, [complete]);

  if (!(total > 0)) return null;   // pusta lista: bez paska (i bez dzielenia przez zero)
  const pct = Math.min(100, Math.max(0, Math.round((done / total) * 100)));
  return (
    <div className="progress-wrap">
      <div className="progress-bar">
        <div className="progress-track">
          <div className={`progress-fill${pct === 100 ? " done" : ""}`} style={{ transform: `translateX(${pct - 100}%)` }} />
        </div>
        {flash > 0 && <span key={flash} className="progress-flash" aria-hidden="true" />}
      </div>
      <span className="progress-label">{done}/{total}</span>
    </div>
  );
}

export default function Ekwipunek({
  members, myGear, sharedGear, currentUser,
  onAddGear, onToggleGear, onDeleteGear, onPatchGear,
  onAddSharedGear, onPatchSharedGear, onDeleteSharedGear,
}) {
  const [activeProfile, setActiveProfile]   = useState(currentUser?.id || members[0]?.id || null);
  const [activeCat, setActiveCat]           = useState("clothing");
  const [newItem, setNewItem]               = useState("");
  const [newItemWeight, setNewItemWeight]   = useState("");   // pole wagi (opcjonalne)
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [newSharedItem, setNewSharedItem]   = useState("");
  const [newSharedWeight, setNewSharedWeight] = useState(""); // waga dla wspólnego
  const [deleteConfirm, setDeleteConfirm]   = useState(null); // { id, name, type }
  const [editingId, setEditingId]           = useState(null); // id edytowanej pozycji
  const [editName, setEditName]             = useState("");
  const [editWeight, setEditWeight]         = useState("");

  const profileGear = myGear[activeProfile] || {};
  const catItems    = profileGear[activeCat] || [];

  const allPersonalItems = Object.values(profileGear).flat();
  const totalAll  = allPersonalItems.length;
  const packedAll = allPersonalItems.filter(i => i.packed).length;

  // Waga osobista aktywnego uczestnika (tylko przedmioty z wagą)
  const personalWeightG = sumWeight(allPersonalItems);

  // Waga shared gear przypisana do aktywnego uczestnika
  const sharedWeightG = sumWeight(sharedGear.filter(i => i.taken_by === activeProfile));

  const totalWeightG = personalWeightG + sharedWeightG;

  function catCount(catId) {
    const items = profileGear[catId] || [];
    return { total: items.length, packed: items.filter(i => i.packed).length };
  }

  const suggestions = (CAT_SUGGESTIONS[activeCat] || []).filter(
    s => !catItems.some(i => i.name.toLowerCase() === s.toLowerCase())
  );

  const handleDeleteConfirmed = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.type === "shared_gear") {
      onDeleteSharedGear(deleteConfirm.id);
    } else {
      onDeleteGear(activeProfile, activeCat, deleteConfirm.id);
    }
    setDeleteConfirm(null);
  };

  function parseWeight(str) {
    const n = parseInt(str, 10);
    return isNaN(n) || n <= 0 ? null : n;
  }

  async function addItem(name) {
    if (!name.trim()) return;
    const w = parseWeight(newItemWeight);
    await onAddGear(activeProfile, activeCat, name.trim(), w);
    setNewItem("");
    setNewItemWeight("");
    setShowSuggestions(false);
  }

  function startEditGear(item) {
    setEditingId(item.id);
    setEditName(item.name);
    setEditWeight(item.weight_g > 0 ? String(item.weight_g) : "");
  }

  function cancelEditGear() {
    setEditingId(null);
    setEditName("");
    setEditWeight("");
  }

  async function saveEditGear(item) {
    if (!editName.trim() || !onPatchGear) { cancelEditGear(); return; }
    const w = parseWeight(editWeight);
    await onPatchGear(activeProfile, activeCat, item.id, {
      name: editName.trim(),
      weight_g: w == null ? 0 : w,
    });
    cancelEditGear();
  }

  async function addSharedItem() {
    if (!newSharedItem.trim()) return;
    const w = parseWeight(newSharedWeight);
    await onAddSharedGear(newSharedItem.trim(), w);
    setNewSharedItem("");
    setNewSharedWeight("");
  }

  const currentCat   = CATEGORIES.find(c => c.id === activeCat);
  const sharedPacked = sharedGear.filter(i => i.packed).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>

      {/* ── Profil uczestnika + waga całkowita ── */}
      <Reveal id="ekwipunek-uczestnik" className="card">
        <div className="section-label">Lista uczestnika</div>

        {/* Zakładki uczestników */}
        <div className="profile-tabs filter-panel">
          {members.map(m => {
            const mPersonal = sumWeight(Object.values(myGear[m.id] || {}).flat());
            const mShared   = sumWeight(sharedGear.filter(i => i.taken_by === m.id));
            const mTotal    = mPersonal + mShared;
            return (
              <button key={m.id}
                className={`chip ${activeProfile === m.id ? "active" : ""}`}
                onClick={() => setActiveProfile(m.id)}
              >
                {m.name}
                {mTotal > 0 && <span className="chip-meta">{gToKg(mTotal)} kg</span>}
              </button>
            );
          })}
        </div>

        {/* Spakowanie i waga: osobista, wspólna (przedmioty „Biorę”), łącznie */}
        <div className="stat-row four" style={{ marginBottom: totalAll > 0 ? "12px" : 0 }}>
          <div className="stat">
            <div className="stat-label">Spakowane</div>
            <div className={`stat-value${totalAll > 0 && packedAll === totalAll ? " plus" : totalAll === 0 ? " muted" : ""}`}>
              {totalAll > 0 ? `${packedAll}/${totalAll}` : "—"}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Osobisty</div>
            <div className={`stat-value${personalWeightG > 0 ? "" : " muted"}`}>
              {gToKg(personalWeightG)}<span className="stat-unit">kg</span>
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Wspólny</div>
            <div className={`stat-value${sharedWeightG > 0 ? "" : " muted"}`}>
              {gToKg(sharedWeightG)}<span className="stat-unit">kg</span>
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">
              Łącznie
              {totalWeightG > 15000 && <span className="badge badge-warning">&gt; 15 kg</span>}
            </div>
            <div className={`stat-value${totalWeightG > 15000 ? " warn" : totalWeightG > 0 ? "" : " muted"}`}>
              {gToKg(totalWeightG)}<span className="stat-unit">kg</span>
            </div>
          </div>
        </div>

        <ProgressBar key={activeProfile} done={packedAll} total={totalAll} />
      </Reveal>

      {/* ── Pasek kategorii ── */}
      <div className="cat-bar-wrap">
        <div className="cat-bar">
          {CATEGORIES.map(cat => {
            const { total, packed } = catCount(cat.id);
            return (
              <button key={cat.id} className={`cat-btn cat-${cat.id} ${activeCat === cat.id ? "active" : ""}`}
                onClick={() => setActiveCat(cat.id)} title={cat.label}>
                <span className="cat-btn-icon" style={{ display: "inline-flex", alignItems: "center" }}>{cat.icon}</span>
                <span className="cat-btn-label">{cat.label}</span>
                {total > 0
                  ? <span className={`cat-btn-badge${packed === total ? " done" : ""}`}>{packed === total ? "✓" : `${packed}/${total}`}</span>
                  : <span className="cat-btn-badge empty">—</span>
                }
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Panel aktywnej kategorii ── */}
      <Reveal id="ekwipunek-kategoria" order={1} className="card">
        <div className={`cat-panel-head cat-${activeCat}`}>
          <span className="cat-panel-icon">{currentCat.icon}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="cat-panel-title">{currentCat.label}</div>
            {catItems.length > 0 && <ProgressBar key={`${activeProfile}:${activeCat}`} done={catItems.filter(i => i.packed).length} total={catItems.length} />}
          </div>
          {catItems.length > 0 && (
            <span className={`badge ${catItems.every(i => i.packed) ? "badge-success" : "badge-outline"}`}>
              {catItems.filter(i => i.packed).length === catItems.length
                ? "✓ gotowe"
                : `${catItems.filter(i => !i.packed).length} pozostało`}
            </span>
          )}
        </div>

        {catItems.length === 0 ? (
          <div className="empty-state" style={{ padding: "20px 0" }}>
            <div className="empty-icon" style={{ display: "inline-flex", justifyContent: "center" }}>{currentCat.icon}</div>
            <div>Brak przedmiotów — dodaj poniżej lub wybierz z sugestii</div>
          </div>
        ) : (
          <ul className="gear-list" style={{ marginBottom: "14px" }}>
            {catItems.map(item => (
              <li key={item.id} className={`gear-item ${item.packed ? "packed" : ""}`}>
                {editingId === item.id ? (
                  <>
                    <input
                      type="text"
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") saveEditGear(item); if (e.key === "Escape") cancelEditGear(); }}
                      autoFocus
                      style={{ flex: "1 1 120px", minWidth: 0, height: "34px" }}
                    />
                    <input
                      type="number"
                      value={editWeight}
                      onChange={e => setEditWeight(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") saveEditGear(item); if (e.key === "Escape") cancelEditGear(); }}
                      placeholder="Waga (g)"
                      min="1"
                      style={{ width: "84px", flexShrink: 0, height: "34px" }}
                      title="Waga w gramach (opcjonalnie)"
                    />
                    <button className="btn-icon-action btn-edit-icon" onClick={() => saveEditGear(item)} title="Zapisz">
                      <LuCheck size={16} />
                    </button>
                    <button className="btn-icon-action" onClick={cancelEditGear} title="Anuluj">
                      <LuX size={16} />
                    </button>
                  </>
                ) : (
                  <>
                    <input type="checkbox" className="gear-checkbox" checked={item.packed}
                      onChange={() => onToggleGear(activeProfile, activeCat, item.id, !item.packed)} />
                    <span className="gear-name">{item.name}</span>
                    {item.weight_g > 0 && (
                      <span className="gear-weight">
                        {item.weight_g} g
                      </span>
                    )}
                    {onPatchGear && (
                      <button className="btn-icon-action btn-edit-icon"
                        onClick={() => startEditGear(item)} title="Edytuj">
                        <LuPencil size={15} />
                      </button>
                    )}
                    <button className="btn-icon-action btn-delete-icon"
                      onClick={() => setDeleteConfirm({ id: item.id, name: item.name, type: "gear" })}
                      title="Usuń">
                      <LuX size={16} />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        {/* Formularz dodawania z opcjonalną wagą */}
        <div style={{ position: "relative" }}>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <input
              type="text"
              placeholder={`Dodaj do: ${currentCat.label}...`}
              value={newItem}
              onChange={e => setNewItem(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addItem(newItem)}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
              style={{ flex: "1 1 160px", minWidth: 0 }}
            />
            <input
              type="number"
              placeholder="Waga (g)"
              value={newItemWeight}
              onChange={e => setNewItemWeight(e.target.value)}
              min="1"
              style={{ width: "90px", flexShrink: 0 }}
              title="Waga w gramach (opcjonalnie)"
            />
            <button className="btn btn-primary btn-sm" onClick={() => addItem(newItem)}>Dodaj</button>
          </div>

          {showSuggestions && suggestions.length > 0 && (
            <div className="filter-panel" style={{ marginTop: "8px" }}>
              <div className="section-label">Sugestie</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {suggestions.map(s => (
                  <button key={s} className="chip chip-sm" onMouseDown={() => addItem(s)}>
                    + {s}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Reveal>

      {/* ── Ekwipunek wspólny ── */}
      <Reveal id="ekwipunek-wspolny" order={2} className="card">
        <div className="card-title">
          <span style={{ display: "inline-flex", alignItems: "center", marginRight: "6px" }}><LuHandshake /></span>
          Wspólna lista
          {sharedGear.length > 0 && (
            <span style={{ marginLeft: "auto", fontSize: "15px", color: "var(--text-dim)", letterSpacing: 0 }}>
              {sharedPacked}/{sharedGear.length}
            </span>
          )}
        </div>

        {/* Legenda logiki wagi */}
        <p style={{
          fontSize: "14px", color: "var(--text-dim)",
          marginBottom: "12px", lineHeight: 1.5,
        }}>
          Waga przedmiotu wspólnego dolicza się do uczestnika, który kliknie „Biorę".
        </p>

        {sharedGear.length > 0 && (
          <div style={{ marginBottom: "12px" }}>
            <ProgressBar done={sharedPacked} total={sharedGear.length} />
          </div>
        )}

        {sharedGear.length === 0 ? (
          <div className="empty-state" style={{ padding: "14px 0" }}>
            <div className="empty-icon" style={{ display: "inline-flex", justifyContent: "center" }}><LuPackageOpen /></div>
            <div>Brak pozycji</div>
          </div>
        ) : (
          <ul className="gear-list">
            {sharedGear.map(item => {
              const taker = members.find(m => m.id === item.taken_by);
              const iMine = item.taken_by === activeProfile;
              return (
                <li key={item.id} className={`gear-item ${item.packed ? "packed" : ""}`}>
                  <input type="checkbox" className="gear-checkbox" checked={!!item.packed}
                    onChange={() => onPatchSharedGear(item.id, { packed: !item.packed })} />
                  <span className="gear-name">{item.name}</span>
                  {item.weight_g > 0 && (
                    <span className="gear-weight">
                      {item.weight_g} g
                    </span>
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    {taker ? (
                      <span
                        className={`badge${iMine ? " badge-strong" : ""}`}
                        style={{ background: iMine ? undefined : getAvatarColor(taker.id), cursor: iMine ? "pointer" : "default" }}
                        onClick={() => iMine && onPatchSharedGear(item.id, { taken_by: 0 })}
                        title={iMine ? "Kliknij żeby oddać" : ""}
                      >
                        {iMine ? "✓ Biorę" : taker.name}
                      </span>
                    ) : (
                      <button className="chip chip-sm"
                        onClick={() => onPatchSharedGear(item.id, { taken_by: activeProfile })}>
                        Biorę
                      </button>
                    )}
                    <button className="btn-icon-action btn-delete-icon" title="Usuń"
                      onClick={() => setDeleteConfirm({ id: item.id, name: item.name, type: "shared_gear" })}>
                      <LuX size={16} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Dodawanie wspólnego przedmiotu z wagą */}
        <div style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
          <input
            type="text"
            placeholder="Dodaj przedmiot wspólny..."
            value={newSharedItem}
            onChange={e => setNewSharedItem(e.target.value)}
            onKeyDown={e => e.key === "Enter" && addSharedItem()}
            style={{ flex: "1 1 140px", minWidth: 0 }}
          />
          <input
            type="number"
            placeholder="Waga (g)"
            value={newSharedWeight}
            onChange={e => setNewSharedWeight(e.target.value)}
            min="1"
            style={{ width: "90px", flexShrink: 0 }}
            title="Waga w gramach (opcjonalnie)"
          />
          <button className="btn btn-primary btn-sm" onClick={addSharedItem}>Dodaj</button>
        </div>
      </Reveal>

      {/* Dialog potwierdzenia usunięcia */}
      <ConfirmDialog
        isOpen={deleteConfirm !== null}
        title="Usunąć przedmiot?"
        message={`Czy na pewno chcesz usunąć „${deleteConfirm?.name}"? Operacja jest nieodwracalna.`}
        confirmText="Usuń"
        cancelText="Anuluj"
        isDangerous={true}
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
}
