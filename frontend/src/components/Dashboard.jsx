import { useState, useEffect, useCallback, useMemo, lazy, Suspense } from "react";
import Logo       from "./Logo";
import CompassButton from "./CompassButton";
import Ekipa      from "./Ekipa";
import Finanse    from "./Finanse";
import Ekwipunek  from "./Ekwipunek";
import Pliki      from "./Pliki";
import SelectedRoutesCard from "./SelectedRoutesCard";
import { RevealScopeProvider } from "./Reveal";
import { OpeningScopeProvider } from "./SectionIcon";
import { MemberColorsProvider } from "./MemberColors";
import { markFresh } from "../lib/motion";

// Mapa (Leaflet) ładowana dopiero po wejściu w zakładkę
const Trasy = lazy(() => import("./Trasy"));

const ICONS = {
  ekipa: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
        d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
    </svg>
  ),
  finanse: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
        d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  ekwipunek: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
    </svg>
  ),
  pliki: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
        d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
    </svg>
  ),
  trasy: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <circle cx="6" cy="19" r="3" strokeWidth="2" />
      <circle cx="18" cy="5" r="3" strokeWidth="2" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
        d="M9 19h8.5a3.5 3.5 0 000-7h-11a3.5 3.5 0 010-7H15" />
    </svg>
  ),
};

const TABS = [
  { id: "ekipa",     label: "Ekipa",     icon: ICONS.ekipa },
  { id: "finanse",   label: "Finanse",   icon: ICONS.finanse },
  { id: "ekwipunek", label: "Ekwipunek", icon: ICONS.ekwipunek },
  { id: "pliki",     label: "Pliki",     icon: ICONS.pliki },
  { id: "trasy",     label: "Trasy",     icon: ICONS.trasy },
];

function gearByMemberAndCategory(rawItems) {
  const out = {};
  rawItems.forEach(item => {
    if (!out[item.member_id]) out[item.member_id] = {};
    if (!out[item.member_id][item.category]) out[item.member_id][item.category] = [];
    out[item.member_id][item.category].push(item);
  });
  return out;
}

