<?php

/**
 * Copy to settings.local.php (not committed).
 * Production credentials for database `seven12`.
 */
return [
    'debug' => false,
    'db' => [
        'connection' => 'seven12',
        'connections' => [
            'seven12' => [
                'host' => 'localhost',
                'port' => '3306',
                'name' => 'seven12',
                'user' => 'YOUR_DB_USER',
                'pass' => 'YOUR_DB_PASSWORD',
                'charset' => 'utf8mb4',
            ],
        ],
    ],
];
