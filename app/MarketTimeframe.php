<?php

namespace App;

enum MarketTimeframe: string
{
    case FiveMinutes = '5m';
    case ThirtyMinutes = '30m';
    case OneHour = '1h';

    public function label(): string
    {
        return match ($this) {
            self::FiveMinutes => '5 min',
            self::ThirtyMinutes => '30 min',
            self::OneHour => '1 uur',
        };
    }

    public function milliseconds(): int
    {
        return match ($this) {
            self::FiveMinutes => 300_000,
            self::ThirtyMinutes => 1_800_000,
            self::OneHour => 3_600_000,
        };
    }
}
