<?php
/**
 * Photo Booth PHP - Storage Abstraction
 * Dual storage: MySQL (primary) + JSON (fallback)
 */

require_once __DIR__ . '/db.php';

class PhotoStore {
    private static ?bool $dbAvailable = null;

    /**
     * Check if database is available, and ensure schema is initialized
     */
    private static function isDbAvailable(): bool {
        if (self::$dbAvailable === null) {
            self::$dbAvailable = Database::isAvailable();
            if (self::$dbAvailable) {
                // Ensure tables exist
                Database::ensureSchema();
            }
        }
        return self::$dbAvailable;
    }

    /**
     * Try to bootstrap DB if it doesn't exist yet
     */
    private static function bootstrapDb(): bool {
        if (self::$dbAvailable !== true) {
            Database::ensureSchema();
            // Reset cached availability after schema creation
            self::$dbAvailable = null;
            self::$dbAvailable = Database::isAvailable();
        }
        return self::$dbAvailable === true;
    }

    /**
     * Get JSON storage file path
     */
    private static function getJsonPath(): string {
        $dir = DATA_DIR;
        if (!is_dir($dir)) {
            mkdir($dir, 0755, true);
        }
        return $dir . '/photos.json';
    }

    /**
     * Read all photos from JSON storage
     */
    private static function readJson(): array {
        $path = self::getJsonPath();
        if (!file_exists($path)) {
            return [];
        }
        $content = file_get_contents($path);
        if ($content === false || $content === '') {
            return [];
        }
        $data = json_decode($content, true);
        return is_array($data) ? $data : [];
    }

