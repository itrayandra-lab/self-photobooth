<?php
/**
 * Photo Booth PHP - WAHA WhatsApp API Client
 */

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/store.php';

class WahaClient {
    private static ?string $cachedSiteName = null;
    private static ?array $cachedSiteHandles = null;

    /**
     * Load site_name directly from database (not from SettingsManager which is in settings.php)
     */
    private static function getSiteName(): string {
        if (self::$cachedSiteName !== null) {
            return self::$cachedSiteName;
        }

        try {
            $db = Database::getInstance();
            $stmt = $db->prepare("SELECT content FROM plus WHERE title = '_system_settings' LIMIT 1");
            $stmt->execute();
            $result = $stmt->get_result();
            $row = $result->fetch_assoc();
            $stmt->close();

            if ($row && !empty($row['content'])) {
                $decoded = json_decode($row['content'], true);
                if (is_array($decoded) && !empty($decoded['site_name'])) {
                    self::$cachedSiteName = $decoded['site_name'];
                    return self::$cachedSiteName;
                }
            }
        } catch (Throwable $e) {
            // Fall through to default
        }

        self::$cachedSiteName = 'Photo Booth';
        return self::$cachedSiteName;
    }

    /**
     * Get social handles from settings (for WhatsApp message footer)
     * Returns array like ['instagram' => 'username1', 'tiktok' => 'username2']
     */
    private static function getSiteHandles(): array {
        if (self::$cachedSiteHandles !== null) {
            return self::$cachedSiteHandles;
        }

        try {
            $db = Database::getInstance();
            $stmt = $db->prepare("SELECT content FROM plus WHERE title = '_system_settings' LIMIT 1");
            $stmt->execute();
            $result = $stmt->get_result();
            $row = $result->fetch_assoc();
            $stmt->close();

            if ($row && !empty($row['content'])) {
                $decoded = json_decode($row['content'], true);
                if (is_array($decoded) && !empty($decoded['site_handles'])) {
                    // New format: array of handles
                    $handles = is_array($decoded['site_handles']) ? $decoded['site_handles'] : [];
                    self::$cachedSiteHandles = $handles;
                    return self::$cachedSiteHandles;
                }
                // Legacy: single handle string
                if (!empty($decoded['site_handle'])) {
                    $h = $decoded['site_handle'];
                    if (is_string($h) && $h !== '') {
                        self::$cachedSiteHandles = ['instagram' => trim($h, '@')];
                        return self::$cachedSiteHandles;
                    }
                }
            }
        } catch (Throwable $e) {}

        self::$cachedSiteHandles = [];
        return self::$cachedSiteHandles;
    }

    /**
     * Build handles footer line for WhatsApp messages
     */
    private static function buildHandlesLine(): string {
        $handles = self::getSiteHandles();
        if (empty($handles)) return '';

        $lines = [];
        foreach ($handles as $platform => $handle) {
            $handle = trim($handle);
            if ($handle === '') continue;
            $display = ltrim($handle, '@');
            if ($platform === 'instagram') {
                $lines[] = "Instagram: @{$display}";
            } elseif ($platform === 'tiktok') {
                $lines[] = "TikTok: @{$display}";
            } else {
                $lines[] = ucfirst($platform) . ": @{$display}";
            }
        }

        if (empty($lines)) return '';
        return "\n📱 Follow kami:\n" . implode("\n", $lines);
    }

    /**
     * Normalize phone number to WhatsApp format
     * Converts 08xx → 628xx, strips non-digits
     */
    public static function normalizePhone(string $phone): string {
        $digits = preg_replace('/\D/', '', $phone);

        // Remove leading zero
        if (str_starts_with($digits, '0')) {
            $digits = '62' . substr($digits, 1);
        }

        // If doesn't start with 62, assume Indonesian and add 62
        if (!str_starts_with($digits, '62')) {
            $digits = '62' . $digits;
        }

        // Ensure it ends with @c.us for WAHA
        return $digits . '@c.us';
    }

    /**
     * Normalize phone to just digits (for display/storage)
     */
    public static function normalizeDigits(string $phone): string {
        $digits = preg_replace('/\D/', '', $phone);
        if (str_starts_with($digits, '0')) {
            $digits = '62' . substr($digits, 1);
        }
        if (!str_starts_with($digits, '62')) {
            $digits = '62' . $digits;
        }
        return $digits;
    }

