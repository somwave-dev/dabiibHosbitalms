<?php
/**
 * Merge seven12 GL/clinic report pieces into Abu-based ReportService.
 * Run: php tools/merge-report-service-seven12.php
 */
$bak = file_get_contents(__DIR__ . '/ReportService.seven12.bak.php');
$abu = file_get_contents(__DIR__ . '/../backend/services/ReportService.php');
if ($bak === false || $abu === false) {
    fwrite(STDERR, "Missing files\n");
    exit(1);
}

function sliceLines(string $src, int $start1, int $end1): string
{
    $lines = preg_split("/\r\n|\n|\r/", $src);
    $slice = array_slice($lines, $start1 - 1, $end1 - $start1 + 1);
    return implode("\n", $slice);
}

function replaceMethod(string $haystack, string $name, string $replacement): string
{
    $pattern = '/    private function ' . preg_quote($name, '/') . '\([^)]*\): array\s*\{.*?\n    \}\n/s';
    if (!preg_match($pattern, $haystack)) {
        fwrite(STDERR, "Method not found for replace: $name\n");
        return $haystack;
    }
    return preg_replace($pattern, $replacement . "\n", $haystack, 1);
}

// --- catalog patches ---
$abu = str_replace(
    "            ['key' => 'overview', 'label' => 'Overview', 'icon' => 'speedometer2', 'reports' => [\n                ['key' => 'daily_report', 'label' => 'Daily operations (admin)', 'dated' => true, 'layout' => 'daily'],\n                ['key' => 'overview', 'label' => 'Accounting dashboard', 'dated' => true, 'layout' => 'dashboard'],\n            ]],",
    "            ['key' => 'overview', 'label' => 'Overview', 'icon' => 'speedometer2', 'reports' => [\n                ['key' => 'daily_closing', 'label' => 'Daily report', 'dated' => true, 'layout' => 'daily'],\n                ['key' => 'daily_report', 'label' => 'Daily operations (admin)', 'dated' => true, 'layout' => 'daily'],\n                ['key' => 'overview', 'label' => 'Accounting dashboard', 'dated' => true, 'layout' => 'dashboard'],\n            ]],",
    $abu
);

$abu = str_replace(
    "            ['key' => 'finance', 'label' => 'Finance', 'icon' => 'clipboard-data', 'reports' => [\n                ['key' => 'pnl', 'label' => 'Profit & Loss', 'dated' => true, 'layout' => 'statement'],\n                ['key' => 'gross_profit', 'label' => 'Gross profit', 'dated' => true, 'layout' => 'statement'],",
    "            ['key' => 'finance', 'label' => 'Finance', 'icon' => 'clipboard-data', 'reports' => [\n                ['key' => 'pnl', 'label' => 'Profit & Loss', 'dated' => true, 'layout' => 'statement'],\n                ['key' => 'today_profit', 'label' => 'Today profit', 'dated' => true, 'layout' => 'statement'],\n                ['key' => 'monthly_summary', 'label' => 'Monthly summary', 'dated' => true, 'layout' => 'dashboard'],\n                ['key' => 'gross_profit', 'label' => 'Gross profit', 'dated' => true, 'layout' => 'statement'],\n                ['key' => 'accounting_health', 'label' => 'Accounting health check', 'dated' => true],",
    $abu
);

$abu = str_replace(
    "            ['key' => 'customers', 'label' => 'Customers / Receivables', 'icon' => 'people', 'reports' => [\n                ['key' => 'customer_summary', 'label' => 'Customer summary', 'dated' => true, 'filters' => ['customer', 'search']],\n                ['key' => 'customer_balance', 'label' => 'Customer balance', 'dated' => false, 'filters' => ['customer', 'search']],\n                ['key' => 'customer_statement', 'label' => 'Customer statement', 'dated' => true, 'filters' => ['customer', 'search']],",
    "            ['key' => 'customers', 'label' => 'Patients / Receivables', 'icon' => 'people', 'reports' => [\n                ['key' => 'customer_summary', 'label' => 'Patient summary', 'dated' => true, 'filters' => ['customer', 'search']],\n                ['key' => 'customer_balance', 'label' => 'Patient balance', 'dated' => false, 'filters' => ['customer', 'search']],\n                ['key' => 'customer_statement', 'label' => 'Patient statement', 'dated' => true, 'filters' => ['customer', 'search']],",
    $abu
);

$abu = str_replace(
    "                ['key' => 'customer_payments', 'label' => 'Customer payments', 'dated' => true, 'filters' => ['customer']],",
    "                ['key' => 'customer_payments', 'label' => 'Patient payments', 'dated' => true, 'filters' => ['customer']],",
    $abu
);

// --- run() match ---
$abu = str_replace(
    "        \$out = match (\$type) {\n            'daily_report' => \$this->dailyReport(\$ctx),",
    "        \$out = match (\$type) {\n            'daily_closing' => \$this->dailyClosing(\$ctx),\n            'daily_report' => \$this->dailyReport(\$ctx),",
    $abu
);

$abu = str_replace(
    "            'pnl' => \$this->pnl(\$ctx),\n            'balance_sheet' => \$this->balanceSheet(\$ctx),",
    "            'pnl' => \$this->pnl(\$ctx),\n            'today_profit' => \$this->todayProfit(\$ctx),\n            'monthly_summary' => \$this->monthlySummary(\$ctx),\n            'accounting_health' => ReportAccounting::accountingHealth(\$ctx),\n            'balance_sheet' => \$this->balanceSheet(\$ctx),",
    $abu
);

// --- methods from seven12 backup (1-based line numbers) ---
$overview = sliceLines($bak, 595, 634);
$dailyClosing = sliceLines($bak, 636, 766);
$dailyReport = sliceLines($bak, 769, 1041);
$todayProfit = sliceLines($bak, 1086, 1104);
$monthlySummary = sliceLines($bak, 1106, 1121);
$balanceSheet = sliceLines($bak, 1123, 1175);

$abu = replaceMethod($abu, 'overview', $overview);
$abu = replaceMethod($abu, 'dailyReport', $dailyReport);
$abu = replaceMethod($abu, 'balanceSheet', $balanceSheet);

// Insert new methods before dailyReport if dailyClosing missing
if (!str_contains($abu, 'function dailyClosing')) {
    $abu = str_replace(
        "    /** One-screen ops summary:",
        $dailyClosing . "\n\n    /** One-screen ops summary:",
        $abu
    );
}
if (!str_contains($abu, 'function todayProfit')) {
    $abu = str_replace(
        "    private function pnl(array \$ctx): array",
        $todayProfit . "\n\n    private function pnl(array \$ctx): array",
        $abu
    );
}
if (!str_contains($abu, 'function monthlySummary')) {
    $abu = str_replace(
        "    private function pnl(array \$ctx): array",
        $monthlySummary . "\n\n    private function pnl(array \$ctx): array",
        $abu
    );
}

file_put_contents(__DIR__ . '/../backend/services/ReportService.php', $abu);
echo "ReportService merged OK\n";
