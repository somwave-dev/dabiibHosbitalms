<?php

/**
 * Look90 — pure-PHP PNG canvas.
 *
 * GD is not enabled on this host, so this writes truecolour PNGs by hand
 * (zlib + crc32 are core PHP). Enough to draw clean product placeholder art:
 * gradients, rectangles, circles and filled polygons.
 */
final class PngCanvas
{
    private int $w;
    private int $h;
    /** @var string[] one mutable RGB row per scanline */
    private array $rows;

    public function __construct(int $w, int $h)
    {
        $this->w = $w;
        $this->h = $h;
        $this->rows = array_fill(0, $h, str_repeat("\x00", $w * 3));
    }

    public function set(int $x, int $y, int $r, int $g, int $b): void
    {
        if ($x < 0 || $y < 0 || $x >= $this->w || $y >= $this->h) {
            return;
        }
        $i = $x * 3;
        $this->rows[$y][$i] = chr($r & 0xFF);
        $this->rows[$y][$i + 1] = chr($g & 0xFF);
        $this->rows[$y][$i + 2] = chr($b & 0xFF);
    }

    /** Blend a colour over what is already there (0..1). */
    public function blend(int $x, int $y, int $r, int $g, int $b, float $alpha): void
    {
        if ($alpha <= 0 || $x < 0 || $y < 0 || $x >= $this->w || $y >= $this->h) {
            return;
        }
        if ($alpha >= 1) {
            $this->set($x, $y, $r, $g, $b);
            return;
        }
        $i = $x * 3;
        $cr = ord($this->rows[$y][$i]);
        $cg = ord($this->rows[$y][$i + 1]);
        $cb = ord($this->rows[$y][$i + 2]);
        $this->set(
            $x,
            $y,
            (int) round($cr + ($r - $cr) * $alpha),
            (int) round($cg + ($g - $cg) * $alpha),
            (int) round($cb + ($b - $cb) * $alpha)
        );
    }

    public function verticalGradient(array $top, array $bottom, int $y0 = 0, ?int $y1 = null): void
    {
        $y1 = $y1 ?? $this->h - 1;
        $span = max(1, $y1 - $y0);
        for ($y = $y0; $y <= $y1; $y++) {
            $t = ($y - $y0) / $span;
            $r = (int) round($top[0] + ($bottom[0] - $top[0]) * $t);
            $g = (int) round($top[1] + ($bottom[1] - $top[1]) * $t);
            $b = (int) round($top[2] + ($bottom[2] - $top[2]) * $t);
            $this->rows[$y] = str_repeat(chr($r) . chr($g) . chr($b), $this->w);
        }
    }

    public function rect(int $x0, int $y0, int $x1, int $y1, array $c, float $alpha = 1.0): void
    {
        for ($y = $y0; $y <= $y1; $y++) {
            for ($x = $x0; $x <= $x1; $x++) {
                $this->blend($x, $y, $c[0], $c[1], $c[2], $alpha);
            }
        }
    }

    public function roundRect(int $x0, int $y0, int $x1, int $y1, int $radius, array $c, float $alpha = 1.0): void
    {
        $r2 = $radius * $radius;
        for ($y = $y0; $y <= $y1; $y++) {
            for ($x = $x0; $x <= $x1; $x++) {
                $dx = 0;
                $dy = 0;
                if ($x < $x0 + $radius) {
                    $dx = $x0 + $radius - $x;
                } elseif ($x > $x1 - $radius) {
                    $dx = $x - ($x1 - $radius);
                }
                if ($y < $y0 + $radius) {
                    $dy = $y0 + $radius - $y;
                } elseif ($y > $y1 - $radius) {
                    $dy = $y - ($y1 - $radius);
                }
                if ($dx * $dx + $dy * $dy > $r2) {
                    continue;
                }
                $this->blend($x, $y, $c[0], $c[1], $c[2], $alpha);
            }
        }
    }

    public function circle(float $cx, float $cy, float $radius, array $c, float $alpha = 1.0): void
    {
        $r2 = $radius * $radius;
        for ($y = (int) floor($cy - $radius); $y <= (int) ceil($cy + $radius); $y++) {
            for ($x = (int) floor($cx - $radius); $x <= (int) ceil($cx + $radius); $x++) {
                $dx = $x - $cx;
                $dy = $y - $cy;
                if ($dx * $dx + $dy * $dy <= $r2) {
                    $this->blend($x, $y, $c[0], $c[1], $c[2], $alpha);
                }
            }
        }
    }

