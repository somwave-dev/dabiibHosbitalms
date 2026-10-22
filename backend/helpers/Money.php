<?php

class Money
{
    public static function round($value): string
    {
        return number_format((float) $value, 4, '.', '');
    }

    public static function money($value): float
    {
        return round((float) $value, 2);
    }

    public static function add($a, $b): string
    {
        return self::round((float) $a + (float) $b);
    }

    public static function sub($a, $b): string
    {
        return self::round((float) $a - (float) $b);
    }

    public static function mul($a, $b): string
    {
        return self::round((float) $a * (float) $b);
    }

    public static function cmp($a, $b): int
    {
        $d = (float) $a - (float) $b;
        if (abs($d) < 0.00005) {
            return 0;
        }
        return $d > 0 ? 1 : -1;
    }
}
