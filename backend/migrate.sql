-- ══════════════════════════════════════════════════════════
--  MIGRACJA — bezpieczna, nie niszczy danych
--  Uruchom JEDEN RAZ na istniejącej bazie.
-- ══════════════════════════════════════════════════════════

USE lapland;

-- Data dodania wydatku; istniejące wydatki pozostają bez znanej daty
ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NULL DEFAULT NULL;

-- Dodaj weight_g do gear_items jeśli nie istnieje
ALTER TABLE gear_items
  MODIFY COLUMN weight_g INT NOT NULL DEFAULT 0;

-- Dodaj weight_g do shared_gear jeśli nie istnieje
ALTER TABLE shared_gear
  MODIFY COLUMN weight_g INT NOT NULL DEFAULT 0;

-- Upewnij się, że NULL-e są zastąpione zerami (na wypadek starych danych)
UPDATE gear_items  SET weight_g = 0 WHERE weight_g IS NULL;
UPDATE shared_gear SET weight_g = 0 WHERE weight_g IS NULL;

-- Załączniki: metadane plików (same pliki w wolumenie attachments_data)
CREATE TABLE IF NOT EXISTS attachments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    member_id INT DEFAULT NULL,           -- NULL = „dla wszystkich”
    uploaded_by_id INT DEFAULT NULL,      -- kto dodał (uczestnik)
    category VARCHAR(16) NOT NULL DEFAULT 'other',   -- ticket / booking / other
    description VARCHAR(255) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(64) NOT NULL UNIQUE,         -- nazwa na dysku: uuid + rozszerzenie
    mime_type VARCHAR(100) NOT NULL,
    size_bytes INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_attachments_project (project_id),
    CONSTRAINT fk_attachments_project  FOREIGN KEY (project_id)     REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_attachments_member   FOREIGN KEY (member_id)      REFERENCES members(id)  ON DELETE CASCADE,
    CONSTRAINT fk_attachments_uploader FOREIGN KEY (uploaded_by_id) REFERENCES members(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Trasy: propozycje tras z plików GPX (pliki w attachments_data/routes/)
CREATE TABLE IF NOT EXISTS routes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    created_by_id INT DEFAULT NULL,       -- kto zaproponował (uczestnik)
    kind VARCHAR(8) NOT NULL DEFAULT 'hike',         -- hike / bike
    name VARCHAR(120) NOT NULL,
    description TEXT DEFAULT NULL,
    day_number TINYINT UNSIGNED DEFAULT NULL,        -- dzień/etap wyprawy, NULL = bez dnia
    avg_speed_kmh DECIMAL(4,1) DEFAULT NULL,         -- rower: do szacowania czasu
    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(64) NOT NULL UNIQUE,         -- plik w attachments_data/routes/
    size_bytes INT NOT NULL,
    -- statystyki policzone z GPX przy wgraniu (wysokość wygładzona)
    distance_m INT NOT NULL,
    ascent_m INT DEFAULT NULL,                       -- NULL = brak wysokości w pliku
    descent_m INT DEFAULT NULL,
    min_ele_m INT DEFAULT NULL,
    max_ele_m INT DEFAULT NULL,
    max_grade_pct DECIMAL(4,1) DEFAULT NULL,
    point_count INT NOT NULL,
    profile_preview TEXT DEFAULT NULL,               -- JSON: ~60 wysokości do miniatury
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_routes_project (project_id),
    CONSTRAINT fk_routes_project FOREIGN KEY (project_id)    REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_routes_author  FOREIGN KEY (created_by_id) REFERENCES members(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Trasy (etap 2): wersje — zmieniony wariant podpięty pod trasę główną
ALTER TABLE routes
  ADD COLUMN IF NOT EXISTS parent_id INT DEFAULT NULL AFTER project_id,
  ADD COLUMN IF NOT EXISTS change_note VARCHAR(500) DEFAULT NULL AFTER description,
  ADD INDEX IF NOT EXISTS idx_routes_parent (parent_id),
  ADD CONSTRAINT fk_routes_parent FOREIGN KEY IF NOT EXISTS (parent_id) REFERENCES routes(id) ON DELETE CASCADE;

-- Trasy (etap 3): wybrany wariant (jeden na dzień/etap), głosy +1, komentarze
ALTER TABLE routes
  ADD COLUMN IF NOT EXISTS selected_at TIMESTAMP NULL DEFAULT NULL AFTER profile_preview;

CREATE TABLE IF NOT EXISTS route_votes (
    route_id INT NOT NULL,
    member_id INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (route_id, member_id),                -- jeden głos uczestnika na wariant
    CONSTRAINT fk_route_votes_route  FOREIGN KEY (route_id)  REFERENCES routes(id)  ON DELETE CASCADE,
    CONSTRAINT fk_route_votes_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS route_comments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    route_id INT NOT NULL,
    member_id INT DEFAULT NULL,                       -- autor; NULL po usunięciu uczestnika
    body TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_route_comments_route (route_id),
    CONSTRAINT fk_route_comments_route  FOREIGN KEY (route_id)  REFERENCES routes(id)  ON DELETE CASCADE,
    CONSTRAINT fk_route_comments_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