    /** Scanline-filled polygon from [x, y] pairs. */
    public function polygon(array $points, array $c, float $alpha = 1.0): void
    {
        $n = count($points);
        if ($n < 3) {
            return;
        }
        $ys = array_column($points, 1);
        for ($y = (int) floor(min($ys)); $y <= (int) ceil(max($ys)); $y++) {
            $nodes = [];
            for ($i = 0, $j = $n - 1; $i < $n; $j = $i++) {
                $yi = $points[$i][1];
                $yj = $points[$j][1];
                if (($yi < $y && $yj >= $y) || ($yj < $y && $yi >= $y)) {
                    $t = ($y - $yi) / (($yj - $yi) ?: 1e-9);
                    $nodes[] = $points[$i][0] + $t * ($points[$j][0] - $points[$i][0]);
                }
            }
            if (!$nodes) {
                continue;
            }
            sort($nodes);
            for ($k = 0; $k + 1 < count($nodes); $k += 2) {
                for ($x = (int) ceil($nodes[$k]); $x <= (int) floor($nodes[$k + 1]); $x++) {
                    $this->blend($x, $y, $c[0], $c[1], $c[2], $alpha);
                }
            }
        }
    }

    /** Thick line (outlines, hangers). */
    public function line(float $x0, float $y0, float $x1, float $y1, array $c, float $thickness = 1.0, float $alpha = 1.0): void
    {
        $steps = (int) max(2, ceil(max(abs($x1 - $x0), abs($y1 - $y0))) * 2);
        $half = $thickness / 2;
        for ($i = 0; $i <= $steps; $i++) {
            $t = $i / $steps;
            $x = $x0 + ($x1 - $x0) * $t;
            $y = $y0 + ($y1 - $y0) * $t;
            if ($half <= 0.5) {
                $this->blend((int) round($x), (int) round($y), $c[0], $c[1], $c[2], $alpha);
                continue;
            }
            $this->circle($x, $y, $half, $c, $alpha);
        }
    }

    public function polygonOutline(array $points, array $c, float $thickness = 1.5, float $alpha = 1.0): void
    {
        $n = count($points);
        for ($i = 0; $i < $n; $i++) {
            $this->line(
                $points[$i][0],
                $points[$i][1],
                $points[($i + 1) % $n][0],
                $points[($i + 1) % $n][1],
                $c,
                $thickness,
                $alpha
            );
        }
    }

    public function save(string $path): bool
    {
        $raw = '';
        foreach ($this->rows as $row) {
            $raw .= "\x00" . $row;
        }
        $chunk = static function (string $type, string $data): string {
            return pack('N', strlen($data)) . $type . $data . pack('N', crc32($type . $data));
        };
        $png = "\x89PNG\r\n\x1a\n";
        $png .= $chunk('IHDR', pack('NNCCCCC', $this->w, $this->h, 8, 2, 0, 0, 0));
        $png .= $chunk('IDAT', gzcompress($raw, 9));
        $png .= $chunk('IEND', '');
        return file_put_contents($path, $png) !== false;
    }
}

/* ============================================================
   Drawing helpers
   ============================================================ */

function hexToRgb(?string $hex): array
{
    $hex = ltrim((string) $hex, '#');
    if (strlen($hex) === 3) {
        $hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
    }
    if (strlen($hex) !== 6 || !ctype_xdigit($hex)) {
        return [120, 120, 130];
    }
    return [
        (int) hexdec(substr($hex, 0, 2)),
        (int) hexdec(substr($hex, 2, 2)),
        (int) hexdec(substr($hex, 4, 2)),
    ];
}

/** Mix two colours; $t = 0 → $a, $t = 1 → $b. */
function mixRgb(array $a, array $b, float $t): array
{
    return [
        (int) round($a[0] + ($b[0] - $a[0]) * $t),
        (int) round($a[1] + ($b[1] - $a[1]) * $t),
        (int) round($a[2] + ($b[2] - $a[2]) * $t),
    ];
}

function luminance(array $c): float
{
    return 0.2126 * $c[0] + 0.7152 * $c[1] + 0.0722 * $c[2];
}

/** Keep a garment visible on a pale background. */
function garmentTone(array $c): array
{
    $lum = luminance($c);
    if ($lum > 215) {
        return mixRgb($c, [90, 95, 110], 0.42);   // white / cream → cool grey
    }
    if ($lum < 26) {
        return mixRgb($c, [210, 210, 215], 0.24); // near-black → lifted black
    }
    return $c;
}

