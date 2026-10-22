<?php

/**
 * Resize and compress uploaded images so the UI, print layouts, and reports stay fast.
 * Uses GD when available; otherwise stores the original (within limits).
 */
class ImageOptimizer
{
    /** @return array{max_w:int,max_h:int,max_bytes:int,format:string,quality:int} */
    public static function brandingPreset(string $kind): array
    {
        return match ($kind) {
            'main' => ['max_w' => 320, 'max_h' => 96, 'max_bytes' => 120000, 'format' => 'webp', 'quality' => 82],
            'icon' => ['max_w' => 192, 'max_h' => 192, 'max_bytes' => 80000, 'format' => 'webp', 'quality' => 82],
            'favicon' => ['max_w' => 64, 'max_h' => 64, 'max_bytes' => 24000, 'format' => 'png', 'quality' => 90],
            'invoice' => ['max_w' => 480, 'max_h' => 140, 'max_bytes' => 100000, 'format' => 'webp', 'quality' => 85],
            default => ['max_w' => 480, 'max_h' => 480, 'max_bytes' => 150000, 'format' => 'webp', 'quality' => 82],
        };
    }

    /** Product gallery — one optimized file for lists, POS, and documents. */
    public static function productPreset(): array
    {
        return ['max_w' => 960, 'max_h' => 960, 'max_bytes' => 350000, 'format' => 'webp', 'quality' => 82];
    }

    /** User profile photo. */
    public static function avatarPreset(): array
    {
        return ['max_w' => 256, 'max_h' => 256, 'max_bytes' => 80000, 'format' => 'webp', 'quality' => 82];
    }

    /**
     * Optimize an uploaded temp file into $destDir/$baseName (extension added).
     *
     * @return array{filename:string,bytes:int,mime:string,optimized:bool}
     */
    public static function storeUpload(string $tmpPath, string $destDir, string $baseName, array $preset): array
    {
        if (!is_dir($destDir) && !mkdir($destDir, 0775, true) && !is_dir($destDir)) {
            throw new AppException('Could not create upload folder', 500);
        }
        if (!is_readable($tmpPath)) {
            throw new AppException('Uploaded file is not readable', 422);
        }

        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($tmpPath) ?: 'application/octet-stream';

        if ($mime === 'image/svg+xml') {
            return self::copyAsIs($tmpPath, $destDir, $baseName, 'svg', $mime, 512000);
        }
        if ($mime === 'image/x-icon' || $mime === 'image/vnd.microsoft.icon') {
            return self::copyAsIs($tmpPath, $destDir, $baseName, 'ico', $mime, 256000);
        }

        if (!self::gdAvailable()) {
            $ext = self::extFromMime($mime) ?? 'jpg';
            return self::copyAsIs($tmpPath, $destDir, $baseName, $ext, $mime, (int) ($preset['max_bytes'] ?? 500000) * 4);
        }

        $img = self::loadImage($tmpPath, $mime);
        if (!$img) {
            throw new AppException('Could not read image — use JPG, PNG, WEBP or GIF', 422);
        }

        $maxW = max(1, (int) ($preset['max_w'] ?? 800));
        $maxH = max(1, (int) ($preset['max_h'] ?? 800));
        $maxBytes = max(8000, (int) ($preset['max_bytes'] ?? 200000));
        $format = strtolower((string) ($preset['format'] ?? 'webp'));
        if (!in_array($format, ['webp', 'jpeg', 'png'], true)) {
            $format = 'webp';
        }
        $quality = (int) ($preset['quality'] ?? 82);
        $quality = max(50, min(95, $quality));

        $img = self::fitInside($img, $maxW, $maxH);
        $ext = $format === 'jpeg' ? 'jpg' : $format;
        $filename = preg_replace('/[^a-zA-Z0-9._-]+/', '-', $baseName) . '.' . $ext;
        $dest = rtrim($destDir, '/\\') . DIRECTORY_SEPARATOR . $filename;

        self::saveUnderBudget($img, $dest, $format, $quality, $maxBytes);
        imagedestroy($img);

        if (!is_file($dest)) {
            throw new AppException('Could not store optimized image', 500);
        }

        $outMime = mime_content_type($dest) ?: ('image/' . $ext);
        return [
            'filename' => $filename,
            'bytes' => (int) filesize($dest),
            'mime' => $outMime,
            'optimized' => true,
        ];
    }

