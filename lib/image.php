<?php
/**
 * Photo Booth PHP - Image Processing
 * GD-based photo strip generator
 * Logic: Frame as BACKGROUND, Photos ON TOP in slots
 */

require_once __DIR__ . '/config.php';

class ImageProcessor {

    public static function fromBase64(string $base64): ?GdImage {
        $data = explode(',', $base64);
        if (count($data) < 2) return null;
        $raw = base64_decode($data[1]);
        if ($raw === false) return null;
        $image = @imagecreatefromstring($raw);
        return $image ?: null;
    }

    public static function fromFile(string $path): ?GdImage {
        if (!file_exists($path)) return null;
        // Detect actual file type by magic bytes, not extension
        $bytes = file_get_contents($path, false, null, 0, 4);
        if ($bytes === false) return null;
        if (substr($bytes, 0, 4) === "\x89PNG") {
            $img = @imagecreatefrompng($path);
        } elseif (substr($bytes, 0, 2) === "\xFF\xD8") {
            $img = @imagecreatefromjpeg($path);
        } elseif (substr($bytes, 0, 4) === 'RIFF') {
            $img = @imagecreatefromwebp($path);
        } elseif (substr($bytes, 0, 3) === 'GIF') {
            $img = @imagecreatefromgif($path);
        } else {
            $img = @imagecreatefromstring(file_get_contents($path));
        }
        return $img ?: null;
    }

    /**
     * Detect the two largest transparent photo holes in a frame.
     * Uploaded frames do not have hard-coded coordinates, so the server uses
     * the same alpha-hole principle as the browser live preview.
     */
    public static function detectTransparentSlots(GdImage $frame): array {
        $nativeW = imagesx($frame);
        $nativeH = imagesy($frame);
        $workEdge = 500;
        $scale = $workEdge / max($nativeW, $nativeH);
        $workW = max(1, (int)round($nativeW * $scale));
        $workH = max(1, (int)round($nativeH * $scale));

        $small = imagecreatetruecolor($workW, $workH);
        imagealphablending($small, false);
        imagesavealpha($small, true);
        $transparentColor = imagecolorallocatealpha($small, 0, 0, 0, 127);
        imagefill($small, 0, 0, $transparentColor);
        imagecopyresampled($small, $frame, 0, 0, 0, 0, $workW, $workH, $nativeW, $nativeH);

        $total = $workW * $workH;
        $mask = str_repeat("\0", $total);
        for ($y = 0; $y < $workH; $y++) {
            for ($x = 0; $x < $workW; $x++) {
                $rgba = imagecolorat($small, $x, $y);
                $alpha = ($rgba >> 24) & 0x7f;
                if ($alpha >= 80) $mask[$y * $workW + $x] = "1";
            }
        }

        $visited = str_repeat("\0", $total);
        $components = [];
        $minArea = $total * 0.01;

        for ($start = 0; $start < $total; $start++) {
            if ($mask[$start] !== "1" || $visited[$start] === "1") continue;
            $queue = [$start];
            $visited[$start] = "1";
            $head = 0;
            $minX = $workW; $maxX = 0; $minY = $workH; $maxY = 0; $count = 0;

            while ($head < count($queue)) {
                $idx = $queue[$head++];
                $x = $idx % $workW;
                $y = intdiv($idx, $workW);
                $count++;
                $minX = min($minX, $x); $maxX = max($maxX, $x);
                $minY = min($minY, $y); $maxY = max($maxY, $y);

                $neighbors = [];
                if ($x > 0) $neighbors[] = $idx - 1;
                if ($x < $workW - 1) $neighbors[] = $idx + 1;
                if ($y > 0) $neighbors[] = $idx - $workW;
                if ($y < $workH - 1) $neighbors[] = $idx + $workW;
                foreach ($neighbors as $next) {
                    if ($mask[$next] === "1" && $visited[$next] !== "1") {
                        $visited[$next] = "1";
                        $queue[] = $next;
                    }
                }
            }

            if ($count >= $minArea) {
                $components[] = compact('minX', 'maxX', 'minY', 'maxY', 'count');
            }
        }

        imagedestroy($small);
        usort($components, static fn($a, $b) => $b['count'] <=> $a['count']);
        $components = array_slice($components, 0, 2);
        usort($components, static fn($a, $b) => $a['minY'] <=> $b['minY']);

        $scaleBack = 1 / $scale;
        return array_map(static function ($c) use ($scaleBack) {
            return [
                'x' => (int)round($c['minX'] * $scaleBack),
                'y' => (int)round($c['minY'] * $scaleBack),
                'w' => (int)round(($c['maxX'] - $c['minX'] + 1) * $scaleBack),
                'h' => (int)round(($c['maxY'] - $c['minY'] + 1) * $scaleBack),
                'radius' => 0,
            ];
        }, $components);
    }