/** Which silhouette suits this category? */
function garmentFamily(string $category, string $sku, string $name): string
{
    $hay = strtolower($category . ' ' . $sku . ' ' . $name);
    if (preg_match('/shoe|sneaker|sandal|heel|ballerina|flat|boot|slipper|loafer/', $hay)) {
        return 'shoe';
    }
    if (preg_match('/bag|backpack|trolley|luggage|handbag|travel/', $hay)) {
        return 'bag';
    }
    if (preg_match('/\bcap\b|hat|beanie|bonnet|turban/', $hay)) {
        return 'cap';
    }
    if (preg_match('/watch|timepiece/', $hay)) {
        return 'watch';
    }
    if (preg_match('/belt|buckle/', $hay)) {
        return 'belt';
    }
    if (preg_match('/scarf|scarves|shawl|hijab|stole|pashmina|dupatta|wrap/', $hay)) {
        return 'scarf';
    }
    if (preg_match('/skirt/', $hay)) {
        return 'skirt';
    }
    if (preg_match('/trouser|jeans|pant|short|legging|macawiis/', $hay)) {
        return 'trousers';
    }
    if (preg_match('/dress|abaya|gown|kaftan|guntiino|jumpsuit|romper/', $hay)) {
        return 'dress';
    }
    if (preg_match('/jewel|necklace|ring|earring|bracelet|sunglass|eyewear|sock|tie|glove|mitten/', $hay)) {
        return 'accessory';
    }
    return 'top';
}

/** Upper half-ellipse (a dome) as polygon points — used for caps and crowns. */
function domePoints(float $cx, float $cy, float $rx, float $ry, int $steps = 24): array
{
    $points = [];
    for ($i = 0; $i <= $steps; $i++) {
        $t = M_PI + ($i / $steps) * M_PI;   // 180° → 360° sweeps the top half
        $points[] = [$cx + $rx * cos($t), $cy + $ry * sin($t)];
    }
    return $points;
}

