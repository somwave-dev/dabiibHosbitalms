<?php

class DB
{
    private static ?PDO $pdo = null;

    public static function boot(array $cfg): void
    {
        $host = (string) ($cfg['host'] ?? '127.0.0.1');
        $opts = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::MYSQL_ATTR_INIT_COMMAND => 'SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci',
        ];
        try {
            self::$pdo = self::connect($host, $cfg, $opts);
        } catch (PDOException $e) {
            $msg = $e->getMessage();
            $tryTcp = in_array(strtolower($host), ['localhost', '::1'], true)
                && (str_contains($msg, '2002') || str_contains($msg, 'Operation not permitted'));
            if (!$tryTcp) {
                throw $e;
            }
            self::$pdo = self::connect('127.0.0.1', $cfg, $opts);
        }
        self::$pdo->exec('SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci');
        self::$pdo->exec('SET collation_connection = utf8mb4_unicode_ci');
        self::alignTableCollations();
    }

    private static function connect(string $host, array $cfg, array $opts): PDO
    {
        $dsn = sprintf(
            'mysql:host=%s;port=%s;dbname=%s;charset=%s',
            $host,
            $cfg['port'],
            $cfg['name'],
            $cfg['charset'] ?? 'utf8mb4'
        );

        return new PDO($dsn, $cfg['user'], $cfg['pass'], $opts);
    }

    private static function alignTableCollations(): void
    {
        $targets = [
            'users', 'employees', 'customers', 'suppliers', 'products',
            'units', 'brands', 'categories', 'user_permissions', 'password_resets',
        ];
        try {
            $db = self::$pdo->query('SELECT DATABASE()')->fetchColumn();
            if (!$db) {
                return;
            }
            $in = implode(',', array_fill(0, count($targets), '?'));
            $stmt = self::$pdo->prepare(
                "SELECT TABLE_NAME FROM information_schema.TABLES
                 WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
                   AND TABLE_NAME IN ($in)
                   AND TABLE_COLLATION <> 'utf8mb4_unicode_ci'"
            );
            $stmt->execute(array_merge([$db], $targets));
            foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $table) {
                $name = preg_replace('/[^A-Za-z0-9_]/', '', (string) $table);
                if ($name === '') {
                    continue;
                }
                self::$pdo->exec('ALTER TABLE `' . $name . '` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
            }
        } catch (Throwable $e) {
            // Hostinger may deny information_schema or ALTER; SET NAMES still fixes most 1267 errors.
        }
    }

    public static function pdo(): PDO
    {
        if (!self::$pdo) {
            throw new RuntimeException('Database not initialized');
        }
        return self::$pdo;
    }

    public static function fetch(string $sql, array $params = []): ?array
    {
        $stmt = self::pdo()->prepare($sql);
        $stmt->execute(array_values($params));
        $row = $stmt->fetch();
        return $row === false ? null : $row;
    }

    public static function fetchAll(string $sql, array $params = []): array
    {
        $stmt = self::pdo()->prepare($sql);
        $stmt->execute(array_values($params));
        return $stmt->fetchAll();
    }

    public static function execute(string $sql, array $params = []): int
    {
        $stmt = self::pdo()->prepare($sql);
        $stmt->execute(array_values($params));
        return $stmt->rowCount();
    }

    public static function insert(string $table, array $data): int
    {
        $cols = array_keys($data);
        $placeholders = implode(', ', array_fill(0, count($cols), '?'));
        $sql = 'INSERT INTO `' . $table . '` (`' . implode('`, `', $cols) . '`) VALUES (' . $placeholders . ')';
        self::execute($sql, array_values($data));
        return (int) self::pdo()->lastInsertId();
    }

    public static function update(string $table, array $data, string $where, array $whereParams = []): int
    {
        if (!$data) {
            // Nothing to write: an empty SET list is a syntax error, and a caller
            // that only touched a computed field (e.g. "sees patients") has
            // nothing to change on this table at all.
            return 0;
        }
        $sets = [];
        foreach (array_keys($data) as $col) {
            $sets[] = '`' . $col . '` = ?';
        }
        $sql = 'UPDATE `' . $table . '` SET ' . implode(', ', $sets) . ' WHERE ' . $where;
        return self::execute($sql, array_merge(array_values($data), $whereParams));
    }

    public static function begin(): void
    {
        if (!self::pdo()->inTransaction()) {
            self::pdo()->beginTransaction();
        }
    }

    public static function commit(): void
    {
        if (self::pdo()->inTransaction()) {
            self::pdo()->commit();
        }
    }

    public static function rollBack(): void
    {
        if (self::pdo()->inTransaction()) {
            self::pdo()->rollBack();
        }
    }

    public static function transaction(callable $fn)
    {
        $own = !self::pdo()->inTransaction();
        if ($own) {
            self::begin();
        }
        try {
            $result = $fn();
            if ($own) {
                self::commit();
            }
            return $result;
        } catch (Throwable $e) {
            if ($own) {
                self::rollBack();
            }
            throw $e;
        }
    }
}
