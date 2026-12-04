-- =============================================
-- Photo Booth PHP - Schema for Existing Database
-- =============================================
-- USE THIS FILE if you already have a database and want to add the
-- tables this app needs WITHOUT creating a new database.
--
-- HOW TO USE (phpMyAdmin):
--   1. Open phpMyAdmin
--   2. SELECT YOUR EXISTING DATABASE (e.g. u237530081_photoboothDb)
--      in the left sidebar. Do NOT run from "SQL" tab without selecting
--      a database first.
--   3. Click "Import" tab
--   4. Choose this file (schema-existing-db.sql)
--   5. Click "Go"
--
-- HOW TO USE (MySQL CLI):
--   mysql -h HOST -u USER -p u237530081_photoboothDb < schema-existing-db.sql
--
-- All statements are idempotent — safe to re-run.
-- =============================================

-- =============================================
-- Table: photos
-- =============================================
CREATE TABLE IF NOT EXISTS photos (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    image_url VARCHAR(500) NOT NULL,
    base_image_url VARCHAR(500) DEFAULT NULL,
    name VARCHAR(255) NOT NULL DEFAULT '',
    whatsapp_number VARCHAR(50) NOT NULL,
    frame_used VARCHAR(100) NOT NULL DEFAULT 'frame_2',
    download_code VARCHAR(50) DEFAULT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_created_at (created_at),
    INDEX idx_whatsapp (whatsapp_number),
    INDEX idx_download_code (download_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: plus
-- =============================================
CREATE TABLE IF NOT EXISTS plus (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL DEFAULT '',
    content MEDIUMTEXT DEFAULT NULL,
    image_url VARCHAR(500) DEFAULT NULL,
    link_url VARCHAR(500) DEFAULT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    sort_order INT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_title (title),
    INDEX idx_is_active (is_active),
    INDEX idx_sort_order (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: frames
-- =============================================
CREATE TABLE IF NOT EXISTS frames (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    frame_key VARCHAR(100) NOT NULL,
    frame_path VARCHAR(500) NOT NULL,
    label VARCHAR(255) DEFAULT '',
    is_active TINYINT(1) NOT NULL DEFAULT 0,
    is_default TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_frame_key (frame_key),
    INDEX idx_is_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: appearance
-- =============================================
CREATE TABLE IF NOT EXISTS appearance (
    id INT UNSIGNED PRIMARY KEY DEFAULT 1,
    site_name VARCHAR(255) NOT NULL DEFAULT 'Photo Booth',
    primary_color VARCHAR(7) NOT NULL DEFAULT '#1e3a5f',
    primary_light VARCHAR(7) NOT NULL DEFAULT '#60a5fa',
    primary_dark VARCHAR(7) NOT NULL DEFAULT '#0f2140',
    accent_color VARCHAR(7) NOT NULL DEFAULT '#2563eb',
    accent_light VARCHAR(7) NOT NULL DEFAULT '#93c5fd',
    accent_dark VARCHAR(7) NOT NULL DEFAULT '#1d4ed8',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: logos
-- =============================================
CREATE TABLE IF NOT EXISTS logos (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    slot VARCHAR(10) NOT NULL,
    url VARCHAR(500) NOT NULL DEFAULT '',
    enabled TINYINT(1) NOT NULL DEFAULT 1,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_slot (slot),
    INDEX idx_slot (slot)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Default inserts (INSERT IGNORE = skip if conflict)
-- =============================================
INSERT IGNORE INTO appearance (id, site_name, primary_color, primary_light, primary_dark, accent_color, accent_light, accent_dark)
VALUES (1, 'Photo Booth', '#1e3a5f', '#60a5fa', '#0f2140', '#2563eb', '#93c5fd', '#1d4ed8');

INSERT IGNORE INTO logos (slot, url, enabled) VALUES
    ('logo1', '/assets/img/logo1.png', 1),
    ('logo2', '/assets/img/logo2.png', 1),
    ('logo3', '', 0),
    ('logo4', '', 0);

INSERT IGNORE INTO frames (frame_key, frame_path, label, is_active, is_default) VALUES
    ('frame_2', '/assets/frames/frame_2.png', 'Dermond', 1, 1);

-- =============================================
-- Verification queries (run manually after import)
-- =============================================
-- SHOW TABLES;
-- SELECT slot, url, enabled FROM logos;
-- SELECT * FROM frames;