/** Silhouette polygons, centred on ($cx, $cy) with a ~$s tall figure. */
function garmentShape(string $family, float $cx, float $cy, float $s): array
{
    switch ($family) {
        case 'cap': // crown dome — brim, band and button are added by renderFront()
            return domePoints($cx + 0.02 * $s, $cy + 0.16 * $s, 0.32 * $s, 0.46 * $s);
        case 'watch': // strap — the round face is drawn on top in renderFront()
            return [
                [$cx - 0.11 * $s, $cy - 0.52 * $s],
                [$cx + 0.11 * $s, $cy - 0.52 * $s],
                [$cx + 0.11 * $s, $cy + 0.52 * $s],
                [$cx - 0.11 * $s, $cy + 0.52 * $s],
            ];
        case 'belt':
            return [
                [$cx - 0.52 * $s, $cy - 0.09 * $s],
                [$cx + 0.52 * $s, $cy - 0.09 * $s],
                [$cx + 0.52 * $s, $cy + 0.09 * $s],
                [$cx - 0.52 * $s, $cy + 0.09 * $s],
            ];
        case 'scarf': // draped cloth
            return [
                [$cx - 0.34 * $s, $cy - 0.46 * $s],
                [$cx + 0.34 * $s, $cy - 0.46 * $s],
                [$cx + 0.27 * $s, $cy - 0.10 * $s],
                [$cx + 0.40 * $s, $cy + 0.48 * $s],
                [$cx - 0.34 * $s, $cy + 0.48 * $s],
                [$cx - 0.21 * $s, $cy - 0.10 * $s],
            ];
        case 'skirt':
            return [
                [$cx - 0.17 * $s, $cy - 0.46 * $s],
                [$cx + 0.17 * $s, $cy - 0.46 * $s],
                [$cx + 0.47 * $s, $cy + 0.46 * $s],
                [$cx - 0.47 * $s, $cy + 0.46 * $s],
            ];
        case 'trousers':
            return [
                [$cx - 0.34 * $s, $cy - 0.5 * $s],
                [$cx + 0.34 * $s, $cy - 0.5 * $s],
                [$cx + 0.30 * $s, $cy - 0.30 * $s],
                [$cx + 0.24 * $s, $cy + 0.5 * $s],
                [$cx + 0.05 * $s, $cy + 0.5 * $s],
                [$cx + 0.02 * $s, $cy - 0.02 * $s],
                [$cx - 0.02 * $s, $cy - 0.02 * $s],
                [$cx - 0.05 * $s, $cy + 0.5 * $s],
                [$cx - 0.24 * $s, $cy + 0.5 * $s],
                [$cx - 0.30 * $s, $cy - 0.30 * $s],
            ];
        case 'dress':
            return [
                [$cx - 0.13 * $s, $cy - 0.5 * $s],
                [$cx + 0.13 * $s, $cy - 0.5 * $s],
                [$cx + 0.17 * $s, $cy - 0.28 * $s],
                [$cx + 0.12 * $s, $cy - 0.05 * $s],
                [$cx + 0.42 * $s, $cy + 0.5 * $s],
                [$cx - 0.42 * $s, $cy + 0.5 * $s],
                [$cx - 0.12 * $s, $cy - 0.05 * $s],
                [$cx - 0.17 * $s, $cy - 0.28 * $s],
            ];
        case 'shoe':
            return [
                [$cx - 0.34 * $s, $cy + 0.34 * $s],
                [$cx - 0.30 * $s, $cy + 0.02 * $s],
                [$cx - 0.06 * $s, $cy - 0.30 * $s],
                [$cx + 0.10 * $s, $cy - 0.30 * $s],
                [$cx + 0.30 * $s, $cy - 0.02 * $s],
                [$cx + 0.44 * $s, $cy + 0.20 * $s],
                [$cx + 0.44 * $s, $cy + 0.34 * $s],
            ];
        case 'bag':
            return [
                [$cx - 0.34 * $s, $cy - 0.18 * $s],
                [$cx + 0.34 * $s, $cy - 0.18 * $s],
                [$cx + 0.34 * $s, $cy + 0.44 * $s],
                [$cx - 0.34 * $s, $cy + 0.44 * $s],
            ];
        case 'accessory':
            return [
                [$cx - 0.30 * $s, $cy - 0.16 * $s],
                [$cx + 0.30 * $s, $cy - 0.16 * $s],
                [$cx + 0.30 * $s, $cy + 0.16 * $s],
                [$cx - 0.30 * $s, $cy + 0.16 * $s],
            ];
        default: // top / t-shirt
            return [
                [$cx - 0.18 * $s, $cy - 0.48 * $s],
                [$cx + 0.18 * $s, $cy - 0.48 * $s],
                [$cx + 0.26 * $s, $cy - 0.36 * $s],
                [$cx + 0.46 * $s, $cy - 0.16 * $s],
                [$cx + 0.34 * $s, $cy - 0.02 * $s],
                [$cx + 0.26 * $s, $cy - 0.10 * $s],
                [$cx + 0.26 * $s, $cy + 0.48 * $s],
                [$cx - 0.26 * $s, $cy + 0.48 * $s],
                [$cx - 0.26 * $s, $cy - 0.10 * $s],
                [$cx - 0.34 * $s, $cy - 0.02 * $s],
                [$cx - 0.46 * $s, $cy - 0.16 * $s],
                [$cx - 0.26 * $s, $cy - 0.36 * $s],
            ];
    }
}

/** Soft studio backdrop tinted with the garment colour. */
function newBackdrop(int $size, array $tint): PngCanvas
{
    $c = new PngCanvas($size, $size);
    $c->verticalGradient(
        mixRgb($tint, [255, 255, 255], 0.93),
        mixRgb($tint, [255, 255, 255], 0.78)
    );
    return $c;
}

