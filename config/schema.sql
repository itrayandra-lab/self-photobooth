-- =============================================
-- Photo Booth PHP - Complete MySQL Schema
-- Import via phpMyAdmin or MySQL CLI:
--   mysql -h HOST -u USER -p DB_NAME < config/schema.sql
-- Or via phpMyAdmin: select DB -> Import -> choose this file
-- =============================================

-- Create database (skip if you already created one in Hostinger panel)
-- IMPORTANT: Replace 'photobooth' with your actual database name
-- (e.g. 'u237530081_photoboothDb')
CREATE DATABASE IF NOT EXISTS photobooth
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE photobooth;

-- =============================================
-- Table: photos
-- Stores each photo strip submission
-- =============================================
CREATE TABLE IF NOT EXISTS photos (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    image_url VARCHAR(500) NOT NULL COMMENT 'URL path to final photo strip',
    base_image_url VARCHAR(500) DEFAULT NULL COMMENT 'URL path to base strip without frame',
    name VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'User submitted name',
    whatsapp_number VARCHAR(50) NOT NULL COMMENT 'User WhatsApp number',
    frame_used VARCHAR(100) NOT NULL DEFAULT 'frame_2' COMMENT 'Frame key used (e.g. frame_2, frame_old)',
    download_code VARCHAR(50) DEFAULT NULL COMMENT 'Unique code for QR download URL',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Submission timestamp',
    INDEX idx_created_at (created_at),
    INDEX idx_whatsapp (whatsapp_number),
    INDEX idx_download_code (download_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: plus
-- Stores dynamic content/settings as JSON blobs
-- Used for: system settings, additional content rows
-- =============================================
CREATE TABLE IF NOT EXISTS plus (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'Identifier (e.g. _system_settings, custom rows)',
    content MEDIUMTEXT DEFAULT NULL COMMENT 'JSON content',
    image_url VARCHAR(500) DEFAULT NULL COMMENT 'Optional image URL',
    link_url VARCHAR(500) DEFAULT NULL COMMENT 'Optional link URL',
    is_active TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Active flag',
    sort_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Display order',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_title (title),
    INDEX idx_is_active (is_active),
    INDEX idx_sort_order (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: frames
-- Photo booth frame templates
-- =============================================
CREATE TABLE IF NOT EXISTS frames (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    frame_key VARCHAR(100) NOT NULL COMMENT 'Unique key (e.g. frame_2)',
    frame_path VARCHAR(500) NOT NULL COMMENT 'URL path to PNG file',
    label VARCHAR(255) DEFAULT '' COMMENT 'Display label',
    is_active TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Currently active for new uploads',
    is_default TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Default frame',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_frame_key (frame_key),
    INDEX idx_is_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: appearance
-- Theme/appearance settings (site_name, colors)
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
-- Header logos (4 slots)
-- =============================================
CREATE TABLE IF NOT EXISTS logos (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    slot VARCHAR(10) NOT NULL COMMENT 'logo1 | logo2 | logo3 | logo4',
    url VARCHAR(500) NOT NULL DEFAULT '' COMMENT 'Path to logo file',
    enabled TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Show in header',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_slot (slot),
    INDEX idx_slot (slot)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Insert default appearance row (if not exists)
-- =============================================
INSERT IGNORE INTO appearance (id, site_name, primary_color, primary_light, primary_dark, accent_color, accent_light, accent_dark)
VALUES (1, 'Photo Booth', '#1e3a5f', '#60a5fa', '#0f2140', '#2563eb', '#93c5fd', '#1d4ed8');

-- =============================================
-- Insert default logos (slot 1 & 2 enabled, 3 & 4 disabled)
-- You can change enabled flag via admin panel after import
-- =============================================
INSERT IGNORE INTO logos (slot, url, enabled) VALUES
    ('logo1', '/assets/img/logo1.png', 1),
    ('logo2', '/assets/img/logo2.png', 1),
    ('logo3', '', 0),
    ('logo4', '', 0);

-- =============================================
-- Insert default frame (frame_2 must exist in public/assets/frames/)
-- =============================================
INSERT IGNORE INTO frames (frame_key, frame_path, label, is_active, is_default) VALUES
    ('frame_2', '/assets/frames/frame_2.png', 'Dermond', 1, 1);

-- =============================================
-- Insert default system settings row
-- Contains all the keys used by SettingsManager + admin UI
-- =============================================
INSERT INTO plus (title, content, is_active, sort_order)
VALUES (
    '_system_settings',
    JSON_OBJECT(
        'site_name', 'Photo Booth',
        'site_handles', JSON_OBJECT('instagram', '', 'tiktok', ''),
        'active_frame', 'frame_2',
        'primary_color', '#1e3a5f',
        'primary_light', '#60a5fa',
        'primary_dark', '#0f2140',
        'accent_color', '#2563eb',
        'accent_light', '#93c5fd',
        'accent_dark', '#1d4ed8',
        'logo1_url', '/assets/img/logo1.png',
        'logo2_url', '/assets/img/logo2.png',
        'logo3_url', '',
        'logo4_url', '',
        'logo1_enabled', true,
        'logo2_enabled', true,
        'logo3_enabled', false,
        'logo4_enabled', false
    ),
    1,
    0
) ON DUPLICATE KEY UPDATE content = VALUES(content);

-- =============================================
-- IMPORTANT: After import, also transfer files from local to server!
-- =============================================
-- The schema only creates DB structure. Files in these folders are
-- NOT transferred by git pull because they're gitignored:
--   - public/uploads/        (user photo strips)
--   - public/assets/frames/  (frame PNG files)
--   - public/assets/img/     (logo PNG files)
--
-- To copy files from local to server, run from LOCAL terminal:
--   rsync -avz public/uploads/    user@srv:/home/USER/photobooth/public/uploads/
--   rsync -avz public/assets/    user@srv:/home/USER/photobooth/public/assets/
--
-- Or via scp:
--   scp -r public/uploads/* user@srv:/home/USER/photobooth/public/uploads/
--   scp -r public/assets/* user@srv:/home/USER/photobooth/public/assets/

-- =============================================
-- Verification queries (run after import)
-- =============================================
-- SHOW TABLES;
-- SELECT COUNT(*) FROM photos;
-- SELECT * FROM logos;
-- SELECT slot, url, enabled FROM logos;
