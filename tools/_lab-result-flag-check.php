<?php

/**
 * SEVEN12 — laboratory result flag check.
 *
 * A result outside its reference range is a finding, not a data error: it is
 * saved and flagged. `LaboratoryService::resultFlag()` is the one place that
 * decides the flag, so the order page, the printed report and every other
 * reader agree on it. This script pins that classification down:
 *
 *   • numeric results are compared with the bounds of their reference range
 *     (`70 – 110`, `< 5`, `> 40`, thousands separators allowed);
 *   • qualitative results (`Positive`, `Reactive`, `Growth: E. coli`) are
 *     abnormal only when the reference expects a negative/normal answer;
 *   • a narrative reference (`See report`) or a missing one never invents a flag;
 *   • the flag is exposed to the UI and the badge has a style of its own.
 *
 * No database is touched — the classifier is pure.
 *
 *   php tools/_lab-result-flag-check.php
 */

$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

$checks = [];
$failures = 0;
function check(string $label, $ok, string $detail = ''): void
{
    global $checks, $failures;
    $checks[] = $ok;
    if (!$ok) {
        $failures++;
    }
    echo ($ok ? '  PASS ' : '  FAIL ') . $label . ($detail !== '' ? '  — ' . $detail : '') . "\n";
}

$flags = [
    // [result, reference, expected flag, why]
    ['118', '70 – 110', 'high', 'above a hyphenated range with en dash'],
    ['64', '70 – 110', 'low', 'below a hyphenated range'],
    ['90', '70-110', 'none', 'inside the range'],
    ['110', '70-110', 'none', 'equal to the upper bound'],
    ['70', '70-110', 'none', 'equal to the lower bound'],
    ['5.5', '< 5', 'high', 'above a less-than bound'],
    ['4.9', '< 5', 'none', 'inside a less-than bound'],
    ['39', '> 40', 'low', 'below a greater-than bound'],
    ['42', '> 40', 'none', 'inside a greater-than bound'],
    ['1,200', '70-110', 'high', 'thousands separator is not a decimal'],
    ['> 1000', '0 – 5', 'high', 'the comparator is not part of the number'],
    ['12.5', 'H 13.0 - 17.0 g/dL', 'low', 'unit and label around the range'],
    ['Positive', 'Negative', 'abnormal', 'qualitative positive against negative'],
    ['Reactive', 'Non-reactive', 'abnormal', 'reactive against non-reactive'],
    ['Growth: E. coli', 'No growth', 'abnormal', 'growth against no growth'],
    ['Negative', 'Negative', 'none', 'qualitative answer matches its reference'],
    ['Non-reactive', 'Non-reactive', 'none', 'non-reactive is not caught by "reactive"'],
    ['No growth', 'No growth', 'none', 'no growth matches its reference'],
    ['Not detected', 'Negative', 'none', 'a negative answer is not abnormal'],
    ['+', 'Negative', 'none', 'a bare symbol is left alone'],
    ['20', 'Negative', 'none', 'a number against a narrative reference'],
    ['Positive', '', 'none', 'no reference, no flag'],
    ['', '70-110', 'none', 'no result, no flag'],
    ['See report', 'Normal', 'none', 'narrative results are never flagged'],
    ['Pending', 'Normal', 'none', 'a non-answer is not a finding'],
];

foreach ($flags as [$value, $reference, $expected, $why]) {
    $got = LaboratoryService::resultFlag(['result_value' => $value, 'reference_range' => $reference]);
    check(
        sprintf('result %-17s vs %-18s → %s', '"' . $value . '"', '"' . $reference . '"', $expected),
        $got === ($expected === 'none' ? '' : $expected),
        'got "' . $got . '" (' . $why . ')'
    );
}

$bounds = [
    ['70 – 110', 70.0, 110.0],
    ['0-5', 0.0, 5.0],
    ['< 5', null, 5.0],
    ['> 40', 40.0, null],
    ['H 13.0 - 17.0 g/dL', 13.0, 17.0],
];
foreach ($bounds as [$reference, $min, $max]) {
    $got = LaboratoryService::referenceBounds($reference);
    check(
        sprintf('reference "%-18s" → min %s / max %s', $reference, $min === null ? '—' : (string) $min, $max === null ? '—' : (string) $max),
        $got !== null
            && array_key_exists('min', $got) === ($min !== null)
            && array_key_exists('max', $got) === ($max !== null)
            && ($min === null || abs($got['min'] - $min) < 0.0001)
            && ($max === null || abs($got['max'] - $max) < 0.0001),
        'got ' . json_encode($got)
    );
}
foreach (['Negative', 'No growth', 'See report', ''] as $reference) {
    check('reference "' . $reference . '" has no numeric bounds', LaboratoryService::referenceBounds($reference) === null);
}

// ---- wiring: the flag must reach the page, and the page must render it ----

$root = dirname(__DIR__);
$service = (string) file_get_contents($root . '/backend/services/LaboratoryService.php');
$page = (string) file_get_contents($root . '/frontend/assets/js/pages/clinic-lab.js');
$css = (string) file_get_contents($root . '/frontend/assets/css/app.css');

check(
    'order payload carries result_flag',
    substr_count($service, "'result_flag'] = self::resultFlag(") === 2,
    'expected getOrder() and resultsForPatient(), found ' . substr_count($service, "'result_flag'] = self::resultFlag(")
);
check('page reads the server flag first', str_contains($page, 'item?.result_flag'));
check('page maps low/high/abnormal to one badge class', str_contains($page, 'function labFlagClass(') && str_contains($page, "return 'abnormal';"));
check('page explains the badge on hover', str_contains($page, 'function labFlagTitle('));
check('abnormal badge has a style', str_contains($css, '.lab-result-flag.is-abnormal'));
check('printed report styles the abnormal badge', str_contains($page, '.lab-rep-flag.is-abnormal'));
check('no badge still branches on a single flag letter', !str_contains($page, "flag === 'H' ? 'high' : 'low'"));

$total = count($checks);
$passed = $total - $failures;
echo "\n{$passed}/{$total} checks passed.\n";
echo $failures === 0 ? "OK lab-result-flag-check\n" : "FAILED lab-result-flag-check\n";
exit($failures === 0 ? 0 : 1);
