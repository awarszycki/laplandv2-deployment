from fastapi import FastAPI, HTTPException, Depends, Query, File, Form, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import List, Optional
from functools import lru_cache
import aiomysql
import asyncio
import json
import os
import uuid
import zipfile

import gpx

app = FastAPI(title="Lapland v2 API")

# Załączniki: pliki na dysku (wolumen Dockera), w bazie tylko metadane
ATTACHMENTS_DIR      = os.getenv("ATTACHMENTS_DIR", "/data/attachments")
MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
ATTACHMENT_CATEGORIES = {"ticket", "booking", "other"}
# rozszerzenie → (typ MIME wysyłany przy pobieraniu, początek pliku)
ATTACHMENT_TYPES = {
    ".pdf":  ("application/pdf", b"%PDF-"),
    ".png":  ("image/png", b"\x89PNG\r\n\x1a\n"),
    ".jpg":  ("image/jpeg", b"\xff\xd8\xff"),
    ".jpeg": ("image/jpeg", b"\xff\xd8\xff"),
    ".doc":  ("application/msword", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"),
    ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", b"PK\x03\x04"),
}
INLINE_MIME_TYPES = {"application/pdf", "image/png", "image/jpeg"}

# Trasy GPX: pliki w podkatalogu wolumenu załączników
ROUTES_DIR       = os.path.join(ATTACHMENTS_DIR, "routes")
MAX_ROUTE_BYTES  = 5 * 1024 * 1024
ROUTE_KINDS      = {"hike", "bike"}

DB_CONFIG = {
    "host":     os.getenv("DB_HOST", "lapland_db"),
    "port":     int(os.getenv("DB_PORT", 3306)),
    "user":     os.getenv("DB_USER", "lapland"),
    "password": os.getenv("DB_PASSWORD", "lapland_pass"),
    "db":       os.getenv("DB_NAME", "lapland"),
    "autocommit": True,
}

async def get_db_pool():
    if not hasattr(app, "db_pool"):
        app.db_pool = await aiomysql.create_pool(**DB_CONFIG)
    return app.db_pool

@app.on_event("startup")
async def startup_event():
    os.makedirs(ATTACHMENTS_DIR, exist_ok=True)
    os.makedirs(ROUTES_DIR, exist_ok=True)

@app.on_event("shutdown")
async def shutdown_event():
    if hasattr(app, "db_pool"):
        app.db_pool.close()
        await app.db_pool.wait_closed()

# ── MODELE ────────────────────────────────────────────────────────────

class ProjectBase(BaseModel):
    name: str
    description: Optional[str] = None

class ProjectCreate(ProjectBase):
    pass

class ProjectPatch(BaseModel):
    name:        Optional[str] = None
    description: Optional[str] = None

class Project(ProjectBase):
    id: int

class MemberBase(BaseModel):
    name: str
    project_id: int

class MemberCreate(MemberBase):
    pass

class Member(MemberBase):
    id: int

class ExpenseBase(BaseModel):
    description:     Optional[str]   = None
    title:           Optional[str]   = None
    amount:          float
    paid_by_id:      Optional[int]   = None
    payer_id:        Optional[int]   = None
    project_id:      int
    split_ids:       Optional[List[int]] = None
    currency:        Optional[str]   = "PLN"
    original_amount: Optional[float] = None

class ExpenseCreate(ExpenseBase):
    pass

class Expense(BaseModel):
    id:              int
    title:           str
    description:     str
    amount:          float
    paid_by_id:      int
    payer_id:        int
    project_id:      int
    split_ids:       List[int]
    currency:        str
    original_amount: Optional[float]

# ── Ekwipunek osobisty ──────────────────────────────────────────────

class GearItemBase(BaseModel):
    name:       str
    category:   str
    member_id:  int
    project_id: int
    packed:     bool         = False
    weight_g:   Optional[int] = None   # None → brak wagi (nie wyświetlamy)

class GearItemCreate(GearItemBase):
    pass

class GearItem(GearItemBase):
    id: int

class GearItemPatch(BaseModel):
    packed:   Optional[bool] = None
    name:     Optional[str]  = None
    weight_g: Optional[int]  = None

# ── Ekwipunek wspólny ───────────────────────────────────────────────

class SharedGearBase(BaseModel):
    name:       str
    project_id: int
    packed:     bool         = False
    taken_by:   Optional[int] = None
    weight_g:   Optional[int] = None

class SharedGearCreate(SharedGearBase):
    pass

class SharedGear(SharedGearBase):
    id: int

class SharedGearPatch(BaseModel):
    packed:   Optional[bool] = None
    taken_by: Optional[int]  = None
    weight_g: Optional[int]  = None

# ── HEALTHCHECK ───────────────────────────────────────────────────────

@app.get("/health")
async def health():
    try:
        pool = await get_db_pool()
        async with pool.acquire() as conn:
            async with conn.cursor() as cur:
                await cur.execute("SELECT 1")
        return {"status": "ok", "db": "ok"}
    except Exception:
        raise HTTPException(status_code=503, detail="Baza danych niedostępna")

# ── PROJEKTY ──────────────────────────────────────────────────────────

def _check_project_fields(data: dict) -> dict:
    """Walidacja wspólna dla POST i PATCH: oczyszczone pola, limity z kolumn w bazie."""
    out = dict(data)
    if "name" in out:
        out["name"] = (out["name"] or "").strip()
        if not out["name"]:
            raise HTTPException(status_code=422, detail="Podaj nazwę wyprawy")
        if len(out["name"]) > 255:   # VARCHAR(255)
            raise HTTPException(status_code=422, detail="Nazwa może mieć najwyżej 255 znaków")
    if "description" in out:
        out["description"] = (out["description"] or "").strip() or None
        if len((out["description"] or "").encode()) > 65535:   # TEXT
            raise HTTPException(status_code=422, detail="Opis jest za długi")
    return out

@app.get("/api/projects", response_model=List[Project])
async def get_projects(pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute("SELECT id, name, description FROM projects ORDER BY id DESC")
            return await cur.fetchall()

@app.post("/api/projects", response_model=Project)
async def create_project(project: ProjectCreate, pool=Depends(get_db_pool)):
    data = _check_project_fields(project.model_dump())
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                "INSERT INTO projects (name, description) VALUES (%s, %s)",
                (data["name"], data["description"]),
            )
            return {**data, "id": cur.lastrowid}

@app.patch("/api/projects/{project_id}", response_model=Project)
async def patch_project(project_id: int, patch: ProjectPatch, pool=Depends(get_db_pool)):
    """Zmienia tylko nazwę i opis wyprawy."""
    data = _check_project_fields(patch.model_dump(exclude_unset=True))
    if not data:
        raise HTTPException(status_code=400, detail="Brak danych do aktualizacji")
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                f"UPDATE projects SET {', '.join(f'{k}=%s' for k in data)} WHERE id = %s",
                (*data.values(), project_id),
            )
            # Istnienie sprawdza odczyt: rowcount to 0 także przy zapisie bez zmian
            await cur.execute("SELECT id, name, description FROM projects WHERE id = %s", (project_id,))
            row = await cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Wyprawa nie istnieje")
            return row

