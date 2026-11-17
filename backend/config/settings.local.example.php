<?php

/**
 * Copy to settings.local.php (not committed).
 * Override credentials per hospital; each `name` must stay on its own database.
 */
return [
    'debug' => false,
    'db' => [
        'connection' => 'daryeel_hospital',
        'connections' => [
            'daryeel_hospital' => [
                'host' => 'localhost',
                'port' => '3306',
                'name' => 'Daryeel_Hospital',
                'user' => 'YOUR_DB_USER',
                'pass' => 'YOUR_DB_PASSWORD',
                'charset' => 'utf8mb4',
            ],
            'weylow_hospital' => [
                'host' => 'localhost',
                'port' => '3306',
                'name' => 'Weylow_Hospital',
                'user' => 'YOUR_DB_USER',
                'pass' => 'YOUR_DB_PASSWORD',
                'charset' => 'utf8mb4',
            ],
            'alla_aamin_hospital' => [
                'host' => 'localhost',
                'port' => '3306',
                'name' => 'Alla_Aamin_Hospital',
                'user' => 'YOUR_DB_USER',
                'pass' => 'YOUR_DB_PASSWORD',
                'charset' => 'utf8mb4',
            ],
            'idamn_pharmacy' => [
                'host' => 'localhost',
                'port' => '3306',
                'name' => 'idamn_pharmacy',
                'user' => 'YOUR_DB_USER',
                'pass' => 'YOUR_DB_PASSWORD',
                'charset' => 'utf8mb4',
            ],
        ],
    ],
];
