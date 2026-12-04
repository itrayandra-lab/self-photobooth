<?php
/**
 * Photo Booth PHP - Database Connection (Singleton)
 * MySQLi wrapper with automatic reconnection
 */

require_once __DIR__ . '/config.php';

class Database {
    private static ?mysqli $instance = null;
    private static bool $schemaInited = false;
    private static bool $unavailable = false;

    /**
     * Open MySQL with a short timeout. The public kiosk has JSON/filesystem
     * fallbacks, so an offline local DB must not freeze the welcome flow.
     */
    private static function connect(string $database = ''): mysqli {
        $db = mysqli_init();
        if (!$db) {
            throw new Exception('Unable to initialize MySQL client');
        }
        $db->options(MYSQLI_OPT_CONNECT_TIMEOUT, 1);
        @$db->real_connect(DB_HOST, DB_USER, DB_PASS, $database, intval(DB_PORT));
        return $db;
    }

    public static function getInstance(): mysqli {
        if (self::$unavailable) {
            throw new Exception('Database is unavailable for this request');
        }
        if (self::$instance === null) {
            // First, ensure the database exists.
            // On shared hosting (Hostinger etc.), the user typically doesn't have
            // CREATE DATABASE privilege. We try anyway, but swallow the error if
            // the DB already exists — we then verify by attempting to use it.
            $createError = null;
            try {
                $temp = self::connect();
                if (!$temp->connect_error) {
                    $temp->set_charset('utf8mb4');
                    @$temp->query("CREATE DATABASE IF NOT EXISTS `" . DB_NAME . "`
                        CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
                    $temp->close();
                } else {
                    $createError = $temp->connect_error;
                }
            } catch (Throwable $e) {
                $createError = $e->getMessage();
            }

            // Now connect to the actual database
            try {
                self::$instance = self::connect(DB_NAME);
            } catch (Throwable $e) {
                self::$unavailable = true;
                throw $e;
            }
            if (self::$instance->connect_error) {
                self::$unavailable = true;
                throw new Exception("Database connection failed: " . self::$instance->connect_error);
            }
            self::$instance->set_charset('utf8mb4');

            // Auto-init schema on first connection
            if (!self::$schemaInited) {
                self::$schemaInited = true;
                self::initSchema();
            }
        }

        return self::$instance;
    }

    /**
     * Check if database is available
     */
    public static function isAvailable(): bool {
        try {
            $db = self::connect();
            if ($db->connect_error) return false;
            $result = $db->select_db(DB_NAME);
            $db->close();
            return $result;
        } catch (Exception $e) {
            return false;
        }
    }

    /**
     * Ensure database and tables exist — call this early on app init
     */
    public static function ensureSchema(): bool {
        try {
            self::getInstance();
            return true;
        } catch (Exception $e) {
            return false;
        }
    }

    /**
     * Initialize the database schema
     */
    public static function initSchema(): bool {
        $db = self::getInstance();

        $sqlPhotos = "CREATE TABLE IF NOT EXISTS `photos` (
            `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            `image_url` VARCHAR(500) NOT NULL,
            `base_image_url` VARCHAR(500) DEFAULT NULL,
            `name` VARCHAR(255) NOT NULL DEFAULT '',
            `whatsapp_number` VARCHAR(50) NOT NULL,
            `frame_used` VARCHAR(100) NOT NULL DEFAULT 'frame_2',
            `download_code` VARCHAR(50) DEFAULT NULL,
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX `idx_created_at` (`created_at`),
            INDEX `idx_whatsapp` (`whatsapp_number`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

        $sqlPlus = "CREATE TABLE IF NOT EXISTS `plus` (
            `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            `title` VARCHAR(255) NOT NULL DEFAULT '',
            `content` TEXT DEFAULT NULL,
            `image_url` VARCHAR(500) DEFAULT NULL,
            `link_url` VARCHAR(500) DEFAULT NULL,
            `is_active` TINYINT(1) NOT NULL DEFAULT 1,
            `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY `uk_title` (`title`),
            INDEX `idx_is_active` (`is_active`),
            INDEX `idx_sort_order` (`sort_order`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

        $sqlFrames = "CREATE TABLE IF NOT EXISTS `frames` (
            `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            `frame_key` VARCHAR(100) NOT NULL,
            `frame_path` VARCHAR(500) NOT NULL,
            `label` VARCHAR(255) DEFAULT '',
            `is_active` TINYINT(1) NOT NULL DEFAULT 0,
            `is_default` TINYINT(1) NOT NULL DEFAULT 0,
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY `uk_frame_key` (`frame_key`),
            INDEX `idx_is_active` (`is_active`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

        $sqlAppearance = "CREATE TABLE IF NOT EXISTS `appearance` (
            `id` INT UNSIGNED PRIMARY KEY DEFAULT 1,
            `site_name` VARCHAR(255) NOT NULL DEFAULT 'Photo Booth',
            `primary_color` VARCHAR(7) NOT NULL DEFAULT '#1e3a5f',
            `primary_light` VARCHAR(7) NOT NULL DEFAULT '#60a5fa',
            `primary_dark` VARCHAR(7) NOT NULL DEFAULT '#0f2140',
            `accent_color` VARCHAR(7) NOT NULL DEFAULT '#2563eb',
            `accent_light` VARCHAR(7) NOT NULL DEFAULT '#93c5fd',
            `accent_dark` VARCHAR(7) NOT NULL DEFAULT '#1d4ed8',
            `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

        $sqlLogos = "CREATE TABLE IF NOT EXISTS `logos` (
            `id` INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
            `slot` VARCHAR(10) NOT NULL UNIQUE,
            `url` VARCHAR(500) NOT NULL DEFAULT '',
            `enabled` TINYINT(1) NOT NULL DEFAULT 1,
            `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX `idx_slot` (`slot`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

        $db->query($sqlPhotos);
        $db->query($sqlPlus);
        $db->query($sqlFrames);
        $db->query($sqlAppearance);
        $db->query($sqlLogos);
        return true;
    }
}