@app.delete("/api/projects/{project_id}")
async def delete_project(project_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            # Wiersze załączników usuwa kaskada, pliki z dysku trzeba usunąć samemu
            await cur.execute(
                "SELECT stored_name FROM attachments WHERE project_id = %s", (project_id,)
            )
            stored_names = [r[0] for r in await cur.fetchall()]
            await cur.execute(
                "SELECT stored_name FROM routes WHERE project_id = %s", (project_id,)
            )
            route_files = [r[0] for r in await cur.fetchall()]
            await cur.execute("DELETE FROM projects WHERE id = %s", (project_id,))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Projekt nie istnieje")
    for name in stored_names:
        _remove_attachment_file(name)
    for name in route_files:
        _remove_route_file(name)
    return {"status": "success"}

# ── UCZESTNICY ────────────────────────────────────────────────────────

@app.get("/api/members", response_model=List[Member])
async def get_members(project_id: int = Query(...), pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                "SELECT id, name, project_id FROM members WHERE project_id = %s", (project_id,)
            )
            return await cur.fetchall()

@app.post("/api/members", response_model=Member)
async def create_member(member: MemberCreate, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                "INSERT INTO members (name, project_id) VALUES (%s, %s)",
                (member.name, member.project_id),
            )
            return {**member.model_dump(), "id": cur.lastrowid}

@app.put("/api/members/{member_id}", response_model=Member)
async def update_member(member_id: int, member: MemberCreate, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                "UPDATE members SET name=%s WHERE id=%s AND project_id=%s",
                (member.name, member_id, member.project_id),
            )
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Uczestnik nie znaleziony")
            return {**member.model_dump(), "id": member_id}

@app.delete("/api/members/{member_id}")
async def delete_member(member_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                "SELECT COUNT(*) FROM attachments WHERE member_id = %s", (member_id,)
            )
            if (await cur.fetchone())[0] > 0:
                raise HTTPException(status_code=409, detail="Uczestnik ma przypisane załączniki")
            await cur.execute("DELETE FROM members WHERE id = %s", (member_id,))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Uczestnik nie istnieje")
            return {"status": "success"}

# ── WYDATKI ───────────────────────────────────────────────────────────

def _norm_expense(row: dict) -> dict:
    """Normalize DB row to the shape Finanse.jsx expects."""
    split_ids = []
    if row.get("split_ids"):
        try:
            split_ids = [int(x) for x in str(row["split_ids"]).split(",") if x]
        except Exception:
            pass
    paid_by = row.get("paid_by_id") or row.get("payer_id")
    title   = row.get("title") or row.get("description") or ""
    return {
        **row,
        "title":           title,
        "description":     title,
        "payer_id":        paid_by,
        "paid_by_id":      paid_by,
        "split_ids":       split_ids,
        "currency":        row.get("currency") or "PLN",
        "original_amount": row.get("original_amount"),
    }

@app.get("/api/expenses")
async def get_expenses(project_id: int = Query(...), pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                "SELECT id, title, description, amount, paid_by_id, project_id, "
                "split_ids, currency, original_amount, "
                "DATE(created_at) AS created_at "
                "FROM expenses WHERE project_id = %s",
                (project_id,),
            )
            rows = await cur.fetchall()
            return [_norm_expense(r) for r in rows]

@app.post("/api/expenses")
async def create_expense(expense: ExpenseCreate, pool=Depends(get_db_pool)):
    paid_by = expense.paid_by_id or expense.payer_id
    title   = expense.title or expense.description or ""
    split_ids_str = ",".join(str(i) for i in (expense.split_ids or [paid_by]))
    original_amt  = expense.original_amount if expense.original_amount else expense.amount
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                "INSERT INTO expenses (title, description, amount, paid_by_id, project_id, "
                "split_ids, currency, original_amount, created_at) "
                "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,CURRENT_TIMESTAMP)",
                (title, title, expense.amount, paid_by, expense.project_id,
                 split_ids_str, expense.currency or "PLN", original_amt),
            )
            row_id = cur.lastrowid
            await cur.execute(
                "SELECT DATE(created_at) FROM expenses WHERE id = %s",
                (row_id,),
            )
            created_at = (await cur.fetchone())[0]
    return _norm_expense({
        "id": row_id, "title": title, "description": title,
        "amount": expense.amount, "paid_by_id": paid_by,
        "project_id": expense.project_id, "split_ids": split_ids_str,
        "currency": expense.currency or "PLN", "original_amount": original_amt,
        "created_at": created_at,
    })