export default function Dashboard({ project, onBack }) {
  const [tab, setTab]               = useState("ekipa");
  const opening = useMemo(() => new Set(), [tab]);   // ikony nagłówków i przelewy: raz na otwarcie zakładki
  const [members, setMembers]       = useState([]);
  const [expenses, setExpenses]     = useState([]);
  const [gearItems, setGearItems]   = useState([]);
  const [sharedGear, setSharedGear] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [routes, setRoutes]         = useState([]);
  const [openRouteId, setOpenRouteId] = useState(null);   // trasa do otwarcia po przejściu z Ekipy
  const [loading, setLoading]       = useState(true);

  const normalizeExpenses = useCallback((rawExpenses) => {
    return rawExpenses.map(e => {
      const amount = parseFloat(e.amount || 0);
      let original_amount = parseFloat(e.original_amount || 0);
      if (original_amount <= 0 && amount > 0) original_amount = amount;
      return {
        ...e,
        id:              e.id,
        title:           e.title ?? e.description ?? "Wydatek",
        amount,
        original_amount,
        currency:        e.currency || "PLN",
        payerId:         e.payer_id ?? e.paid_by_id,
        splitIds:        e.split_ids ?? e.splitIds ?? [],
        date:            e.created_at || e.date || "",
      };
    });
  }, []);

  useEffect(() => {
    setLoading(true);
    const pid = project.id;
    Promise.all([
      fetch(`/api/members?project_id=${pid}`).then(r => r.json()),
      fetch(`/api/expenses?project_id=${pid}`).then(r => r.json()),
      fetch(`/api/gear?project_id=${pid}`).then(r => r.json()).catch(() => []),
      fetch(`/api/shared_gear?project_id=${pid}`).then(r => r.json()).catch(() => []),
      fetch(`/api/attachments?project_id=${pid}`).then(r => r.ok ? r.json() : []).catch(() => []),
      fetch(`/api/routes?project_id=${pid}`).then(r => r.ok ? r.json() : []).catch(() => []),
    ]).then(([m, e, g, sg, att, rt]) => {
      setMembers(m);
      setExpenses(normalizeExpenses(e));
      setGearItems(g);
      setSharedGear(sg);
      setAttachments(att);
      setRoutes(rt);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, [project.id, normalizeExpenses]);

  // ── members ────────────────────────────────────────────────────────
  const handleAddMember = useCallback(async (name) => {
    const res = await fetch("/api/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, project_id: project.id }),
    });
    const m = await res.json();
    setMembers(prev => [...prev, m]);
  }, [project.id]);

  const handleUpdateMember = useCallback(async (id, name) => {
    await fetch(`/api/members/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, project_id: project.id }),
    });
    setMembers(prev => prev.map(m => m.id === id ? { ...m, name } : m));
  }, [project.id]);

  const handleDeleteMember = useCallback(async (id) => {
    await fetch(`/api/members/${id}`, { method: "DELETE" });
    setMembers(prev => prev.filter(m => m.id !== id));
  }, []);

  // ── expenses ───────────────────────────────────────────────────────
  const handleAddExpense = useCallback(async (data) => {
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description:     data.title,
        amount:          data.amount,
        paid_by_id:      data.payerId,
        project_id:      project.id,
        split_ids:       data.splitIds,
        currency:        data.currency,
        original_amount: data.originalAmount,
      }),
    });
    const e = await res.json();
    if (res.ok) markFresh(`expense:${e.id}`);
    setExpenses(prev => normalizeExpenses([...prev, e]));
  }, [project.id, normalizeExpenses]);

  const handleUpdateExpense = useCallback(async (id, data) => {
    const res = await fetch(`/api/expenses/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description:     data.title,
        amount:          data.amount,
        paid_by_id:      data.payerId,
        project_id:      project.id,
        split_ids:       data.splitIds,
        currency:        data.currency,
        original_amount: data.originalAmount,
      }),
    });
    const updated = await res.json();
    setExpenses(prev => prev.map(e => e.id === id ? normalizeExpenses([updated])[0] : e));
  }, [project.id, normalizeExpenses]);

  const handleDeleteExpense = useCallback(async (id) => {
    await fetch(`/api/expenses/${id}`, { method: "DELETE" });
    setExpenses(prev => prev.filter(e => e.id !== id));
  }, []);

  // ── personal gear ──────────────────────────────────────────────────
  const handleAddGear = useCallback(async (memberId, category, name, weightG) => {
    const res = await fetch("/api/gear", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name, category,
        member_id:  memberId,
        project_id: project.id,
        packed:     false,
        weight_g:   weightG ?? null,
      }),
    });
    const item = await res.json();
    setGearItems(prev => [...prev, item]);
  }, [project.id]);

  const handleToggleGear = useCallback(async (memberId, category, itemId, packed) => {
    await fetch(`/api/gear/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ packed }),
    });
    setGearItems(prev => prev.map(i => i.id === itemId ? { ...i, packed } : i));
  }, []);

  // Edycja nazwy / wagi pozycji osobistej (name, weight_g).
  // Backend: PATCH /api/gear/{id} z GearItemPatch + exclude_unset — bez zmian po stronie API.
  const handlePatchGear = useCallback(async (memberId, category, itemId, patch) => {
    await fetch(`/api/gear/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    setGearItems(prev => prev.map(i => i.id === itemId ? { ...i, ...patch } : i));
  }, []);

  const handleDeleteGear = useCallback(async (memberId, category, itemId) => {
    await fetch(`/api/gear/${itemId}`, { method: "DELETE" });
    setGearItems(prev => prev.filter(i => i.id !== itemId));
  }, []);

  // ── shared gear ────────────────────────────────────────────────────
  const handleAddSharedGear = useCallback(async (name, weightG) => {
    if (!name?.trim()) return;
    const res = await fetch("/api/shared_gear", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name:       name.trim(),
        project_id: project.id,
        weight_g:   weightG ?? null,
      }),
    });
    const item = await res.json();
    setSharedGear(prev => [...prev, item]);
  }, [project.id]);

  const handlePatchSharedGear = useCallback(async (itemId, patch) => {
    await fetch(`/api/shared_gear/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    setSharedGear(prev => prev.map(i => i.id === itemId ? { ...i, ...patch } : i));
  }, []);

  const handleDeleteSharedGear = useCallback(async (itemId) => {
    await fetch(`/api/shared_gear/${itemId}`, { method: "DELETE" });
    setSharedGear(prev => prev.filter(i => i.id !== itemId));
  }, []);

  // ── attachments ────────────────────────────────────────────────────
  // Rzuca Error z komunikatem z backendu (413/415/422) — formularz go wyświetla.
  const handleAddAttachment = useCallback(async (formData) => {
    let res;
    try {
      res = await fetch("/api/attachments", { method: "POST", body: formData });
    } catch {
      throw new Error("Brak połączenia z serwerem — spróbuj ponownie");
    }
    if (!res.ok) {
      if (res.status === 413) throw new Error("Plik jest za duży (limit 10 MB)");
      const body = await res.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : "Nie udało się dodać załącznika");
    }
    const item = await res.json();
    markFresh(`attachment:${item.id}`);
    setAttachments(prev => [item, ...prev]);
  }, []);

  const handleDeleteAttachment = useCallback(async (id) => {
    const res = await fetch(`/api/attachments/${id}`, { method: "DELETE" });
    if (res.ok || res.status === 404) setAttachments(prev => prev.filter(a => a.id !== id));
  }, []);

  // ── routes ─────────────────────────────────────────────────────────
  // Rzucają Error z komunikatem z backendu — formularze go wyświetlają.
  const handleAddRoute = useCallback(async (formData) => {
    let res;
    try {
      res = await fetch("/api/routes", { method: "POST", body: formData });
    } catch {
      throw new Error("Brak połączenia z serwerem — spróbuj ponownie");
    }
    if (!res.ok) {
      if (res.status === 413) throw new Error("Plik jest za duży (limit 5 MB)");
      const body = await res.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : "Nie udało się dodać trasy");
    }
    const route = await res.json();
    markFresh(`route:${route.id}`);
    setRoutes(prev => [route, ...prev]);
  }, []);

  const handlePatchRoute = useCallback(async (id, data) => {
    const res = await fetch(`/api/routes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).catch(() => null);
    if (!res?.ok) {
      const body = await res?.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : "Nie udało się zapisać zmian");
    }
    const route = await res.json();
    setRoutes(prev => prev.map(r => r.id === id ? route : r));
  }, []);

  const handleDeleteRoute = useCallback(async (id) => {
    const res = await fetch(`/api/routes/${id}`, { method: "DELETE" });
    if (res.ok || res.status === 404) setRoutes(prev => prev.filter(r => r.id !== id));
  }, []);

  // Zwraca zaktualizowaną trasę; przy błędzie rzuca Error z komunikatem backendu
  const routeRequest = useCallback(async (url, options) => {
    const res = await fetch(url, options).catch(() => null);
    if (!res?.ok) {
      const body = await res?.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : "Nie udało się zapisać — spróbuj ponownie");
    }
    return res.json();
  }, []);

  const handleVoteRoute = useCallback(async (routeId, memberId, vote) => {
    const route = await routeRequest(`/api/routes/${routeId}/votes/${memberId}`, { method: vote ? "PUT" : "DELETE" });
    setRoutes(prev => prev.map(r => r.id === routeId ? route : r));
  }, [routeRequest]);

  // Wybór zdejmuje oznaczenie z innego wariantu tego dnia — backend zwraca całą listę
  const handleSelectRoute = useCallback(async (routeId, selected) => {
    const list = await routeRequest(`/api/routes/${routeId}/select`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selected }),
    });
    setRoutes(list);
  }, [routeRequest]);

  const handleAddRouteComment = useCallback(async (routeId, memberId, body) => {
    const comment = await routeRequest(`/api/routes/${routeId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: Number(memberId), body }),
    });
    setRoutes(prev => prev.map(r => r.id === routeId ? { ...r, comment_count: r.comment_count + 1 } : r));
    return comment;
  }, [routeRequest]);

  const handleDeleteRouteComment = useCallback(async (routeId, commentId) => {
    const res = await fetch(`/api/route_comments/${commentId}`, { method: "DELETE" }).catch(() => null);
    if (!res || (!res.ok && res.status !== 404)) throw new Error("Nie udało się usunąć komentarza");
    setRoutes(prev => prev.map(r => r.id === routeId ? { ...r, comment_count: Math.max(0, r.comment_count - 1) } : r));
  }, []);

  // Podsumowanie z animacją (useStage) jest na górze zakładki — bez tego grałoby poza ekranem
  const changeTab = useCallback((id) => {
    if (id === tab) return;
    setTab(id);
    window.scrollTo({ top: 0 });
  }, [tab]);

  const openRoute = useCallback((id) => {
    setOpenRouteId(id);
    setTab("trasy");
    window.scrollTo({ top: 0 });
  }, []);

  const myGear = gearByMemberAndCategory(gearItems);

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <span>Ładowanie projektu…</span>
      </div>
    );
  }

  return (
    <div className="app">
      <div className="app-bg-overlay" style={{ backgroundImage: "url('/image_44d1c1.jpg')" }} />

      <header className="app-header">
        <div className="header-inner">
          <button type="button" className="header-logo" onClick={onBack} title="Lista wypraw">
            <Logo />
          </button>

          <nav className="tab-nav desktop-only">
            {TABS.map(t => (
              <button key={t.id} className={`tab-btn ${tab === t.id ? "active" : ""}`}
                onClick={() => changeTab(t.id)}>
                {t.label}
              </button>
            ))}
          </nav>

          {/* Tylko przycisk powrotu — usuwanie projektu jest wyłącznie w liście wypraw */}
          <CompassButton onClick={onBack} />
        </div>
      </header>

      {/* Wejście kart (Reveal) raz na wyprawę w sesji — nie przy każdej zmianie zakładki */}
      <RevealScopeProvider value={String(project.id)}>
      <OpeningScopeProvider value={opening}>
      <MemberColorsProvider members={members}>
      <main className="app-main">
        <div className={`trip-title${tab === "ekipa" ? "" : " compact"}`}>
          {tab === "ekipa" && project.description && <p>{project.description}</p>}
          <h1>{project.name}</h1>
        </div>

        {tab === "ekipa" && (
          <Ekipa
            header={<SelectedRoutesCard routes={routes} onOpen={openRoute} />}
            members={members}
            expenses={expenses}
            myGear={myGear}
            attachments={attachments}
            currentUser={null}
            onDeleteAttachment={handleDeleteAttachment}
            onAddMember={handleAddMember}
            onUpdateMember={handleUpdateMember}
            onDeleteMember={handleDeleteMember}
          />
        )}
        {tab === "finanse" && (
          <Finanse
            members={members}
            expenses={expenses}
            currentUser={null}
            onAddExpense={handleAddExpense}
            onUpdateExpense={handleUpdateExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        )}
        {tab === "ekwipunek" && (
          <Ekwipunek
            members={members}
            myGear={myGear}
            sharedGear={sharedGear}
            currentUser={null}
            onAddGear={handleAddGear}
            onToggleGear={handleToggleGear}
            onDeleteGear={handleDeleteGear}
            onPatchGear={handlePatchGear}
            onAddSharedGear={handleAddSharedGear}
            onPatchSharedGear={handlePatchSharedGear}
            onDeleteSharedGear={handleDeleteSharedGear}
          />
        )}
        {tab === "pliki" && (
          <Pliki
            projectId={project.id}
            members={members}
            attachments={attachments}
            onAddAttachment={handleAddAttachment}
            onDeleteAttachment={handleDeleteAttachment}
          />
        )}
        {tab === "trasy" && (
          <Suspense fallback={<div className="empty-state"><div className="spinner mx-auto" /></div>}>
            <Trasy
              projectId={project.id}
              members={members}
              routes={routes}
              onAddRoute={handleAddRoute}
              onPatchRoute={handlePatchRoute}
              onDeleteRoute={handleDeleteRoute}
              onVoteRoute={handleVoteRoute}
              onSelectRoute={handleSelectRoute}
              onAddComment={handleAddRouteComment}
              onDeleteComment={handleDeleteRouteComment}
              openRouteId={openRouteId}
              onRouteOpened={() => setOpenRouteId(null)}
            />
          </Suspense>
        )}
      </main>
      </MemberColorsProvider>
      </OpeningScopeProvider>
      </RevealScopeProvider>

      <nav className="mobile-bottom-nav">
        {TABS.map(t => (
          <button key={t.id} className={`mobile-nav-btn ${tab === t.id ? "active" : ""}`}
            onClick={() => changeTab(t.id)}>
            <span className="mobile-nav-icon">{t.icon}</span>
            <span className="mobile-nav-label">{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
