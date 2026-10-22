<?php

class Context
{
    public static function user(): ?array
    {
        return $_SESSION['user'] ?? null;
    }

    public static function userId(): ?int
    {
        return isset($_SESSION['user']['id']) ? (int) $_SESSION['user']['id'] : null;
    }

    public static function companyId(): int
    {
        $id = (int) ($_SESSION['context']['company_id'] ?? ($_SESSION['user']['company_id'] ?? 0));
        if ($id <= 0) {
            throw new AppException('No company context', 400);
        }
        return $id;
    }

    public static function branchId(): ?int
    {
        $id = (int) ($_SESSION['context']['branch_id'] ?? 0);
        return $id > 0 ? $id : null;
    }

    public static function locationId(): ?int
    {
        $id = (int) ($_SESSION['context']['location_id'] ?? 0);
        return $id > 0 ? $id : null;
    }

    public static function permissions(): array
    {
        return $_SESSION['permissions'] ?? [];
    }

    public static function branchIds(): array
    {
        return array_map('intval', $_SESSION['branch_ids'] ?? []);
    }

    public static function locationIds(): array
    {
        return array_map('intval', $_SESSION['location_ids'] ?? []);
    }

    public static function setContext(?int $companyId, ?int $branchId, ?int $locationId): void
    {
        if ($companyId) {
            if ((int) ($_SESSION['user']['company_id'] ?? 0) !== $companyId) {
                throw new AppException('Unauthorized company', 403);
            }
            $_SESSION['context']['company_id'] = $companyId;
        }
        if ($branchId) {
            AuthorizationService::assertBranch($branchId);
            $_SESSION['context']['branch_id'] = $branchId;
        }
        if ($locationId) {
            AuthorizationService::assertLocation($locationId);
            $_SESSION['context']['location_id'] = $locationId;
        }
        self::$branchRow = null;
        self::$locationRow = null;
    }

    private static ?array $branchRow = null;
    private static ?array $locationRow = null;

    public static function currentBranch(): ?array
    {
        $id = self::branchId();
        if (!$id) {
            return null;
        }
        if (self::$branchRow && (int) (self::$branchRow['id'] ?? 0) === $id) {
            return self::$branchRow;
        }
        self::$branchRow = DB::fetch('SELECT * FROM branches WHERE id = ? AND company_id = ?', [$id, self::companyId()]) ?: null;
        return self::$branchRow;
    }

    public static function currentLocation(): ?array
    {
        $id = self::locationId();
        if (!$id) {
            return null;
        }
        if (self::$locationRow && (int) (self::$locationRow['id'] ?? 0) === $id) {
            return self::$locationRow;
        }
        self::$locationRow = DB::fetch('SELECT * FROM locations WHERE id = ? AND company_id = ?', [$id, self::companyId()]) ?: null;
        return self::$locationRow;
    }

    public static function seesAllBranches(): bool
    {
        $branch = self::currentBranch();
        return !$branch || (int) ($branch['is_head_office'] ?? 0) === 1;
    }

    public static function seesAllLocations(): bool
    {
        if (!self::seesAllBranches()) {
            return false;
        }
        $loc = self::currentLocation();
        return !$loc || (int) ($loc['is_default'] ?? 0) === 1;
    }

    public static function scope(?string $branchCol = 'branch_id', ?string $locationCol = 'location_id'): array
    {
        $parts = [];
        $params = [];
        if ($branchCol) {
            $auth = AuthorizationService::branchFilterSql($branchCol);
            if ($auth['sql'] !== '1=1') {
                $parts[] = '(' . $auth['sql'] . ')';
                $params = array_merge($params, $auth['params']);
            }
            if (!self::seesAllBranches() && self::branchId()) {
                $parts[] = $branchCol . ' = ?';
                $params[] = self::branchId();
            }
        }
        if ($locationCol && !self::seesAllLocations() && self::locationId()) {
            $parts[] = $locationCol . ' = ?';
            $params[] = self::locationId();
        }
        return [
            'sql' => $parts ? implode(' AND ', $parts) : '1=1',
            'params' => $params,
        ];
    }

    public static function scopeEither(array $branchCols, ?array $locationCols = null): array
    {
        $parts = [];
        $params = [];
        $authCol = $branchCols[0] ?? 'branch_id';
        $auth = AuthorizationService::branchFilterSql($authCol);
        if ($auth['sql'] !== '1=1') {
            $orAuth = [];
            foreach ($branchCols as $col) {
                $piece = AuthorizationService::branchFilterSql($col);
                $orAuth[] = $piece['sql'];
                $params = array_merge($params, $piece['params']);
            }
            $parts[] = '(' . implode(' OR ', $orAuth) . ')';
        }
        if (!self::seesAllBranches() && self::branchId()) {
            $ors = [];
            foreach ($branchCols as $col) {
                $ors[] = $col . ' = ?';
                $params[] = self::branchId();
            }
            $parts[] = '(' . implode(' OR ', $ors) . ')';
        }
        if ($locationCols && !self::seesAllLocations() && self::locationId()) {
            $ors = [];
            foreach ($locationCols as $col) {
                $ors[] = $col . ' = ?';
                $params[] = self::locationId();
            }
            $parts[] = '(' . implode(' OR ', $ors) . ')';
        }
        return [
            'sql' => $parts ? implode(' AND ', $parts) : '1=1',
            'params' => $params,
        ];
    }

    public static function apply(array &$where, array &$params, ?string $branchCol = 'branch_id', ?string $locationCol = 'location_id'): void
    {
        $scope = self::scope($branchCol, $locationCol);
        if ($scope['sql'] !== '1=1') {
            $where[] = $scope['sql'];
            $params = array_merge($params, $scope['params']);
        }
    }

    public static function stockExtraSql(string $alias = 'sb'): string
    {
        $sql = '';
        if (!self::seesAllBranches() && self::branchId()) {
            $sql .= ' AND ' . $alias . '.branch_id = ' . (int) self::branchId();
        }
        if (!self::seesAllLocations() && self::locationId()) {
            $sql .= ' AND ' . $alias . '.location_id = ' . (int) self::locationId();
        }
        return $sql;
    }
}