    /**
     * Scale GD image to target dimensions with alpha preservation
     */
    public static function scaleImage(GdImage $src, int $targetW, int $targetH): GdImage {
        $srcW = imagesx($src);
        $srcH = imagesy($src);
        $dst = imagecreatetruecolor($targetW, $targetH);
        imagealphablending($dst, false);
        imagesavealpha($dst, true);
        $trans = imagecolorallocatealpha($dst, 0, 0, 0, 127);
        imagefill($dst, 0, 0, $trans);
        imagecopyresampled($dst, $src, 0, 0, 0, 0, $targetW, $targetH, $srcW, $srcH);
        imagesavealpha($dst, true);
        return $dst;
    }

    /**
     * Draw a rounded rectangle filled with a solid color
     */
    public static function filledRoundedRect(GdImage $img, int $x, int $y, int $w, int $h, int $r, int $color): void {
        if ($w < 2 * $r) $r = intdiv($w, 2);
        if ($h < 2 * $r) $r = intdiv($h, 2);
        imagefilledrectangle($img, $x + $r, $y, $x + $w - $r - 1, $y + $h - 1, $color);
        imagefilledrectangle($img, $x, $y + $r, $x + $w - 1, $y + $h - $r - 1, $color);
        imagefilledellipse($img, $x + $r, $y + $r, $r * 2, $r * 2, $color);
        imagefilledellipse($img, $x + $w - $r - 1, $y + $r, $r * 2, $r * 2, $color);
        imagefilledellipse($img, $x + $r, $y + $h - $r - 1, $r * 2, $r * 2, $color);
        imagefilledellipse($img, $x + $w - $r - 1, $y + $h - $r - 1, $r * 2, $r * 2, $color);
    }

    /**
     * Create rounded rect clip mask and apply to image
     */
    public static function applyRoundedClip(GdImage $img, int $x, int $y, int $w, int $h, int $r): void {
        if ($r <= 0) return;
        if ($w < 2 * $r) $r = intdiv($w, 2);
        if ($h < 2 * $r) $r = intdiv($h, 2);

        // Create mask
        $mask = imagecreatetruecolor($w, $h);
        imagealphablending($mask, false);
        imagesavealpha($mask, true);
        $transparent = imagecolorallocatealpha($mask, 0, 0, 0, 127);
        $white = imagecolorallocate($mask, 255, 255, 255);
        imagefill($mask, 0, 0, $transparent);

        // White rounded rect on transparent = "keep this area"
        imagefilledrectangle($mask, $r, 0, $w - $r - 1, $h - 1, $white);
        imagefilledrectangle($mask, 0, $r, $w - 1, $h - $r - 1, $white);
        imagefilledellipse($mask, $r, $r, $r * 2, $r * 2, $white);
        imagefilledellipse($mask, $w - $r - 1, $r, $r * 2, $r * 2, $white);
        imagefilledellipse($mask, $r, $h - $r - 1, $r * 2, $r * 2, $white);
        imagefilledellipse($mask, $w - $r - 1, $h - $r - 1, $r * 2, $r * 2, $white);

        // Apply mask to image at position (x, y)
        // Copy alpha channel from mask to image
        for ($py = 0; $py < $h; $py++) {
            for ($px = 0; $px < $w; $px++) {
                $mx = $px;
                $my = $py;

                // Check if outside rounded rect
                $inside = true;
                $cx = $mx - $r;
                $cy = $my - $r;

                // Top-left corner
                if ($mx < $r && $my < $r) {
                    if ($cx * $cx + $cy * $cy > $r * $r) $inside = false;
                }
                // Top-right corner
                if ($mx >= $w - $r && $my < $r) {
                    $cx2 = $mx - ($w - $r - 1);
                    if ($cx2 * $cx2 + $cy * $cy > $r * $r) $inside = false;
                }
                // Bottom-left corner
                if ($mx < $r && $my >= $h - $r) {
                    $cx3 = $mx - $r;
                    $cy3 = $my - ($h - $r - 1);
                    if ($cx3 * $cx3 + $cy3 * $cy3 > $r * $r) $inside = false;
                }
                // Bottom-right corner
                if ($mx >= $w - $r && $my >= $h - $r) {
                    $cx4 = $mx - ($w - $r - 1);
                    $cy4 = $my - ($h - $r - 1);
                    if ($cx4 * $cx4 + $cy4 * $cy4 > $r * $r) $inside = false;
                }

                if (!$inside) {
                    imagesetpixel($img, $x + $px, $y + $py, $transparent);
                }
            }
        }

        imagedestroy($mask);
    }

