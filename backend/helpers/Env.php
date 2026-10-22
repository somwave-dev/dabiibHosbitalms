<?php

class Env
{
    public static function load(string $path, bool $overwrite = false): void
    {
        if (!is_file($path)) {
            return;
        }
        $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        foreach ($lines as $line) {
            $line = trim($line);
            if ($line === '' || $line[0] === '#') {
                continue;
            }
            if (!str_contains($line, '=')) {
                continue;
            }
            [$key, $value] = explode('=', $line, 2);
            $key = trim($key);
            $value = trim($value);
            if ((str_starts_with($value, '"') && str_ends_with($value, '"'))
                || (str_starts_with($value, "'") && str_ends_with($value, "'"))) {
                $value = substr($value, 1, -1);
            }
            if ($overwrite || getenv($key) === false) {
                putenv($key . '=' . $value);
                $_ENV[$key] = $value;
                $_SERVER[$key] = $value;
            }
        }
    }

    /**
     * Load one .env per site (main domain and subdomain each have their own file).
     *
     * @return list<string> path loaded, or empty
     */
    public static function loadProject(string $backendDir): array
    {
        $backendDir = rtrim(str_replace('\\', '/', $backendDir), '/');
        $root = dirname($backendDir);
        $candidates = [];
        if (!empty($_SERVER['DOCUMENT_ROOT'])) {
            $doc = rtrim(str_replace('\\', '/', (string) $_SERVER['DOCUMENT_ROOT']), '/');
            $candidates[] = $doc . '/.env';
        }
        $candidates[] = $root . '/.env';
        $candidates[] = $backendDir . '/.env';

        $seen = [];
        foreach ($candidates as $path) {
            if (isset($seen[$path])) {
                continue;
            }
            $seen[$path] = true;
            if (is_file($path)) {
                self::load($path);
                return [$path];
            }
        }

        return [];
    }
}