/** 1 — the garment itself, on a hanger, with size ticks and colour chips. */
function renderFront(int $size, array $main, array $colours, string $family, int $sizeCount): PngCanvas
{
    $tone = garmentTone($main);
    $dark = mixRgb($tone, [16, 18, 24], 0.42);
    $c = newBackdrop($size, $main);
    $s = $size * 0.66;
    $cx = $size / 2;
    $cy = $size * 0.50;

    // soft halo behind the figure
    $c->circle($cx, $cy, $s * 0.60, mixRgb($main, [255, 255, 255], 0.72), 1.0);
    $c->circle($cx, $cy, $s * 0.50, mixRgb($main, [255, 255, 255], 0.55), 1.0);

    // hanger (garments that hang)
    if (in_array($family, ['top', 'dress', 'trousers', 'skirt'], true)) {
        $hookY = $cy - 0.58 * $s;
        $c->line($cx, $hookY + 0.10 * $s, $cx, $hookY + 0.02 * $s, $dark, 3, 0.85);
        $c->circle($cx, $hookY, 0.045 * $s, $dark, 0.85);
        $c->line($cx - 0.20 * $s, $hookY + 0.10 * $s, $cx, $hookY + 0.02 * $s, $dark, 3, 0.7);
        $c->line($cx, $hookY + 0.02 * $s, $cx + 0.20 * $s, $hookY + 0.10 * $s, $dark, 3, 0.7);
    }

    $shape = garmentShape($family, $cx, $cy, $s);
    $c->polygon($shape, $tone, 1.0);
    // fold hint
    if (in_array($family, ['top', 'dress', 'trousers'], true)) {
        $c->line($cx, $cy - 0.06 * $s, $cx, $cy + 0.44 * $s, $dark, 2, 0.22);
    }
    if ($family === 'bag') {
        $c->line($cx - 0.16 * $s, $cy - 0.18 * $s, $cx - 0.08 * $s, $cy - 0.42 * $s, $dark, 4, 0.7);
        $c->line($cx + 0.16 * $s, $cy - 0.18 * $s, $cx + 0.08 * $s, $cy - 0.42 * $s, $dark, 4, 0.7);
    }
    if ($family === 'shoe') {
        $c->line($cx - 0.30 * $s, $cy + 0.36 * $s, $cx + 0.44 * $s, $cy + 0.36 * $s, $dark, 5, 0.8);
    }
    $c->polygonOutline($shape, $dark, max(2.0, $size / 240), 0.55);

    // ---- family-specific detail -------------------------------------
    if ($family === 'cap') {
        $baseY = $cy + 0.16 * $s;
        // peak / brim sweeping to the left
        $brim = [
            [$cx - 0.29 * $s, $baseY - 0.10 * $s],
            [$cx - 0.50 * $s, $baseY - 0.15 * $s],
            [$cx - 0.66 * $s, $baseY - 0.09 * $s],
            [$cx - 0.70 * $s, $baseY + 0.00 * $s],
            [$cx - 0.63 * $s, $baseY + 0.07 * $s],
            [$cx - 0.29 * $s, $baseY + 0.07 * $s],
        ];
        $c->polygon($brim, mixRgb($tone, [16, 18, 24], 0.18), 1.0);
        $c->polygonOutline($brim, $dark, max(1.5, $size / 320), 0.5);
        // sweat band across the base of the crown
        $c->rect(
            (int) ($cx - 0.30 * $s),
            (int) ($baseY - 0.04 * $s),
            (int) ($cx + 0.32 * $s),
            (int) ($baseY + 0.06 * $s),
            mixRgb($tone, [16, 18, 24], 0.30),
            0.9
        );
        // crown seams + button
        foreach ([-0.14, 0.02, 0.18] as $off) {
            $c->line($cx + $off * $s, $baseY - 0.02 * $s, $cx + 0.02 * $s, $cy - 0.26 * $s, $dark, 2, 0.25);
        }
        $c->circle($cx + 0.02 * $s, $cy - 0.27 * $s, 0.035 * $s, $dark, 0.9);
    }

    if ($family === 'watch') {
        $face = mixRgb($tone, [255, 255, 255], 0.90);
        $r = 0.24 * $s;
        $c->circle($cx, $cy, $r, [190, 195, 205], 1.0);
        $c->circle($cx, $cy, $r * 0.94, $dark, 1.0);
        $c->circle($cx, $cy, $r * 0.82, $face, 1.0);
        // hour ticks
        for ($h = 0; $h < 12; $h++) {
            $a = deg2rad($h * 30 - 90);
            $c->line(
                $cx + cos($a) * $r * 0.68,
                $cy + sin($a) * $r * 0.68,
                $cx + cos($a) * $r * 0.78,
                $cy + sin($a) * $r * 0.78,
                mixRgb($tone, [16, 18, 24], 0.45),
                max(1.5, $size / 300),
                0.8
            );
        }
        // hands at 10:10
        $c->line($cx, $cy, $cx - 0.13 * $s, $cy - 0.13 * $s, $dark, max(3, $size / 150), 0.95);
        $c->line($cx, $cy, $cx + 0.06 * $s, $cy - 0.19 * $s, $dark, max(2, $size / 190), 0.95);
        $c->circle($cx, $cy, 0.018 * $s, [120, 40, 40], 1.0);
        // strap stitching
        foreach ([$cy - 0.34 * $s, $cy + 0.34 * $s] as $yy) {
            $c->line($cx - 0.11 * $s, $yy, $cx + 0.11 * $s, $yy, [255, 255, 255], 1.5, 0.35);
        }
    }

    if ($family === 'belt') {
        // buckle
        $c->roundRect(
            (int) ($cx - 0.13 * $s),
            (int) ($cy - 0.15 * $s),
            (int) ($cx + 0.15 * $s),
            (int) ($cy + 0.15 * $s),
            (int) max(3, 0.03 * $s),
            [205, 175, 95],
            1.0
        );
        $c->roundRect(
            (int) ($cx - 0.08 * $s),
            (int) ($cy - 0.09 * $s),
            (int) ($cx + 0.10 * $s),
            (int) ($cy + 0.09 * $s),
            (int) max(2, 0.02 * $s),
            $tone,
            1.0
        );
        $c->line($cx + 0.02 * $s, $cy - 0.07 * $s, $cx + 0.02 * $s, $cy + 0.07 * $s, [205, 175, 95], 3, 1.0);
        // size holes down the tail
        for ($i = 1; $i <= 3; $i++) {
            $c->circle($cx - (0.13 + 0.09 * $i) * $s, $cy, 0.022 * $s, $dark, 0.65);
        }
    }

    if ($family === 'scarf') {
        // fringe
        for ($i = 0; $i < 9; $i++) {
            $fx = $cx - 0.30 * $s + $i * 0.075 * $s;
            $c->line($fx, $cy + 0.44 * $s, $fx, $cy + 0.51 * $s, $dark, 2, 0.55);
        }
        // folds
        foreach ([-0.12, 0.06] as $off) {
            $c->line($cx + $off * $s, $cy - 0.40 * $s, $cx + $off * 1.4 * $s, $cy + 0.42 * $s, $dark, 2, 0.20);
        }
    }

    if ($family === 'skirt') {
        // waistband
        $c->rect(
            (int) ($cx - 0.18 * $s),
            (int) ($cy - 0.48 * $s),
            (int) ($cx + 0.18 * $s),
            (int) ($cy - 0.38 * $s),
            mixRgb($tone, [16, 18, 24], 0.28),
            0.9
        );
        // pleats
        foreach ([-0.28, -0.14, 0, 0.14, 0.28] as $off) {
            $c->line(
                $cx + $off * 0.55 * $s,
                $cy - 0.36 * $s,
                $cx + $off * $s,
                $cy + 0.44 * $s,
                $dark,
                max(1.5, $size / 300),
                0.30
            );
        }
    }

    // size ticks, top-left
    $ticks = min(10, max(1, $sizeCount));
    for ($i = 0; $i < $ticks; $i++) {
        $c->roundRect(
            (int) ($size * 0.06) + $i * (int) ($size * 0.028),
            (int) ($size * 0.055),
            (int) ($size * 0.06) + $i * (int) ($size * 0.028) + (int) ($size * 0.016),
            (int) ($size * 0.115),
            5,
            $dark,
            0.35
        );
    }

    // colour chips, bottom
    $chips = array_slice($colours, 0, 8);
    $count = max(1, count($chips));
    $chipW = (int) ($size * 0.075);
    $gap = (int) ($size * 0.022);
    $totalW = $count * $chipW + ($count - 1) * $gap;
    $startX = (int) (($size - $totalW) / 2);
    $chipY = (int) ($size * 0.855);
    foreach ($chips as $i => $hex) {
        $x = $startX + $i * ($chipW + $gap);
        $c->roundRect($x, $chipY, $x + $chipW, $chipY + (int) ($size * 0.075), 8, [255, 255, 255], 0.95);
        $c->roundRect(
            $x + 3,
            $chipY + 3,
            $x + $chipW - 3,
            $chipY + (int) ($size * 0.075) - 3,
            6,
            hexToRgb($hex),
            1.0
        );
    }
    return $c;
}