    /**
     * Draw a photo into a slot with center-crop, rounded corners, and horizontal mirror
     */
    public static function drawPhotoInSlot(
        GdImage $canvas,
        GdImage $photo,
        int $x, int $y, int $w, int $h,
        int $radius = 0
    ): void {
        $srcW = imagesx($photo);
        $srcH = imagesy($photo);
        $srcAspect = $srcW / $srcH;
        $slotAspect = $w / $h;

        // Center-crop the source photo
        if ($srcAspect > $slotAspect) {
            $cropW = intval($srcH * $slotAspect);
            $cropH = $srcH;
            $cropX = intval(($srcW - $cropW) / 2);
            $cropY = 0;
        } else {
            $cropW = $srcW;
            $cropH = intval($srcW / $slotAspect);
            $cropX = 0;
            $cropY = intval(($srcH - $cropH) / 2);
        }

        // Resample cropped photo to slot size
        $resampled = imagecreatetruecolor($w, $h);
        imagealphablending($resampled, false);
        imagesavealpha($resampled, true);
        $trans = imagecolorallocatealpha($resampled, 0, 0, 0, 127);
        imagefill($resampled, 0, 0, $trans);
        imagecopyresampled($resampled, $photo, 0, 0, $cropX, $cropY, $w, $h, $cropW, $cropH);
        imagesavealpha($resampled, true);

        // Apply rounded corners
        if ($radius > 0) {
            self::applyRoundedClip($resampled, 0, 0, $w, $h, $radius);
        }

        // Draw onto main canvas (with alpha)
        imagealphablending($canvas, true);
        imagesavealpha($canvas, true);
        imagecopy($canvas, $resampled, $x, $y, 0, 0, $w, $h);

        imagedestroy($resampled);
    }

