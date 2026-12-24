-- Tworzenie bazy danych
CREATE DATABASE IF NOT EXISTS lapland CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE lapland;

-- 1. PROJEKTY
CREATE TABLE IF NOT EXISTS projects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO projects (id, name, description)
VALUES (1, 'Laponia 2026', 'Główna wyprawa zimowa na północ')
ON DUPLICATE KEY UPDATE id=id;

-- 2. UCZESTNICY
CREATE TABLE IF NOT EXISTS members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    project_id INT NOT NULL DEFAULT 1,
    CONSTRAINT fk_members_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. WYDATKI (rozszerzone)
CREATE TABLE IF NOT EXISTS expenses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL DEFAULT '',
    description VARCHAR(255) NOT NULL DEFAULT '',
    amount DECIMAL(10,2) NOT NULL,
    paid_by_id INT NOT NULL,
    project_id INT NOT NULL DEFAULT 1,
    split_ids TEXT DEFAULT NULL,          -- CSV: "1,2,3"
    currency VARCHAR(8) NOT NULL DEFAULT 'PLN',
    original_amount DECIMAL(10,2) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT NULL,
    CONSTRAINT fk_expenses_paid_by FOREIGN KEY (paid_by_id) REFERENCES members(id) ON DELETE CASCADE,
    CONSTRAINT fk_expenses_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. EKWIPUNEK OSOBISTY
CREATE TABLE IF NOT EXISTS gear_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'other',
    weight_g INT NOT NULL DEFAULT 0,
    packed BOOLEAN NOT NULL DEFAULT FALSE,
    member_id INT NOT NULL,
    project_id INT NOT NULL DEFAULT 1,
    CONSTRAINT fk_gear_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
    CONSTRAINT fk_gear_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. EKWIPUNEK WSPÓLNY
CREATE TABLE IF NOT EXISTS shared_gear (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    weight_g INT NOT NULL DEFAULT 0,
    assigned_member_id INT DEFAULT NULL,
    packed BOOLEAN NOT NULL DEFAULT FALSE,
    project_id INT NOT NULL DEFAULT 1,
    CONSTRAINT fk_shared_gear_member FOREIGN KEY (assigned_member_id) REFERENCES members(id) ON DELETE SET NULL,
    CONSTRAINT fk_shared_gear_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. ZAŁĄCZNIKI (metadane; pliki w wolumenie attachments_data)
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

-- 7. TRASY (propozycje z plików GPX; pliki w attachments_data/routes/)
CREATE TABLE IF NOT EXISTS routes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    parent_id INT DEFAULT NULL,           -- wersja: trasa główna, NULL = trasa główna
    created_by_id INT DEFAULT NULL,       -- kto zaproponował (uczestnik)
    kind VARCHAR(8) NOT NULL DEFAULT 'hike',         -- hike / bike
    name VARCHAR(120) NOT NULL,
    description TEXT DEFAULT NULL,
    change_note VARCHAR(500) DEFAULT NULL,           -- wersja: co zmieniono względem trasy głównej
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
    selected_at TIMESTAMP NULL DEFAULT NULL,         -- wybrany wariant (jeden na dzień/etap w projekcie)
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_routes_project (project_id),
    INDEX idx_routes_parent (parent_id),
    CONSTRAINT fk_routes_project FOREIGN KEY (project_id)    REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_routes_parent  FOREIGN KEY (parent_id)     REFERENCES routes(id)   ON DELETE CASCADE,
    CONSTRAINT fk_routes_author  FOREIGN KEY (created_by_id) REFERENCES members(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. GŁOSY I KOMENTARZE DO TRAS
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

-- Przykładowe dane
INSERT INTO members (id, name, project_id) VALUES
(1, 'Ania', 1),
(2, 'Bartek', 1)
ON DUPLICATE KEY UPDATE id=id;