/** 2 — the colourway board: one card per colour. */
function renderColours(int $size, array $main, array $colours, bool $variantTwo = false): PngCanvas
{
    $c = newBackdrop($size, $main);
    $dark = mixRgb($main, [16, 18, 24], 0.55);
    $list = $colours ?: [$main];
    $list = array_slice($list, 0, 12);
    if ($variantTwo) {
        $list = array_reverse($list);
    }
    $cols = count($list) > 4 ? 3 : 2;
    $rows = (int) ceil(count($list) / $cols);
    $padX = (int) ($size * 0.075);
    $padY = (int) ($size * 0.10);
    $gap = (int) ($size * 0.035);
    $cardW = (int) (($size - 2 * $padX - ($cols - 1) * $gap) / $cols);
    $cardH = (int) (($size - 2 * $padY - ($rows - 1) * $gap) / $rows);

    foreach ($list as $i => $hex) {
        $r = intdiv($i, $cols);
        $col = $i % $cols;
        $x = $padX + $col * ($cardW + $gap);
        $y = $padY + $r * ($cardH + $gap);
        $c->roundRect($x, $y, $x + $cardW, $y + $cardH, (int) ($size * 0.035), [255, 255, 255], 0.92);
        $rgb = hexToRgb($hex);
        $inset = (int) ($size * 0.022);
        $c->roundRect($x + $inset, $y + $inset, $x + $cardW - $inset, $y + $cardH - $inset, (int) ($size * 0.025), $rgb, 1.0);
        // subtle sheen
        $c->rect($x + $inset, $y + $inset, $x + $cardW - $inset, $y + $inset + (int) ($cardH * 0.22), [255, 255, 255], 0.10);
        $c->roundRect($x, $y, $x + $cardW, $y + $cardH, (int) ($size * 0.035), $dark, 0.0);
    }
    return $c;
}