    /**
     * Write photos to JSON storage
     */
    private static function writeJson(array $photos): bool {
        $path = self::getJsonPath();
        $json = json_encode(array_values($photos), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        return file_put_contents($path, $json) !== false;
    }

    /**
     * Generate a unique download code for a photo
     */
    private static function generateDownloadCode(): string {
        return 'pb_' . substr(md5(uniqid('', true)), 0, 8);
    }

    /**
     * Create a new photo record
     */
    public static function create(array $data): array {
        $id = '';
        $createdAt = date('Y-m-d H:i:s');
        $downloadCode = self::generateDownloadCode();

        // Try to bootstrap DB if it doesn't exist yet
        if (self::bootstrapDb()) {
            try {
                $db = Database::getInstance();
                $stmt = $db->prepare(
                    "INSERT INTO photos (image_url, base_image_url, name, whatsapp_number, frame_used, download_code, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?)"
                );
                $stmt->bind_param(
                    'sssssss',
                    $data['imageUrl'],
                    $data['baseImageUrl'],
                    $data['name'],
                    $data['whatsappNumber'],
                    $data['frameUsed'],
                    $downloadCode,
                    $createdAt
                );
                $stmt->execute();
                $id = 'db:' . $stmt->insert_id;
                $dbId = $stmt->insert_id;
                $stmt->close();

                return [
                    'id' => $id,
                    'dbId' => $dbId,
                    'imageUrl' => $data['imageUrl'],
                    'baseImageUrl' => $data['baseImageUrl'] ?? null,
                    'name' => $data['name'],
                    'whatsappNumber' => $data['whatsappNumber'],
                    'frameUsed' => $data['frameUsed'],
                    'downloadCode' => $downloadCode,
                    'createdAt' => $createdAt,
                    'storage' => 'db',
                ];
            } catch (Exception $e) {
                // Fall through to JSON
            }
        }

        // JSON fallback
        $photos = self::readJson();
        $localId = 'local:' . uniqid();
        $newPhoto = [
            'id' => $localId,
            'imageUrl' => $data['imageUrl'],
            'baseImageUrl' => $data['baseImageUrl'] ?? null,
            'name' => $data['name'],
            'whatsappNumber' => $data['whatsappNumber'],
            'frameUsed' => $data['frameUsed'],
            'downloadCode' => $downloadCode,
            'createdAt' => $createdAt,
        ];
        $photos[] = $newPhoto;
        self::writeJson($photos);

        return array_merge($newPhoto, ['storage' => 'json']);
    }

    /**
     * Get all photos
     */
    public static function getAll(): array {
        if (self::bootstrapDb()) {
            try {
                $db = Database::getInstance();
                $result = $db->query("SELECT * FROM photos ORDER BY created_at DESC");
                if ($result) {
                    $photos = [];
                    while ($row = $result->fetch_assoc()) {
                        $photos[] = [
                            'id' => 'db:' . $row['id'],
                            'dbId' => (int)$row['id'],
                            'imageUrl' => $row['image_url'],
                            'baseImageUrl' => $row['base_image_url'],
                            'name' => $row['name'],
                            'whatsappNumber' => $row['whatsapp_number'],
                            'frameUsed' => $row['frame_used'],
                            'downloadCode' => $row['download_code'] ?? null,
                            'createdAt' => $row['created_at'],
                            'storage' => 'db',
                        ];
                    }
                    $result->free();
                    return $photos;
                }
            } catch (Exception $e) {
                // Fall through to JSON
            }
        }

        // JSON fallback
        $photos = self::readJson();
        return array_map(function ($p) {
            $p['storage'] = 'json';
            return $p;
        }, $photos);
    }

    /**
     * Get a single photo by ID
     */
    public static function get(string $id): ?array {
        $type = '';
        $numericId = 0;

        if (strpos($id, 'db:') === 0) {
            $type = 'db';
            $numericId = intval(substr($id, 3));
        } elseif (strpos($id, 'local:') === 0) {
            $type = 'json';
            $numericId = substr($id, 6);
        } else {
            // Try as numeric ID (backward compat)
            $type = 'db';
            $numericId = intval($id);
        }

        if ($type === 'db' && self::isDbAvailable()) {
            try {
                $db = Database::getInstance();
                $stmt = $db->prepare("SELECT * FROM photos WHERE id = ?");
                $stmt->bind_param('i', $numericId);
                $stmt->execute();
                $result = $stmt->get_result();
                $row = $result->fetch_assoc();
                $stmt->close();

                if ($row) {
                    return [
                        'id' => 'db:' . $row['id'],
                        'dbId' => (int)$row['id'],
                        'imageUrl' => $row['image_url'],
                        'baseImageUrl' => $row['base_image_url'],
                        'name' => $row['name'],
                        'whatsappNumber' => $row['whatsapp_number'],
                        'frameUsed' => $row['frame_used'],
                        'downloadCode' => $row['download_code'] ?? null,
                        'createdAt' => $row['created_at'],
                        'storage' => 'db',
                    ];
                }
            } catch (Exception $e) {
                // Fall through
            }
        }

        // JSON fallback
        $photos = self::readJson();
        foreach ($photos as $p) {
            if ($p['id'] === $id) {
                $p['storage'] = 'json';
                return $p;
            }
        }

        return null;
    }

    /**
     * Get a photo by download code (for QR scan download page)
     */
    public static function getByCode(string $code): ?array {
        if (self::isDbAvailable()) {
            try {
                $db = Database::getInstance();
                $stmt = $db->prepare("SELECT * FROM photos WHERE download_code = ?");
                $stmt->bind_param('s', $code);
                $stmt->execute();
                $result = $stmt->get_result();
                $row = $result->fetch_assoc();
                $stmt->close();

                if ($row) {
                    return [
                        'id' => 'db:' . $row['id'],
                        'dbId' => (int)$row['id'],
                        'imageUrl' => $row['image_url'],
                        'baseImageUrl' => $row['base_image_url'],
                        'name' => $row['name'],
                        'whatsappNumber' => $row['whatsapp_number'],
                        'frameUsed' => $row['frame_used'],
                        'downloadCode' => $row['download_code'] ?? null,
                        'createdAt' => $row['created_at'],
                        'storage' => 'db',
                    ];
                }
            } catch (Exception $e) {}
        }

        // JSON fallback
        $photos = self::readJson();
        foreach ($photos as $p) {
            if (isset($p['downloadCode']) && $p['downloadCode'] === $code) {
                $p['storage'] = 'json';
                return $p;
            }
        }

        return null;
    }

    /**
     * Update a photo record
     */
    public static function update(string $id, array $data): ?array {
        if (strpos($id, 'db:') === 0 && self::isDbAvailable()) {
            $numericId = intval(substr($id, 3));
            try {
                $db = Database::getInstance();
                $fields = [];
                $values = [];
                $types = '';

                if (isset($data['imageUrl'])) {
                    $fields[] = 'image_url = ?';
                    $values[] = $data['imageUrl'];
                    $types .= 's';
                }
                if (isset($data['baseImageUrl'])) {
                    $fields[] = 'base_image_url = ?';
                    $values[] = $data['baseImageUrl'];
                    $types .= 's';
                }
                if (isset($data['name'])) {
                    $fields[] = 'name = ?';
                    $values[] = $data['name'];
                    $types .= 's';
                }
                if (isset($data['whatsappNumber'])) {
                    $fields[] = 'whatsapp_number = ?';
                    $values[] = $data['whatsappNumber'];
                    $types .= 's';
                }
                if (isset($data['frameUsed'])) {
                    $fields[] = 'frame_used = ?';
                    $values[] = $data['frameUsed'];
                    $types .= 's';
                }

                if (!empty($fields)) {
                    $values[] = $numericId;
                    $types .= 'i';
                    $sql = "UPDATE photos SET " . implode(', ', $fields) . " WHERE id = ?";
                    $stmt = $db->prepare($sql);
                    $stmt->bind_param($types, ...$values);
                    $stmt->execute();
                    $stmt->close();
                }

                return self::get($id);
            } catch (Exception $e) {
                // Fall through
            }
        }

        // JSON fallback
        $photos = self::readJson();
        foreach ($photos as &$p) {
            if ($p['id'] === $id) {
                foreach ($data as $k => $v) {
                    $p[$k] = $v;
                }
                self::writeJson($photos);
                $p['storage'] = 'json';
                return $p;
            }
        }

        return null;
    }

    /**
     * Delete a photo record
     */
    public static function delete(string $id): bool {
        if (strpos($id, 'db:') === 0 && self::isDbAvailable()) {
            $numericId = intval(substr($id, 3));
            try {
                $db = Database::getInstance();
                $stmt = $db->prepare("DELETE FROM photos WHERE id = ?");
                $stmt->bind_param('i', $numericId);
                $stmt->execute();
                $stmt->close();
                return true;
            } catch (Exception $e) {
                // Fall through
            }
        }

        // JSON fallback
        $photos = self::readJson();
        $photos = array_values(array_filter($photos, fn($p) => $p['id'] !== $id));
        return self::writeJson($photos);
    }

    /**
     * Scan uploads folder for orphaned files and merge with storage
     * Returns count of orphan files found
     */
    public static function scanOrphans(): array {
        $orphanFiles = [];
        $uploadPath = UPLOAD_DIR;

        if (!is_dir($uploadPath)) return [];

        $files = glob($uploadPath . '/*');
        $allPhotos = self::getAll();
        $knownUrls = array_column($allPhotos, 'imageUrl');
        $knownBaseUrls = array_column($allPhotos, 'baseImageUrl');
        $knownUrls = array_merge($knownUrls, array_filter($knownBaseUrls));

        foreach ($files as $file) {
            if (!is_file($file)) continue;
            $filename = basename($file);
            $url = '/uploads/' . $filename;
            if (!in_array($url, $knownUrls)) {
                $orphanFiles[] = [
                    'path' => $file,
                    'url' => $url,
                    'filename' => $filename,
                    'size' => filesize($file),
                    'modified' => date('Y-m-d H:i:s', filemtime($file)),
                ];
            }
        }

        return $orphanFiles;
    }
}
