<?php
/**
 * Abu Hurayra theme (app.css) + Seven12 clinic-only CSS overlay.
 */
$bak = __DIR__ . '/app.seven12.bak.css';
$abu = 'C:/xampp/htdocs/abuHurayraPharmacy/frontend/assets/css/app.css';
$out = __DIR__ . '/../frontend/assets/css/app.css';

if (!is_file($bak)) {
    copy($out, $bak);
    echo "Backed up seven12 app.css\n";
}

$base = file_get_contents($abu);
if ($base === false) {
    fwrite(STDERR, "Cannot read abu app.css\n");
    exit(1);
}

$old = file_get_contents($bak);
$lines = preg_split("/\r\n|\n|\r/", $old);
$extract = function (int $start1, int $end1) use ($lines): string {
    return implode("\n", array_slice($lines, $start1 - 1, $end1 - $start1 + 1));
};

$clinic = "\n\n/* ============================================================\n   Seven12 clinic layer (preserved from pre-merge theme)\n   ============================================================ */\n";
$clinic .= $extract(1070, 1090) . "\n";
$clinic .= $extract(3155, 3165) . "\n";
$clinic .= $extract(3836, count($lines)) . "\n";

file_put_contents($out, rtrim($base) . $clinic);
echo "Wrote themed app.css (" . strlen($base) . " + clinic " . strlen($clinic) . " bytes)\n";