/** 3 — fabric close-up: woven texture in the garment colour. */
function renderFabric(int $size, array $main, bool $variantTwo = false): PngCanvas
{
    $tone = garmentTone($main);
    $c = new PngCanvas($size, $size);
    $c->verticalGradient(
        mixRgb($tone, [255, 255, 255], $variantTwo ? 0.55 : 0.68),
        mixRgb($tone, [255, 255, 255], $variantTwo ? 0.34 : 0.46)
    );
    $weave = mixRgb($tone, [255, 255, 255], 0.30);
    $shade = mixRgb($tone, [20, 22, 30], 0.28);
    $step = (int) max(8, $size / 34);
    $thick = max(1.0, $size / 420);

    for ($x = -$size; $x < $size * 2; $x += $step) {
        $c->line($x, 0, $x + $size, $size, $weave, $thick, 0.55);
    }
    for ($x = 0; $x < $size * 3; $x += $step) {
        $c->line($x, 0, $x - $size, $size, $shade, $thick, 0.35);
    }

    // hem band
    $bandY = (int) ($size * ($variantTwo ? 0.56 : 0.72));
    $bandH = (int) ($size * 0.055);
    $c->rect(0, $bandY, $size - 1, $bandY + $bandH, $shade, 0.22);
    $c->rect(0, $bandY, $size - 1, $bandY + 2, [255, 255, 255], 0.28);

    // stitch line
    for ($x = 0; $x < $size; $x += $step) {
        $c->line($x, $bandY + (int) ($bandH * 0.5), $x + (int) ($step * 0.5), $bandY + (int) ($bandH * 0.5), [255, 255, 255], 2, 0.5);
    }
    return $c;
}

/* ============================================================
   Seed the gallery
   ============================================================ */

$backend = dirname(__DIR__);
require $backend . '/helpers/Env.php';
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);
DB::boot(require $backend . '/config/database.php');

$companyId = (int) DB::fetch('SELECT MIN(id) c FROM companies')['c'];
$user = DB::fetch('SELECT * FROM users WHERE company_id = ? AND status = "active" ORDER BY id LIMIT 1', [$companyId]);
$branchId = (int) DB::fetch('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'];
$locationId = (int) DB::fetch('SELECT id FROM locations WHERE company_id = ? ORDER BY id LIMIT 1', [$companyId])['id'];
$_SESSION = [
    'user' => $user,
    'context' => ['company_id' => $companyId, 'branch_id' => $branchId, 'location_id' => $locationId],
    'permissions' => ['*'],
    'branch_ids' => [$branchId],
    'location_ids' => [$locationId],
];

$SIZE = 448;
$dir = $backend . '/storage/uploads/products';
if (!is_dir($dir)) {
    mkdir($dir, 0775, true);
}

$products = DB::fetchAll(
    'SELECT p.id, p.sku, p.name, p.variant_mode, COALESCE(c.name, "") category
     FROM products p LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.company_id = ? ORDER BY p.id',
    [$companyId]
);

$imageService = new ProductImageService();
$made = 0;
$skipped = 0;

