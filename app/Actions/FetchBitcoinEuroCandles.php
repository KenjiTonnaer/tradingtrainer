<?php

namespace App\Actions;

use Illuminate\Support\Facades\Http;
use UnexpectedValueException;

class FetchBitcoinEuroCandles
{
    /** @return list<array{int, string, string, string, string}> */
    public function handle(int $limit = 3): array
    {
        $response = Http::acceptJson()
            ->connectTimeout(3)
            ->timeout(10)
            ->withoutRedirecting()
            ->get('https://data-api.binance.vision/api/v3/klines', [
                'symbol' => 'BTCEUR',
                'interval' => '1h',
                'limit' => $limit,
            ]);

        if (! $response->ok()) {
            throw new UnexpectedValueException('Binance returned HTTP '.$response->status().'.');
        }

        $candles = json_decode($response->body());

        if (! is_array($candles) || $candles === []) {
            throw new UnexpectedValueException('Binance did not return a non-empty candle list.');
        }

        $rows = [];
        $previousOpenTime = 0;

        foreach ($candles as $index => $candle) {
            $rowNumber = $index + 1;

            if (! is_array($candle) || count($candle) !== 12) {
                throw new UnexpectedValueException("Candle {$rowNumber} does not have the expected 12 fields.");
            }

            [$openTime, $open, $high, $low, $close] = $candle;

            if (! is_int($openTime) || $openTime <= $previousOpenTime || $openTime % 3_600_000 !== 0) {
                throw new UnexpectedValueException("Candle {$rowNumber} has an invalid opening time.");
            }

            foreach ([$open, $high, $low, $close] as $price) {
                if (! is_string($price) || ! is_numeric($price) || ! is_finite((float) $price) || (float) $price <= 0) {
                    throw new UnexpectedValueException("Candle {$rowNumber} contains an invalid price.");
                }
            }

            if ($low > min($open, $close) || $high < max($open, $close)) {
                throw new UnexpectedValueException("Candle {$rowNumber} has inconsistent prices.");
            }

            $rows[] = [$openTime, $open, $high, $low, $close];
            $previousOpenTime = $openTime;
        }

        return $rows;
    }
}