    /**
     * Send a text message via WAHA API
     */
    public static function sendText(string $chatId, string $text): array {
        $url = rtrim(WAHA_API_URL, '/') . '/sendText';

        $payload = [
            'session' => WAHA_SESSION,
            'chatId' => $chatId,
            'text' => $text,
        ];

        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $url,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($payload),
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'X-Api-Key: ' . WAHA_API_KEY,
            ],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_SSL_VERIFYPEER => false,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);

        if ($error) {
            return ['success' => false, 'error' => $error];
        }

        $data = json_decode($response, true);
        $success = $httpCode >= 200 && $httpCode < 300 && ($data['status'] ?? '') !== 'error';

        return [
            'success' => $success,
            'httpCode' => $httpCode,
            'response' => $data,
        ];
    }

    /**
     * Resolve an image reference (relative path, absolute path, or public URL)
     * to a local file path on disk.
     *
     * Returns null when the reference points outside the local filesystem.
     */
    private static function resolveLocalFilePath(string $imageUrl): ?string {
        // Relative web path like /uploads/foo.png → public/uploads/foo.png
        if (str_starts_with($imageUrl, '/') && !str_starts_with($imageUrl, '//')) {
            $path = PUBLIC_DIR . $imageUrl;
            return file_exists($path) ? $path : null;
        }

        // Absolute local path already
        if (file_exists($imageUrl)) {
            return $imageUrl;
        }

        // Public URL that matches our own BASE_URL → strip host
        $base = rtrim(BASE_URL, '/');
        if (str_starts_with($imageUrl, $base)) {
            $path = PUBLIC_DIR . substr($imageUrl, strlen($base));
            return file_exists($path) ? $path : null;
        }

        return null;
    }

    /**
     * Send a file (image, etc.) via WAHA API
     */
    public static function sendFile(string $phone, string $fileUrl, ?string $caption = null): array {
        $url = rtrim(WAHA_API_URL, '/') . '/sendFile';

        $payload = [
            'session' => WAHA_SESSION,
            'chatId' => self::normalizePhone($phone),
        ];

        if ($caption !== null) {
            $payload['caption'] = $caption;
        }

        // Prefer sending the file content directly (base64) so WAHA does not
        // need to download it from a public URL (fails on local/production mismatch).
        $localPath = self::resolveLocalFilePath($fileUrl);
        if ($localPath !== null) {
            $mimeType = function_exists('mime_content_type')
                ? (mime_content_type($localPath) ?: 'image/png')
                : 'image/png';
            $payload['file'] = [
                'mimetype' => $mimeType,
                'filename' => basename($localPath),
                'data' => base64_encode(file_get_contents($localPath)),
            ];
        } else {
            $payload['file'] = [
                'mimetype' => 'image/png',
                'filename' => basename($fileUrl),
                'url' => $fileUrl,
            ];
        }

        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $url,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($payload),
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'X-Api-Key: ' . WAHA_API_KEY,
            ],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_SSL_VERIFYPEER => false,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);

        if ($error) {
            return ['success' => false, 'error' => $error];
        }

        $data = json_decode($response, true);
        $success = $httpCode >= 200 && $httpCode < 300 && ($data['status'] ?? '') !== 'error';

        return [
            'success' => $success,
            'httpCode' => $httpCode,
            'response' => $data,
        ];
    }

    /**
     * Check WAHA session status
     */
    public static function checkSession(): array {
        $url = rtrim(WAHA_API_URL, '/') . '/sessions';

        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $url,
            CURLOPT_HTTPHEADER => [
                'X-Api-Key: ' . WAHA_API_KEY,
            ],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_SSL_VERIFYPEER => false,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);

        if ($error) {
            return ['success' => false, 'error' => $error];
        }

        $data = json_decode($response, true);

        // Find our session status
        $sessionStatus = 'unknown';
        if (is_array($data)) {
            foreach ($data as $session) {
                if (($session['name'] ?? '') === WAHA_SESSION) {
                    $sessionStatus = $session['status'] ?? 'unknown';
                    break;
                }
            }
        }

        return [
            'success' => $httpCode >= 200 && $httpCode < 300,
            'httpCode' => $httpCode,
            'session' => WAHA_SESSION,
            'status' => $sessionStatus,
            'raw' => $data,
        ];
    }

    /** Baris ajakan cetak (cetak.html) untuk foto ini; kosong bila cetak berbayar mati atau foto tak ditemukan. */
    private static function printLine(string $imageUrl): string {
        try {
            require_once __DIR__ . '/pay.php';
            if (empty(pay_config()['enabled']) || empty(print_settings()['wa_print_link'])) return ''; // cetak jarak jauh ditunda: link tidak dikirim
            $st = Database::getInstance()->prepare('SELECT download_code FROM photos WHERE image_url LIKE ? LIMIT 1');
            $like = '%' . basename($imageUrl); $st->bind_param('s', $like); $st->execute();
            $r = $st->get_result()->fetch_assoc(); $st->close();
            if (preg_match('#^https?://(localhost|127\.|0\.0\.0\.0|\[::1\])#i', publicBaseUrl())) return ''; // link localhost tak bisa dibuka dari HP
            return !empty($r['download_code']) ? "\n\n🖨️ Mau dicetak? Bayar & cetak di booth:\n" . publicBaseUrl() . '/cetak.html?code=' . $r['download_code'] : '';
        } catch (Throwable $e) { return ''; }
    }

    /**
     * Send download link to user
     * @deprecated Use sendPhotoWithMessage which includes the photo
     */
     public static function sendDownloadLink(string $phone, string $name, string $imageUrl): array {
         $chatId = self::normalizePhone($phone);
         $siteName = self::getSiteName();

         // Build download link using the new QR code system
         $code = basename($imageUrl);
         $downloadUrl = BASE_URL . '/download.php?code=' . $code;

         $greeting = $name ? "Halo {$name}! 👋" : "Halo! 👋";
         $handlesLine = self::buildHandlesLine();

         $text = "{$greeting}\n\n"
             . "Makasih udah foto di {$siteName}! 🎉\n\n"
             . "⬇️ Download foto strip kamu:\n"
             . "{$downloadUrl}\n\n"
             . "📸 Ambil foto juga di booth kami!{$handlesLine}" . self::printLine($imageUrl) . "\n\n"
             . "© " . date('Y') . " {$siteName}";

         return self::sendText($chatId, $text);
     }

     /**
      * Send photo strip + friendly message to user WhatsApp
      */
     public static function sendPhotoWithMessage(string $phone, string $name, string $imageUrl): array {
         $siteName = self::getSiteName();
         $handlesLine = self::buildHandlesLine();

         // Build friendly caption
         $greeting = $name ? "Halo {$name}! 👋" : "Halo! 👋";
         $caption = "{$greeting}\n\n"
             . "Ini dia foto strip kamu dari {$siteName}! 🎉\n\n"
             . "📸 Ambil foto juga di booth kami!{$handlesLine}" . self::printLine($imageUrl) . "\n\n"
             . "© " . date('Y') . " {$siteName}";

        // Try to send the photo as media first
        $result = self::sendFile(self::normalizeDigits($phone), $imageUrl, $caption);

        // If media is not available (e.g. WAHA CORE/WEBJS only supports text),
        // fall back to a text message with a download link.
        if (!$result['success']) {
            $textResult = self::sendDownloadLink($phone, $name, $imageUrl);
            $result['fallback'] = 'text-link';
            $result['success'] = $textResult['success'];
            $result['mediaError'] = [
                'httpCode' => $result['httpCode'] ?? null,
                'message' => $result['response']['message'] ?? ($result['error'] ?? 'unknown'),
            ];
        }

        return $result;
    }

    /**
     * Send notification to admin (sender number)
     */
    public static function sendNotification(string $name, string $phone, string $imageUrl): void {
        if (!SENDER_NUMBER) return;

        $chatId = self::normalizePhone(SENDER_NUMBER);
        $siteName = self::getSiteName();
        $text = "📸 *New Photo Submission*\n\n"
            . "Nama: {$name}\n"
            . "WhatsApp: +" . self::normalizeDigits($phone) . "\n"
            . "From: {$siteName}\n"
            . "View: " . BASE_URL . "/admin/";

        self::sendText($chatId, $text);
    }
}