    /**
     * Generate default strip (no frame) - matching original Next.js default design
     */
    public static function generateDefaultStrip(array $photoData64): ?GdImage {
        $canvas = imagecreatetruecolor(STRIP_WIDTH, STRIP_HEIGHT);
        imagealphablending($canvas, false);
        imagesavealpha($canvas, true);
        $trans = imagecolorallocatealpha($canvas, 0, 0, 0, 127);
        imagefill($canvas, 0, 0, $trans);

        // Gradient background (white to #eef4fb)
        for ($yy = 0; $yy < STRIP_HEIGHT; $yy++) {
            $ratio = $yy / STRIP_HEIGHT;
            $r = intval(255 * (1 - $ratio) + 238 * $ratio);
            $g = intval(255 * (1 - $ratio) + 244 * $ratio);
            $b = intval(255 * (1 - $ratio) + 251 * $ratio);
            $c = imagecolorallocate($canvas, $r, $g, $b);
            imageline($canvas, 0, $yy, STRIP_WIDTH, $yy, $c);
        }

        // Glow at top center
        $glow = imagecolorallocatealpha($canvas, 54, 92, 140, 80);
        imagefilledellipse($canvas, STRIP_WIDTH / 2, 120, 1400, 1400, $glow);

        // White card
        $white = imagecolorallocate($canvas, 255, 255, 255);
        $cardX = 70; $cardY = 70;
        $cardW = STRIP_WIDTH - 140; $cardH = STRIP_HEIGHT - 140;
        self::filledRoundedRect($canvas, $cardX, $cardY, $cardW, $cardH, 38, $white);

        // Header bar
        $darkBlue = imagecolorallocate($canvas, 23, 49, 84);
        imagefilledrectangle($canvas, $cardX, $cardY, $cardX + $cardW, $cardY + 16, $darkBlue);

        // Dermond text (built-in font approximation)
        $gray = imagecolorallocate($canvas, 108, 130, 159);
        imagestring($canvas, 5, STRIP_WIDTH / 2 - 110, 82, 'DERMOND PHOTO BOOTH', $darkBlue);
        imagestring($canvas, 3, STRIP_WIDTH / 2 - 120, 115, 'PHOTO BOOTH EXPERIENCE', $gray);

        // Photo areas (matching original Next.js)
        $areaX = intval(STRIP_WIDTH * 0.08);
        $areaY = intval(STRIP_HEIGHT * 0.18);
        $areaW = intval(STRIP_WIDTH * 0.84);
        $areaH = intval(STRIP_HEIGHT * 0.68);
        $spacing = 40;
        $photoH = intval(($areaH - $spacing) / 2);

        for ($i = 0; $i < count($photoData64) && $i < 2; $i++) {
            $photo = self::fromBase64($photoData64[$i]);
            if (!$photo) continue;
            $slotY = $areaY + $i * ($photoH + $spacing);
            self::drawPhotoInSlot($canvas, $photo, $areaX, $slotY, $areaW, $photoH, 18);
            imagedestroy($photo);
        }

        // Separator line
        $sepColor = imagecolorallocatealpha($canvas, 23, 49, 84, 200);
        imagesetthickness($canvas, 2);
        imageline($canvas, $areaX + 12, $areaY + $photoH + $spacing / 2,
            $areaX + $areaW - 12, $areaY + $photoH + $spacing / 2, $sepColor);
        imagesetthickness($canvas, 1);

        return $canvas;
    }