@app.put("/api/expenses/{expense_id}")
async def update_expense(expense_id: int, expense: ExpenseCreate, pool=Depends(get_db_pool)):
    paid_by = expense.paid_by_id or expense.payer_id
    title   = expense.title or expense.description or ""
    split_ids_str = ",".join(str(i) for i in (expense.split_ids or [paid_by]))
    original_amt  = expense.original_amount if expense.original_amount else expense.amount
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                "UPDATE expenses SET title=%s, description=%s, amount=%s, paid_by_id=%s, "
                "split_ids=%s, currency=%s, original_amount=%s "
                "WHERE id=%s AND project_id=%s",
                (title, title, expense.amount, paid_by,
                 split_ids_str, expense.currency or "PLN", original_amt,
                 expense_id, expense.project_id),
            )
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Wydatek nie znaleziony")
            await cur.execute(
                "SELECT DATE(created_at) FROM expenses WHERE id = %s",
                (expense_id,),
            )
            created_at = (await cur.fetchone())[0]
    return _norm_expense({
        "id": expense_id, "title": title, "description": title,
        "amount": expense.amount, "paid_by_id": paid_by,
        "project_id": expense.project_id, "split_ids": split_ids_str,
        "currency": expense.currency or "PLN", "original_amount": original_amt,
        "created_at": created_at,
    })

@app.delete("/api/expenses/{expense_id}")
async def delete_expense(expense_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute("DELETE FROM expenses WHERE id = %s", (expense_id,))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Wydatek nie istnieje")
            return {"status": "success"}

# ── EKWIPUNEK OSOBISTY ────────────────────────────────────────────────

@app.get("/api/gear", response_model=List[GearItem])
async def get_gear(project_id: int = Query(...), pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                "SELECT id, name, category, member_id, project_id, packed, "
                "NULLIF(weight_g, 0) AS weight_g "
                "FROM gear_items WHERE project_id = %s",
                (project_id,),
            )
            return await cur.fetchall()

@app.post("/api/gear", response_model=GearItem)
async def create_gear(item: GearItemCreate, pool=Depends(get_db_pool)):
    weight = item.weight_g if item.weight_g is not None else 0
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                "INSERT INTO gear_items (name, category, member_id, project_id, packed, weight_g) "
                "VALUES (%s,%s,%s,%s,%s,%s)",
                (item.name, item.category, item.member_id, item.project_id, item.packed, weight),
            )
            row_id = cur.lastrowid
    return {**item.model_dump(), "id": row_id, "weight_g": item.weight_g}

