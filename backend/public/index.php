<?php

declare(strict_types=1);

$backend = dirname(__DIR__);
$root = dirname($backend);

require $backend . '/helpers/Env.php';
Env::loadProject($backend);

$settings = require $backend . '/config/settings.php';
$tz = $settings['timezone'] ?? 'Africa/Nairobi';
if (@date_default_timezone_set($tz) === false) {
    date_default_timezone_set('Africa/Nairobi');
}

require $backend . '/helpers/Autoloader.php';
Autoloader::register($backend);

$app = require $backend . '/config/app.php';
$db = require $backend . '/config/database.php';

ini_set('display_errors', '0');
error_reporting(E_ALL);

AuthMiddleware::startSession($app);

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

try {
    DB::boot($db);
    $request = new Request();
    $router = new Router();
    require $backend . '/routes/api.php';
    $router->dispatch($request);
} catch (AppException $e) {
    Response::error($e->getMessage(), $e->getCode() ?: 400, $e->errors);
} catch (PDOException $e) {
    Logger::error('DB error', ['msg' => $e->getMessage()]);
    $detail = !empty($app['debug']) ? $e->getMessage() : null;
    $msg = $detail ?: 'A database error occurred';
    Response::error($msg, 500, [], null, $detail);
} catch (Throwable $e) {
    Logger::error('Unhandled', ['msg' => $e->getMessage(), 'file' => $e->getFile(), 'line' => $e->getLine()]);
    $detail = !empty($app['debug']) ? $e->getMessage() : null;
    $msg = $detail ?: 'An unexpected error occurred';
    Response::error($msg, 500, [], null, $detail);
}