    /**
     * Generate strip with frame (photos behind frame, frame on top)
     * Frame PNG has transparent holes where photos should show through.
     * Drawing order: background → photos → frame (so frame overlaps photo edges cleanly)
     */
    public static function generateFrameStrip(array $photoData64, string $frameKey): ?GdImage {
        // Map frame keys to actual file paths
        $framePathMap = [
            'frame_2' => 'frame_2.png',
        ];

        $relativePath = $framePathMap[$frameKey] ?? ($frameKey . '.png');
        $framePath = FRAMES_DIR . '/' . $relativePath;
        if (!file_exists($framePath)) { // frame kini disimpan WebP (lebih ringan); cari webp/jpg dengan nama sama
            foreach (['webp', 'jpg'] as $e) {
                $alt = FRAMES_DIR . '/' . pathinfo($relativePath, PATHINFO_FILENAME) . '.' . $e;
                if (file_exists($alt)) { $framePath = $alt; break; }
            }
        }

        if (!file_exists($framePath)) {
            return self::generateDefaultStrip($photoData64);
        }

        $frame = self::fromFile($framePath);
        if (!$frame) {
            return self::generateDefaultStrip($photoData64);
        }

        $frameW = imagesx($frame);
        $frameH = imagesy($frame);

        // Scale factor from native frame size to output canvas size
        $scaleX = STRIP_WIDTH / $frameW;
        $scaleY = STRIP_HEIGHT / $frameH;

        // Get slot coords from config (defined in native frame pixel space)
        $slots = (defined('FRAME_SLOTS') && isset(FRAME_SLOTS[$frameKey]))
            ? FRAME_SLOTS[$frameKey]
            : self::detectTransparentSlots($frame);

        // A frame must expose two photo holes. If it does not, fail safely to
        // the default strip instead of returning a frame with missing photos.
        if (count($slots) < 2) {
            imagedestroy($frame);
            return self::generateDefaultStrip($photoData64);
        }

        // Create output canvas
        $canvas = imagecreatetruecolor(STRIP_WIDTH, STRIP_HEIGHT);
        imagealphablending($canvas, false);
        imagesavealpha($canvas, true);
        $trans = imagecolorallocatealpha($canvas, 0, 0, 0, 127);
        imagefill($canvas, 0, 0, $trans);

        // 1. Solid background (white) so transparent parts of frame look clean
        $white = imagecolorallocate($canvas, 255, 255, 255);
        imagefilledrectangle($canvas, 0, 0, STRIP_WIDTH, STRIP_HEIGHT, $white);

        // 2. Draw photos FIRST (behind frame) in scaled slot coordinates
        imagealphablending($canvas, true);
        foreach ($slots as $i => $slot) {
            if (!isset($photoData64[$i])) continue;
            $photo = self::fromBase64($photoData64[$i]);
            if (!$photo) continue;

            $sx = intval($slot['x'] * $scaleX);
            $sy = intval($slot['y'] * $scaleY);
            $sw = intval($slot['w'] * $scaleX);
            $sh = intval($slot['h'] * $scaleY);
            $sr = isset($slot['radius']) ? intval($slot['radius'] * (($scaleX + $scaleY) / 2)) : 0;

            self::drawPhotoInSlot($canvas, $photo, $sx, $sy, $sw, $sh, $sr);
            imagedestroy($photo);
        }

        // 3. Draw frame ON TOP so it masks the photo edges through its transparent holes
        imagealphablending($canvas, true);
        imagesavealpha($canvas, true);
        imagealphablending($frame, false);
        imagesavealpha($frame, true);
        imagecopyresampled($canvas, $frame, 0, 0, 0, 0,
            STRIP_WIDTH, STRIP_HEIGHT, $frameW, $frameH);

        imagedestroy($frame);
        return $canvas;
    }

    /**
     * Save GD image to file
     */
    public static function saveImage(GdImage $image, string $prefix, string $format = 'png'): ?string {
        if (!is_dir(UPLOAD_DIR)) {
            mkdir(UPLOAD_DIR, 0755, true);
        }

        $filename = $prefix . '_' . time() . '_' . substr(uniqid(), 0, 8) . '.' . $format;
        $filepath = UPLOAD_DIR . '/' . $filename;

        $success = false;
        if ($format === 'png') {
            imagesavealpha($image, true);
            $success = imagepng($image, $filepath, 6);
        } elseif ($format === 'jpeg' || $format === 'jpg') {
            $success = imagejpeg($image, $filepath, 95);
        }

        if (!$success || !file_exists($filepath)) {
            return null;
        }

        return '/uploads/' . $filename;
    }

    /**
     * Save base strip (no frame)
     */
    public static function saveBaseStrip(array $photoData64): ?string {
        $strip = self::generateDefaultStrip($photoData64);
        if (!$strip) return null;
        $url = self::saveImage($strip, 'base_photo_strip', 'png');
        imagedestroy($strip);
        return $url;
    }

    /**
     * Save final strip (with frame or default)
     */
    public static function saveFinalStrip(array $photoData64, string $frameKey): ?string {
        if ($frameKey === 'none') {
            $strip = self::generateDefaultStrip($photoData64);
        } else {
            $strip = self::generateFrameStrip($photoData64, $frameKey);
        }

        if (!$strip) return null;

        $url = self::saveImage($strip, 'photo_strip', 'png');
        imagedestroy($strip);
        return $url;
    }
}
