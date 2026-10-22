<?php
$git = file_get_contents(__DIR__ . '/more.seven12.git.js');
if (!preg_match('/Pages\.cashClosing = async function \(\) \{[\s\S]*?\n\};\n(?=\nPages\.|\nwindow\.|$)/', $git, $m)) {
    // fallback: greedy until next Pages. at column 0
    if (!preg_match('/Pages\.cashClosing = async function \(\) \{[\s\S]*?\n\};/', $git, $m)) {
        fwrite(STDERR, "cashClosing block not found\n");
        exit(1);
    }
}
$target = __DIR__ . '/../frontend/assets/js/pages/more.js';
$cur = file_get_contents($target);
if (str_contains($cur, 'Pages.cashClosing')) {
    echo "already present\n";
    exit(0);
}
file_put_contents($target, rtrim($cur) . "\n\n" . trim($m[0]) . "\n");
echo "restored cashClosing\n";
