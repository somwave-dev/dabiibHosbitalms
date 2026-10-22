<?php

class Router
{
    private array $routes = [];

    public function add(string $method, string $pattern, $handler, array $options = []): void
    {
        $this->routes[] = [
            'method' => strtoupper($method),
            'pattern' => $pattern,
            'handler' => $handler,
            'auth' => $options['auth'] ?? true,
            'permission' => $options['permission'] ?? null,
            'params' => $options['params'] ?? [],
        ];
    }

    public function get(string $pattern, $handler, array $options = []): void
    {
        $this->add('GET', $pattern, $handler, $options);
    }

    public function post(string $pattern, $handler, array $options = []): void
    {
        $this->add('POST', $pattern, $handler, $options);
    }

    public function put(string $pattern, $handler, array $options = []): void
    {
        $this->add('PUT', $pattern, $handler, $options);
    }

    public function patch(string $pattern, $handler, array $options = []): void
    {
        $this->add('PATCH', $pattern, $handler, $options);
    }

    public function delete(string $pattern, $handler, array $options = []): void
    {
        $this->add('DELETE', $pattern, $handler, $options);
    }

    public function dispatch(Request $request): void
    {
        foreach ($this->routes as $route) {
            if ($route['method'] !== $request->method) {
                continue;
            }
            $params = $this->match($route['pattern'], $request->path);
            if ($params === null) {
                continue;
            }
            $params = array_merge($route['params'], $params);
            if ($route['auth']) {
                AuthMiddleware::requireAuth();
                Csrf::verify($request);
                if ($route['permission']) {
                    AuthorizationService::requirePermission($route['permission']);
                }
            }
            $handler = $route['handler'];
            if (is_array($handler)) {
                $controller = new $handler[0]();
                $controller->{$handler[1]}($request, $params);
                return;
            }
            $handler($request, $params);
            return;
        }
        Response::error('Not found', 404);
    }

    private function match(string $pattern, string $path): ?array
    {
        $regex = preg_replace('#\{([a-zA-Z_][a-zA-Z0-9_]*)\}#', '(?P<$1>[^/]+)', $pattern);
        $regex = '#^' . $regex . '$#';
        if (!preg_match($regex, $path, $m)) {
            return null;
        }
        $params = [];
        foreach ($m as $k => $v) {
            if (!is_int($k)) {
                $params[$k] = $v;
            }
        }
        return $params;
    }
}