@app.patch("/api/gear/{item_id}", response_model=GearItem)
async def patch_gear(item_id: int, patch: GearItemPatch, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            # Używamy exclude_unset=True żeby nie nadpisywać pól których nie przesłano
            data = patch.model_dump(exclude_unset=True)
            if not data:
                raise HTTPException(status_code=400, detail="Brak danych do aktualizacji")
            set_clause = ", ".join(f"{k}=%s" for k in data)
            await cur.execute(
                f"UPDATE gear_items SET {set_clause} WHERE id=%s",
                (*data.values(), item_id),
            )
            await cur.execute(
                "SELECT id, name, category, member_id, project_id, packed, "
                "NULLIF(weight_g, 0) AS weight_g FROM gear_items WHERE id=%s",
                (item_id,),
            )
            row = await cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Przedmiot nie znaleziony")
            return row

@app.delete("/api/gear/{item_id}")
async def delete_gear(item_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute("DELETE FROM gear_items WHERE id = %s", (item_id,))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Przedmiot nie istnieje")
            return {"status": "success"}

# ── EKWIPUNEK WSPÓLNY ─────────────────────────────────────────────────

@app.get("/api/shared_gear", response_model=List[SharedGear])
async def get_shared_gear(project_id: int = Query(...), pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                "SELECT id, name, project_id, packed, assigned_member_id AS taken_by, "
                "NULLIF(weight_g, 0) AS weight_g "
                "FROM shared_gear WHERE project_id = %s",
                (project_id,),
            )
            return await cur.fetchall()

@app.post("/api/shared_gear", response_model=SharedGear)
async def create_shared_gear(item: SharedGearCreate, pool=Depends(get_db_pool)):
    weight = item.weight_g if item.weight_g is not None else 0
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                "INSERT INTO shared_gear (name, project_id, packed, assigned_member_id, weight_g) "
                "VALUES (%s,%s,%s,%s,%s)",
                (item.name, item.project_id, item.packed, item.taken_by, weight),
            )
            row_id = cur.lastrowid
    return {**item.model_dump(), "id": row_id, "weight_g": item.weight_g}

@app.patch("/api/shared_gear/{item_id}", response_model=SharedGear)
async def patch_shared_gear(item_id: int, patch: SharedGearPatch, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            data = patch.model_dump(exclude_unset=True)
            if "taken_by" in data:
                taken = data.pop("taken_by")
                data["assigned_member_id"] = taken if taken else None
            if not data:
                raise HTTPException(status_code=400, detail="Brak danych")
            set_clause = ", ".join(f"{k}=%s" for k in data)
            await cur.execute(
                f"UPDATE shared_gear SET {set_clause} WHERE id=%s",
                (*data.values(), item_id),
            )
            await cur.execute(
                "SELECT id, name, project_id, packed, assigned_member_id AS taken_by, "
                "NULLIF(weight_g, 0) AS weight_g FROM shared_gear WHERE id=%s",
                (item_id,),
            )
            return await cur.fetchone()

@app.delete("/api/shared_gear/{item_id}")
async def delete_shared_gear(item_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute("DELETE FROM shared_gear WHERE id = %s", (item_id,))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Przedmiot nie istnieje")
            return {"status": "success"}

# ── ZAŁĄCZNIKI ────────────────────────────────────────────────────────

ATTACHMENT_COLUMNS = (
    "id, project_id, member_id, uploaded_by_id, category, description, "
    "original_name, mime_type, size_bytes, created_at"
)

def _attachment_path(stored_name: str) -> str:
    # stored_name pochodzi wyłącznie z bazy (uuid + rozszerzenie), basename dla pewności
    return os.path.join(ATTACHMENTS_DIR, os.path.basename(stored_name))

def _remove_attachment_file(stored_name: str):
    try:
        os.unlink(_attachment_path(stored_name))
    except FileNotFoundError:
        pass

def _has_valid_signature(path: str, ext: str) -> bool:
    signature = ATTACHMENT_TYPES[ext][1]
    with open(path, "rb") as f:
        if f.read(len(signature)) != signature:
            return False
    if ext == ".docx":
        try:
            with zipfile.ZipFile(path) as z:
                return "word/document.xml" in z.namelist()
        except zipfile.BadZipFile:
            return False
    return True

def _parse_optional_id(value: Optional[str], field: str) -> Optional[int]:
    if value is None or value.strip() == "":
        return None
    try:
        return int(value)
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Niepoprawne pole {field}")

@app.get("/api/attachments")
async def get_attachments(project_id: int = Query(...), pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                f"SELECT {ATTACHMENT_COLUMNS} FROM attachments "
                "WHERE project_id = %s ORDER BY created_at DESC, id DESC",
                (project_id,),
            )
            return await cur.fetchall()

@app.post("/api/attachments")
async def create_attachment(
    project_id:     int           = Form(...),
    description:    str           = Form(...),
    category:       str           = Form("other"),
    member_id:      Optional[str] = Form(None),   # puste → „dla wszystkich”
    uploaded_by_id: Optional[str] = Form(None),
    file:           UploadFile    = File(...),
    pool=Depends(get_db_pool),
):
    description = description.strip()
    if not description:
        raise HTTPException(status_code=422, detail="Opis jest wymagany")
    if len(description) > 255:
        raise HTTPException(status_code=422, detail="Opis może mieć najwyżej 255 znaków")
    if category not in ATTACHMENT_CATEGORIES:
        raise HTTPException(status_code=422, detail="Nieznana kategoria")
    member   = _parse_optional_id(member_id, "member_id")
    uploader = _parse_optional_id(uploaded_by_id, "uploaded_by_id")

    original_name = os.path.basename((file.filename or "").replace("\\", "/")).strip()[:255]
    ext = os.path.splitext(original_name)[1].lower()
    if ext not in ATTACHMENT_TYPES:
        raise HTTPException(status_code=415, detail="Dozwolone pliki: PDF, DOC, DOCX, JPG, PNG")

    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute("SELECT 1 FROM projects WHERE id = %s", (project_id,))
            if not await cur.fetchone():
                raise HTTPException(status_code=404, detail="Projekt nie istnieje")
            for mid in {m for m in (member, uploader) if m is not None}:
                await cur.execute(
                    "SELECT 1 FROM members WHERE id = %s AND project_id = %s", (mid, project_id)
                )
                if not await cur.fetchone():
                    raise HTTPException(status_code=422, detail="Uczestnik nie należy do tej wyprawy")

    # Zapis strumieniowy do pliku tymczasowego; przerwanie po przekroczeniu limitu
    stored_name = uuid.uuid4().hex + (".jpg" if ext == ".jpeg" else ext)
    final_path  = _attachment_path(stored_name)
    tmp_path    = final_path + ".part"
    size = 0
    try:
        with open(tmp_path, "wb") as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_ATTACHMENT_BYTES:
                    raise HTTPException(status_code=413, detail="Plik jest za duży (limit 10 MB)")
                out.write(chunk)
        if size == 0:
            raise HTTPException(status_code=422, detail="Plik jest pusty")
        if not _has_valid_signature(tmp_path, ext):
            raise HTTPException(status_code=415, detail="Zawartość pliku nie pasuje do jego typu")
        os.replace(tmp_path, final_path)
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)

    mime_type = ATTACHMENT_TYPES[ext][0]
    try:
        async with pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                await cur.execute(
                    "INSERT INTO attachments (project_id, member_id, uploaded_by_id, category, "
                    "description, original_name, stored_name, mime_type, size_bytes) "
                    "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                    (project_id, member, uploader, category, description,
                     original_name, stored_name, mime_type, size),
                )
                await cur.execute(
                    f"SELECT {ATTACHMENT_COLUMNS} FROM attachments WHERE id = %s",
                    (cur.lastrowid,),
                )
                return await cur.fetchone()
    except Exception:
        _remove_attachment_file(stored_name)
        raise

@app.get("/api/attachments/{attachment_id}/file")
async def get_attachment_file(attachment_id: int, download: bool = False, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                "SELECT original_name, stored_name, mime_type FROM attachments WHERE id = %s",
                (attachment_id,),
            )
            row = await cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Załącznik nie istnieje")
    path = _attachment_path(row["stored_name"])
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Brak pliku na dysku")
    inline = not download and row["mime_type"] in INLINE_MIME_TYPES
    return FileResponse(
        path,
        media_type=row["mime_type"],
        filename=row["original_name"],
        content_disposition_type="inline" if inline else "attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )

@app.delete("/api/attachments/{attachment_id}")
async def delete_attachment(attachment_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                "SELECT stored_name FROM attachments WHERE id = %s", (attachment_id,)
            )
            row = await cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Załącznik nie istnieje")
            await cur.execute("DELETE FROM attachments WHERE id = %s", (attachment_id,))
    _remove_attachment_file(row[0])
    return {"status": "success"}

# ── TRASY (GPX) ───────────────────────────────────────────────────────

ROUTE_COLUMNS = (
    "id, project_id, parent_id, created_by_id, kind, name, description, change_note, "
    "day_number, avg_speed_kmh, "
    "original_name, size_bytes, distance_m, ascent_m, descent_m, min_ele_m, max_ele_m, "
    "max_grade_pct, point_count, profile_preview, selected_at, created_at, "
    # głosy i liczba komentarzy — podzapytania, żeby lista ładowała się jednym zapytaniem
    "(SELECT GROUP_CONCAT(v.member_id) FROM route_votes v WHERE v.route_id = routes.id) AS vote_ids, "
    "(SELECT COUNT(*) FROM route_comments c WHERE c.route_id = routes.id) AS comment_count"
)

class RoutePatch(BaseModel):
    name:          Optional[str]   = None
    description:   Optional[str]   = None
    change_note:   Optional[str]   = None
    kind:          Optional[str]   = None
    day_number:    Optional[int]   = None
    avg_speed_kmh: Optional[float] = None

def _route_path(stored_name: str) -> str:
    return os.path.join(ROUTES_DIR, os.path.basename(stored_name))

def _remove_route_file(stored_name: str):
    try:
        os.unlink(_route_path(stored_name))
    except FileNotFoundError:
        pass

def _norm_route(row: dict) -> dict:
    preview = row.get("profile_preview")
    votes = row.pop("vote_ids", None)
    return {
        **row,
        "profile_preview": json.loads(preview) if preview else None,
        "vote_member_ids": sorted(int(x) for x in votes.split(",")) if votes else [],
    }

def _check_route_fields(name=None, description=None, kind=None, day_number=None, avg_speed_kmh=None):
    """Walidacja wspólna dla POST i PATCH; zwraca oczyszczone nazwę i opis."""
    if name is not None:
        name = name.strip()
        if not name:
            raise HTTPException(status_code=422, detail="Nazwa trasy jest wymagana")
        if len(name) > 120:
            raise HTTPException(status_code=422, detail="Nazwa może mieć najwyżej 120 znaków")
    if description is not None:
        description = description.strip()
        if len(description) > 2000:
            raise HTTPException(status_code=422, detail="Opis może mieć najwyżej 2000 znaków")
    if kind is not None and kind not in ROUTE_KINDS:
        raise HTTPException(status_code=422, detail="Nieznany rodzaj trasy")
    if day_number is not None and not 1 <= day_number <= 30:
        raise HTTPException(status_code=422, detail="Dzień musi być liczbą od 1 do 30")
    if avg_speed_kmh is not None and not 3 <= avg_speed_kmh <= 60:
        raise HTTPException(status_code=422, detail="Średnia prędkość musi mieć od 3 do 60 km/h")
    return name, description

def _check_change_note(note: Optional[str], required: bool) -> Optional[str]:
    note = (note or "").strip()
    if required and not note:
        raise HTTPException(status_code=422, detail="Opisz, co zmieniasz w trasie")
    if len(note) > 500:
        raise HTTPException(status_code=422, detail="Opis zmian może mieć najwyżej 500 znaków")
    return note

@lru_cache(maxsize=16)
def _route_track(stored_name: str, mtime: float) -> dict:
    # Pliki tras są niezmienne (nowa wersja = nowy plik); mtime w kluczu na wypadek
    # nadpisania pliku (np. dane testowe), żeby nie podać starego wyniku
    result = gpx.analyze(gpx.read_points(_route_path(stored_name)))
    return {"line": result["line"], "profile": result["profile"]}

@app.get("/api/routes")
async def get_routes(project_id: int = Query(...), pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                f"SELECT {ROUTE_COLUMNS} FROM routes "
                "WHERE project_id = %s ORDER BY created_at DESC, id DESC",
                (project_id,),
            )
            return [_norm_route(r) for r in await cur.fetchall()]

@app.post("/api/routes")
async def create_route(
    project_id:    int           = Form(...),
    name:          str           = Form(...),
    kind:          str           = Form("hike"),
    description:   str           = Form(""),
    day_number:    Optional[str] = Form(None),   # puste → trasa bez dnia
    avg_speed_kmh: Optional[str] = Form(None),
    created_by_id: Optional[str] = Form(None),
    parent_id:     Optional[str] = Form(None),   # wersja: trasa, którą zmieniamy
    change_note:   str           = Form(""),
    file:          UploadFile    = File(...),
    pool=Depends(get_db_pool),
):
    day    = _parse_optional_id(day_number, "day_number")
    author = _parse_optional_id(created_by_id, "created_by_id")
    parent = _parse_optional_id(parent_id, "parent_id")
    change_note = _check_change_note(change_note, parent is not None)
    try:
        speed = float(avg_speed_kmh.replace(",", ".")) if avg_speed_kmh and avg_speed_kmh.strip() else None
    except ValueError:
        raise HTTPException(status_code=422, detail="Niepoprawna średnia prędkość")
    name, description = _check_route_fields(name, description, kind, day, speed)

    original_name = os.path.basename((file.filename or "").replace("\\", "/")).strip()[:255]
    if os.path.splitext(original_name)[1].lower() != ".gpx":
        raise HTTPException(status_code=415, detail="Dozwolone są tylko pliki GPX")

    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute("SELECT 1 FROM projects WHERE id = %s", (project_id,))
            if not await cur.fetchone():
                raise HTTPException(status_code=404, detail="Projekt nie istnieje")
            if author is not None:
                await cur.execute(
                    "SELECT 1 FROM members WHERE id = %s AND project_id = %s", (author, project_id)
                )
                if not await cur.fetchone():
                    raise HTTPException(status_code=422, detail="Uczestnik nie należy do tej wyprawy")
            if parent is not None:
                # Wersje są płaskie: zawsze podpięte pod trasę główną, z jej rodzajem i dniem
                await cur.execute(
                    "SELECT COALESCE(parent_id, id) FROM routes WHERE id = %s AND project_id = %s",
                    (parent, project_id),
                )
                row = await cur.fetchone()
                if not row:
                    raise HTTPException(status_code=404, detail="Trasa, którą zmieniasz, nie istnieje")
                await cur.execute(
                    "SELECT kind, day_number, avg_speed_kmh FROM routes WHERE id = %s", (row[0],)
                )
                parent = row[0]
                kind, day, root_speed = await cur.fetchone()
                if speed is None and root_speed is not None:
                    speed = float(root_speed)

    stored_name = uuid.uuid4().hex + ".gpx"
    final_path  = _route_path(stored_name)
    tmp_path    = final_path + ".part"
    size = 0
    try:
        with open(tmp_path, "wb") as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_ROUTE_BYTES:
                    raise HTTPException(status_code=413, detail="Plik jest za duży (limit 5 MB)")
                out.write(chunk)
        if size == 0:
            raise HTTPException(status_code=422, detail="Plik jest pusty")
        try:
            result = await asyncio.to_thread(lambda: gpx.analyze(gpx.read_points(tmp_path)))
        except gpx.GpxError as e:
            raise HTTPException(status_code=415, detail=str(e))
        os.replace(tmp_path, final_path)
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)

    st = result["stats"]
    try:
        async with pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                await cur.execute(
                    "INSERT INTO routes (project_id, parent_id, created_by_id, kind, name, description, "
                    "change_note, day_number, avg_speed_kmh, original_name, stored_name, size_bytes, "
                    "distance_m, ascent_m, descent_m, min_ele_m, max_ele_m, max_grade_pct, "
                    "point_count, profile_preview) "
                    "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                    (project_id, parent, author, kind, name, description or None,
                     change_note or None, day, speed,
                     original_name, stored_name, size,
                     st["distance_m"], st["ascent_m"], st["descent_m"], st["min_ele_m"],
                     st["max_ele_m"], st["max_grade_pct"], st["point_count"],
                     json.dumps(st["profile_preview"]) if st["profile_preview"] else None),
                )
                await cur.execute(
                    f"SELECT {ROUTE_COLUMNS} FROM routes WHERE id = %s", (cur.lastrowid,)
                )
                return _norm_route(await cur.fetchone())
    except Exception:
        _remove_route_file(stored_name)
        raise

