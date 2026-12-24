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
