<?php

class Request
{
    public string $method;
    public string $path;
    public array $query;
    public array $body;
    public array $files;
    public array $headers;

    public function __construct()
    {
        $this->method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        $uri = $this->resolveApiPath();
        $this->path = '/' . trim($uri, '/');
        if ($this->path !== '/') {
            $this->path = rtrim($this->path, '/');
        }
        $this->query = $_GET;
        $this->files = $_FILES;
        $this->headers = function_exists('getallheaders') ? (getallheaders() ?: []) : [];
        $raw = file_get_contents('php://input') ?: '';
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            $this->body = $decoded;
        } else {
            $this->body = $_POST;
        }
    }

    private function resolveApiPath(): string
    {
        $candidates = [
            (string) ($_SERVER['HTTP_X_ORIGINAL_PATH'] ?? ''),
            (string) ($_SERVER['THE_REQUEST'] ?? ''),
            (string) ($_SERVER['REQUEST_URI'] ?? ''),
            (string) ($_SERVER['REDIRECT_API_PATH'] ?? ''),
            (string) ($_SERVER['API_PATH'] ?? ''),
            (string) ($_SERVER['PATH_INFO'] ?? ''),
            (string) ($_SERVER['REDIRECT_URL'] ?? ''),
        ];
        foreach ($candidates as $probe) {
            $path = parse_url($probe, PHP_URL_PATH);
            if (!is_string($path) || $path === '') {
                if (preg_match('#(/api/v1(?:/[^?\s]*)?)#', $probe, $m)) {
                    return $m[1];
                }
                continue;
            }
            if (preg_match('#(/api/v1(?:/.*)?)#', $path, $m)) {
                return $m[1];
            }
        }

        $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $script = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? ''));
        if ($script !== '/' && str_starts_with($uri, $script)) {
            $uri = substr($uri, strlen($script)) ?: '/';
        }
        return preg_replace('#/index\.php#', '', $uri) ?: $uri;
    }

    public function input(string $key, $default = null)
    {
        return $this->body[$key] ?? $this->query[$key] ?? $default;
    }

    public function all(): array
    {
        return array_merge($this->query, $this->body);
    }

    public function header(string $name, $default = null)
    {
        foreach ($this->headers as $k => $v) {
            if (strcasecmp($k, $name) === 0) {
                return $v;
            }
        }
        $serverKey = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        return $_SERVER[$serverKey] ?? $default;
    }

    public function ip(): string
    {
        return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    }

    public function userAgent(): string
    {
        return substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 250);
    }
}