    private static function gdAvailable(): bool
    {
        return function_exists('imagecreatetruecolor') && (function_exists('imagewebp') || function_exists('imagejpeg'));
    }

    private static function copyAsIs(string $tmpPath, string $destDir, string $baseName, string $ext, string $mime, int $maxBytes): array
    {
        $size = (int) filesize($tmpPath);
        if ($size > $maxBytes) {
            throw new AppException('File is too large — use a smaller image (max ~' . (int) round($maxBytes / 1024) . ' KB)', 422);
        }
        $filename = preg_replace('/[^a-zA-Z0-9._-]+/', '-', $baseName) . '.' . $ext;
        $dest = rtrim($destDir, '/\\') . DIRECTORY_SEPARATOR . $filename;
        if (!copy($tmpPath, $dest)) {
            throw new AppException('Could not store file', 500);
        }
        return [
            'filename' => $filename,
            'bytes' => $size,
            'mime' => $mime,
            'optimized' => false,
        ];
    }

    private static function extFromMime(string $mime): ?string
    {
        return match ($mime) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
            default => null,
        };
    }

    /** @return resource|\GdImage|null */
    private static function loadImage(string $path, string $mime)
    {
        return match ($mime) {
            'image/jpeg' => @imagecreatefromjpeg($path) ?: null,
            'image/png' => @imagecreatefrompng($path) ?: null,
            'image/webp' => function_exists('imagecreatefromwebp') ? (@imagecreatefromwebp($path) ?: null) : null,
            'image/gif' => @imagecreatefromgif($path) ?: null,
            default => null,
        };
    }

    /** @param resource|\GdImage $img */
    private static function fitInside($img, int $maxW, int $maxH)
    {
        $w = imagesx($img);
        $h = imagesy($img);
        if ($w <= 0 || $h <= 0) {
            return $img;
        }
        $scale = min($maxW / $w, $maxH / $h, 1.0);
        if ($scale >= 1.0) {
            return $img;
        }
        $nw = max(1, (int) round($w * $scale));
        $nh = max(1, (int) round($h * $scale));
        $dst = imagecreatetruecolor($nw, $nh);
        imagealphablending($dst, false);
        imagesavealpha($dst, true);
        $transparent = imagecolorallocatealpha($dst, 0, 0, 0, 127);
        imagefilledrectangle($dst, 0, 0, $nw, $nh, $transparent);
        imagecopyresampled($dst, $img, 0, 0, 0, 0, $nw, $nh, $w, $h);
        imagedestroy($img);
        return $dst;
    }

    /** @param resource|\GdImage $img */
    private static function saveUnderBudget($img, string $dest, string $format, int $quality, int $maxBytes): void
    {
        $q = $quality;
        for ($attempt = 0; $attempt < 8; $attempt++) {
            self::saveImage($img, $dest, $format, $q);
            if (!is_file($dest)) {
                break;
            }
            $bytes = (int) filesize($dest);
            if ($bytes <= $maxBytes) {
                return;
            }
            @unlink($dest);
            $q = max(45, $q - 8);
        }
        self::saveImage($img, $dest, $format, max(45, $q));
    }

    /** @param resource|\GdImage $img */
    private static function saveImage($img, string $dest, string $format, int $quality): void
    {
        if ($format === 'webp' && function_exists('imagewebp')) {
            imagewebp($img, $dest, $quality);
            return;
        }
        if ($format === 'png') {
            imagepng($img, $dest, (int) round((100 - $quality) / 10));
            return;
        }
        imagejpeg($img, $dest, $quality);
    }
}