// Optional CLI filters:
//   --only=20,22,31  re-render just these product ids
//   --force          replace the pictures those products already have
$only = [];
$force = false;
foreach (array_slice($argv, 1) as $arg) {
    if (preg_match('/^--only=(.+)$/', $arg, $m)) {
        $only = array_values(array_filter(array_map('intval', explode(',', $m[1]))));
    } elseif ($arg === '--force') {
        $force = true;
    }
}
if ($only) {
    $products = array_values(array_filter(
        $products,
        static fn(array $p): bool => in_array((int) $p['id'], $only, true)
    ));
    echo 'Re-rendering ' . count($products) . ' selected product(s)' . ($force ? ' (replacing existing)' : '') . "\n";
}

foreach ($products as $p) {
    $productId = (int) $p['id'];
    $already = (int) (DB::fetch('SELECT COUNT(*) c FROM product_images WHERE product_id = ?', [$productId])['c'] ?? 0);
    if ($already > 0) {
        if (!$force) {
            $skipped++;
            continue;
        }
        // Drop the old rows and their files before drawing again.
        foreach (DB::fetchAll('SELECT file_path FROM product_images WHERE product_id = ?', [$productId]) as $old) {
            $oldFile = $backend . '/storage/uploads/' . $old['file_path'];
            if (is_file($oldFile)) {
                @unlink($oldFile);
            }
        }
        DB::execute('DELETE FROM product_images WHERE product_id = ?', [$productId]);
    }

    $rows = DB::fetchAll(
        'SELECT DISTINCT c.hex_code, c.name, c.sort_order
         FROM product_variants pv JOIN colors c ON c.id = pv.color_id
         WHERE pv.product_id = ? AND c.hex_code IS NOT NULL
         ORDER BY c.sort_order',
        [$productId]
    );
    $hexes = [];
    foreach ($rows as $r) {
        $hexes[] = (string) $r['hex_code'];
    }
    $sizeCount = (int) (DB::fetch(
        'SELECT COUNT(DISTINCT size_id) c FROM product_variants WHERE product_id = ? AND size_id IS NOT NULL',
        [$productId]
    )['c'] ?? 0);

    $main = hexToRgb($hexes[0] ?? null);
    $second = hexToRgb($hexes[1] ?? ($hexes[0] ?? null));
    $family = garmentFamily((string) $p['category'], (string) $p['sku'], (string) $p['name']);

    // 1 front · 2 colourways · 3 fabric · 4 second colourway / fabric angle
    $renders = [
        ['shot' => 'front',  'alt' => 'Front view',      'canvas' => renderFront($SIZE, $main, $hexes, $family, $sizeCount)],
        ['shot' => 'colors', 'alt' => 'Available colours', 'canvas' => renderColours($SIZE, $main, $hexes)],
        ['shot' => 'fabric', 'alt' => 'Fabric detail',   'canvas' => renderFabric($SIZE, $main)],
        ['shot' => 'alt',    'alt' => 'Second colourway', 'canvas' => count($hexes) > 1
            ? renderFront($SIZE, $second, array_reverse($hexes), $family, $sizeCount)
            : renderFabric($SIZE, $main, true)],
    ];

    $order = 0;
    foreach ($renders as $i => $shot) {
        $name = 'p' . $productId . '-' . $shot['shot'] . '-' . bin2hex(random_bytes(4)) . '.png';
        if (!$shot['canvas']->save($dir . '/' . $name)) {
            echo "  ! could not write {$name}\n";
            continue;
        }
        DB::insert('product_images', [
            'company_id' => $companyId,
            'product_id' => $productId,
            'file_path' => 'products/' . $name,
            'alt_text' => $p['name'] . ' — ' . $shot['alt'],
            'sort_order' => $order,
            'is_primary' => $i === 0 ? 1 : 0,
            'created_by' => Context::userId(),
        ]);
        $order++;
        $made++;
    }

    $imageService->syncPrimary($productId);
    echo "  #{$productId} {$p['sku']} — {$p['name']} ({$family}, " . count($hexes) . " colours)\n";
}

$total = DB::fetch(
    'SELECT COUNT(*) images, COUNT(DISTINCT product_id) products FROM product_images WHERE company_id = ?',
    [$companyId]
);
$withImage = (int) (DB::fetch(
    'SELECT COUNT(*) c FROM products WHERE company_id = ? AND image_path IS NOT NULL',
    [$companyId]
)['c'] ?? 0);

echo "\nImages written : {$made}" . ($skipped ? " (skipped {$skipped} products that already had pictures)" : '') . "\n";
echo "Gallery rows   : {$total['images']} across {$total['products']} products\n";
echo "products.image_path set : {$withImage}\n";
