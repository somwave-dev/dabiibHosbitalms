<?php

/**
 * SEVEN12 — reports catalogue probe.
 *
 * reportService::catalog() feeds the #/reports menu. A key listed in more than
 * one group used to paint the same sheet twice (Batch stock under Inventory and
 * Medicines, profitability under Medicines and Profitability, …), so the menu
 * looked duplicated. This probe prints the catalogue shape and every repeated
 * key so the frontend dedupe (reports.js) can be reasoned about.
 *
 *   php tools/_reports-catalog-check.php
 */

require dirname(__DIR__) . '/backend/services/ReportService.php';

$groups = (new ReportService())->catalog();

$seen = [];
$dupes = [];
$total = 0;
foreach ($groups as $g) {
    foreach (($g['reports'] ?? []) as $r) {
        $total++;
        $key = (string) ($r['key'] ?? '');
        if ($key === '') {
            continue;
        }
        if (isset($seen[$key])) {
            $dupes[] = $key . '  (' . $seen[$key] . ' -> ' . ($g['key'] ?? '?') . ')';
        } else {
            $seen[$key] = (string) ($g['key'] ?? '?');
        }
    }
}

printf("groups: %d   report entries: %d   unique keys: %d\n", count($groups), $total, count($seen));
foreach ($groups as $g) {
    printf("  %-22s %2d  %s\n", $g['key'] ?? '?', count($g['reports'] ?? []), $g['label'] ?? '');
}
echo $dupes ? "\nrepeated keys (" . count($dupes) . "):\n  " . implode("\n  ", $dupes) . "\n"
    : "\nno repeated keys\n";

// Every key must be routable: #/reports/<group>/<key>.
$missing = [];
foreach ($groups as $g) {
    foreach (($g['reports'] ?? []) as $r) {
        if (!isset($r['key'], $r['label'])) {
            $missing[] = ($g['key'] ?? '?') . '/' . json_encode($r);
        }
    }
}
echo $missing ? "incomplete entries:\n  " . implode("\n  ", $missing) . "\n" : "all entries carry key + label\n";
exit($missing ? 1 : 0);
