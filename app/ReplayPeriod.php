<?php

namespace App;

use DateTimeImmutable;
use DateTimeZone;

final class ReplayPeriod
{
    /** @return array{DateTimeImmutable, DateTimeImmutable} */
    public static function bounds(): array
    {
        $start = (new DateTimeImmutable('2024-08-05T00:00:00+02:00'))
            ->setTimezone(new DateTimeZone('UTC'));

        return [$start, $start->modify('+1 day')];
    }
}
