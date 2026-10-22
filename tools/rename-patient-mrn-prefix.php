<?php

/**
 * Renumber patient medical record numbers from MRN-00001 to PAT-00001.
 *
 * Only the prefix changes; the running number is kept so printed files and
 * existing references still line up. The document sequence is repointed too,
 * otherwise DocumentNumber::next() would keep the old prefix from the DB row.
 *
 *   php tools/rename-patient-mrn-prefix.php           # dry run
 *   php tools/rename-patient-mrn-prefix.php --apply   # execute
 */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("CLI only\n");
}

$apply = in_array('--apply', $argv ?? [], true);
$backend = dirname(__DIR__) . '/backend';
require $backend . '/helpers/Env.php';
Env::loadProject(dirname(__DIR__));
require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

$cfg = require $backend . '/config/database.php';
DB::boot($cfg);

const OLD_PREFIX = 'MRN-';
const NEW_PREFIX = 'PAT-';

$rows = DB::fetchAll(
    "SELECT id, company_id, mrn FROM patients WHERE mrn LIKE ? ORDER BY id",
    [OLD_PREFIX . '%']
);

fwrite(STDOUT, 'Database: ' . ($cfg['name'] ?? 'unknown') . "\n");
fwrite(STDOUT, 'Patients to rename: ' . count($rows) . "\n");
foreach ($rows as $row) {
    fwrite(STDOUT, sprintf(
        "  #%d  %s  ->  %s\n",
        (int) $row['id'],
        $row['mrn'],
        NEW_PREFIX . substr((string) $row['mrn'], strlen(OLD_PREFIX))
    ));
}

$seq = DB::fetchAll(
    "SELECT id, prefix, next_number FROM document_sequences WHERE doc_type = 'MRN' ORDER BY id"
);
foreach ($seq as $s) {
    fwrite(STDOUT, sprintf("Sequence #%d: prefix %s, next %d\n", (int) $s['id'], (string) $s['prefix'], (int) $s['next_number']));
}

if (!$apply) {
    fwrite(STDOUT, "\nDRY RUN — pass --apply to rename (take a backup first).\n");
    exit(0);
}

$renamed = 0;
DB::transaction(function () use ($rows, &$renamed): void {
    foreach ($rows as $row) {
        $new = NEW_PREFIX . substr((string) $row['mrn'], strlen(OLD_PREFIX));
        $clash = DB::fetch(
            'SELECT id FROM patients WHERE company_id = ? AND mrn = ? AND id <> ?',
            [(int) $row['company_id'], $new, (int) $row['id']]
        );
        if ($clash) {
            fwrite(STDERR, sprintf("Skipped #%d: %s already belongs to #%d\n", (int) $row['id'], $new, (int) $clash['id']));
            continue;
        }
        DB::update('patients', ['mrn' => $new], 'id = ?', [(int) $row['id']]);
        $renamed++;
    }
    DB::update(
        'document_sequences',
        ['prefix' => NEW_PREFIX],
        "doc_type = 'MRN' AND prefix = ?",
        [OLD_PREFIX]
    );
});

fwrite(STDOUT, "\nRenamed {$renamed} patient record(s). Sequence prefix is now " . NEW_PREFIX . "\n");