async def _route_file_row(route_id: int, pool) -> dict:
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                "SELECT original_name, stored_name FROM routes WHERE id = %s", (route_id,)
            )
            row = await cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Trasa nie istnieje")
    if not os.path.isfile(_route_path(row["stored_name"])):
        raise HTTPException(status_code=404, detail="Brak pliku na dysku")
    return row

@app.get("/api/routes/{route_id}/track")
async def get_route_track(route_id: int, pool=Depends(get_db_pool)):
    row = await _route_file_row(route_id, pool)
    try:
        mtime = os.path.getmtime(_route_path(row["stored_name"]))
        return await asyncio.to_thread(_route_track, row["stored_name"], mtime)
    except gpx.GpxError as e:
        raise HTTPException(status_code=422, detail=str(e))

@app.get("/api/routes/{route_id}/gpx")
async def get_route_gpx(route_id: int, pool=Depends(get_db_pool)):
    row = await _route_file_row(route_id, pool)
    return FileResponse(
        _route_path(row["stored_name"]),
        media_type="application/gpx+xml",
        filename=row["original_name"],
        content_disposition_type="attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )

@app.patch("/api/routes/{route_id}")
async def patch_route(route_id: int, patch: RoutePatch, pool=Depends(get_db_pool)):
    data = patch.model_dump(exclude_unset=True)
    if not data:
        raise HTTPException(status_code=400, detail="Brak danych do aktualizacji")
    if data.get("name", "") is None or data.get("kind", "") is None:
        raise HTTPException(status_code=422, detail="Nazwa i rodzaj trasy są wymagane")
    name, description = _check_route_fields(
        data.get("name"), data.get("description"), data.get("kind"),
        data.get("day_number"), data.get("avg_speed_kmh"),
    )
    if "name" in data:
        data["name"] = name
    if "description" in data:
        data["description"] = description or None
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute("SELECT parent_id, day_number FROM routes WHERE id = %s", (route_id,))
            current = await cur.fetchone()
            if not current:
                raise HTTPException(status_code=404, detail="Trasa nie istnieje")
            is_version = current["parent_id"] is not None
            if "change_note" in data:
                data["change_note"] = _check_change_note(data["change_note"], is_version) or None
            # Rodzaj i dzień należą do trasy głównej — wersje dziedziczą je przy każdej zmianie
            shared = {k: data[k] for k in ("kind", "day_number") if k in data}
            if is_version and shared:
                raise HTTPException(status_code=422, detail="Rodzaj i dzień zmienia się w trasie głównej")
            set_clause = ", ".join(f"{k}=%s" for k in data)
            await cur.execute(
                f"UPDATE routes SET {set_clause} WHERE id=%s", (*data.values(), route_id)
            )
            if shared:
                await cur.execute(
                    f"UPDATE routes SET {', '.join(f'{k}=%s' for k in shared)} WHERE parent_id=%s",
                    (*shared.values(), route_id),
                )
            # Przeniesienie na inny dzień zdejmuje wybór (w nowym dniu może już być wybrany wariant)
            if "day_number" in shared and shared["day_number"] != current["day_number"]:
                await cur.execute(
                    "UPDATE routes SET selected_at = NULL WHERE id = %s OR parent_id = %s",
                    (route_id, route_id),
                )
            await cur.execute(f"SELECT {ROUTE_COLUMNS} FROM routes WHERE id = %s", (route_id,))
            row = await cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Trasa nie istnieje")
            return _norm_route(row)

@app.delete("/api/routes/{route_id}")
async def delete_route(route_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute("SELECT stored_name FROM routes WHERE id = %s", (route_id,))
            row = await cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Trasa nie istnieje")
            await cur.execute("SELECT COUNT(*) FROM routes WHERE parent_id = %s", (route_id,))
            if (await cur.fetchone())[0] > 0:
                raise HTTPException(status_code=409, detail="Trasa ma wersje — najpierw usuń wersje")
            await cur.execute("DELETE FROM routes WHERE id = %s", (route_id,))
    _remove_route_file(row[0])
    return {"status": "success"}

# ── TRASY: GŁOSY, KOMENTARZE, WYBÓR ───────────────────────────────────

class RouteVote(BaseModel):
    member_id: int

class RouteCommentCreate(BaseModel):
    member_id: int
    body:      str

class RouteSelect(BaseModel):
    selected: bool

COMMENT_COLUMNS = "id, route_id, member_id, body, created_at"

async def _route_project(cur, route_id: int) -> int:
    await cur.execute("SELECT project_id FROM routes WHERE id = %s", (route_id,))
    row = await cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Trasa nie istnieje")
    return row[0]

async def _check_member(cur, member_id: int, project_id: int):
    await cur.execute(
        "SELECT 1 FROM members WHERE id = %s AND project_id = %s", (member_id, project_id)
    )
    if not await cur.fetchone():
        raise HTTPException(status_code=422, detail="Uczestnik nie należy do tej wyprawy")

async def _route_row(cur, route_id: int) -> dict:
    await cur.execute(f"SELECT {ROUTE_COLUMNS} FROM routes WHERE id = %s", (route_id,))
    return _norm_route(await cur.fetchone())

@app.put("/api/routes/{route_id}/votes/{member_id}")
async def add_route_vote(route_id: int, member_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await _check_member(cur, member_id, await _route_project(cur, route_id))
            await cur.execute(
                "INSERT IGNORE INTO route_votes (route_id, member_id) VALUES (%s, %s)",
                (route_id, member_id),
            )
        async with conn.cursor(aiomysql.DictCursor) as cur:
            return await _route_row(cur, route_id)

@app.delete("/api/routes/{route_id}/votes/{member_id}")
async def delete_route_vote(route_id: int, member_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await _route_project(cur, route_id)
            await cur.execute(
                "DELETE FROM route_votes WHERE route_id = %s AND member_id = %s", (route_id, member_id)
            )
        async with conn.cursor(aiomysql.DictCursor) as cur:
            return await _route_row(cur, route_id)

@app.get("/api/routes/{route_id}/comments")
async def get_route_comments(route_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                f"SELECT {COMMENT_COLUMNS} FROM route_comments WHERE route_id = %s "
                "ORDER BY created_at, id", (route_id,),
            )
            return await cur.fetchall()

@app.post("/api/routes/{route_id}/comments")
async def create_route_comment(route_id: int, comment: RouteCommentCreate, pool=Depends(get_db_pool)):
    body = comment.body.strip()
    if not body:
        raise HTTPException(status_code=422, detail="Komentarz nie może być pusty")
    if len(body) > 2000:
        raise HTTPException(status_code=422, detail="Komentarz może mieć najwyżej 2000 znaków")
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await _check_member(cur, comment.member_id, await _route_project(cur, route_id))
            await cur.execute(
                "INSERT INTO route_comments (route_id, member_id, body) VALUES (%s, %s, %s)",
                (route_id, comment.member_id, body),
            )
            comment_id = cur.lastrowid
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                f"SELECT {COMMENT_COLUMNS} FROM route_comments WHERE id = %s", (comment_id,)
            )
            return await cur.fetchone()

@app.delete("/api/route_comments/{comment_id}")
async def delete_route_comment(comment_id: int, pool=Depends(get_db_pool)):
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute("DELETE FROM route_comments WHERE id = %s", (comment_id,))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Komentarz nie istnieje")
            return {"status": "success"}

@app.post("/api/routes/{route_id}/select")
async def select_route(route_id: int, body: RouteSelect, pool=Depends(get_db_pool)):
    """Oznacza wariant jako wybrany — jeden na dzień/etap w projekcie (bez dnia: jeden wspólny).
    Zwraca całą listę tras projektu, bo wybór zdejmuje oznaczenie z innego wariantu."""
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                "SELECT project_id, day_number FROM routes WHERE id = %s", (route_id,)
            )
            route = await cur.fetchone()
            if not route:
                raise HTTPException(status_code=404, detail="Trasa nie istnieje")
            await conn.begin()
            try:
                if body.selected:
                    await cur.execute(
                        "UPDATE routes SET selected_at = NULL "
                        "WHERE project_id = %s AND day_number <=> %s",
                        (route["project_id"], route["day_number"]),
                    )
                await cur.execute(
                    "UPDATE routes SET selected_at = " + ("CURRENT_TIMESTAMP" if body.selected else "NULL")
                    + " WHERE id = %s", (route_id,),
                )
                await conn.commit()
            except Exception:
                await conn.rollback()
                raise
    return await get_routes(project_id=route["project_id"], pool=pool)
