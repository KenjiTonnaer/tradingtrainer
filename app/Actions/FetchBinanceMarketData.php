<?php

namespace App\Actions;

use App\MarketTimeframe;
use Illuminate\Support\Facades\Http;
use UnexpectedValueException;

class FetchBinanceMarketData
{
    /** @return list<array{int, string, string, string, string}> */
    public function candles(string $symbol, int $limit = 3, MarketTimeframe $timeframe = MarketTimeframe::OneHour): array
    {
        return $this->fetchCandles($timeframe, [
            'symbol' => $symbol,
            'interval' => $timeframe->value,
            'limit' => $limit,
        ]);
    }

    /** @return list<array{int, string, string, string, string}> */
    public function historicalCandles(string $symbol, MarketTimeframe $timeframe, int $startTime, int $endTime): array
    {
        $interval = $timeframe->milliseconds();
        $limit = intdiv($endTime - $startTime, $interval);
        $rows = $this->fetchCandles($timeframe, [
            'symbol' => $symbol,
            'interval' => $timeframe->value,
            'limit' => $limit,
            'startTime' => $startTime,
            'endTime' => $endTime - 1,
        ]);

        if (count($rows) !== $limit) {
            throw new UnexpectedValueException('Binance returned an incomplete historical period.');
        }

        foreach ($rows as $index => [$openTime]) {
            if ($openTime !== $startTime + $index * $interval) {
                throw new UnexpectedValueException('A historical candle does not match the requested period.');
            }
        }

        return $rows;
    }

    /**
     * @param  array<string, int|string>  $query
     * @return list<array{int, string, string, string, string}>
     */
    private function fetchCandles(MarketTimeframe $timeframe, array $query): array
    {
        $intervalMilliseconds = $timeframe->milliseconds();
        $candles = $this->get('klines', $query);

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

            if (! $this->isValidTimestamp($openTime) || $openTime <= $previousOpenTime || $openTime % $intervalMilliseconds !== 0) {
                throw new UnexpectedValueException("Candle {$rowNumber} has an invalid opening time.");
            }

            foreach ([$open, $high, $low, $close] as $price) {
                if (! $this->isValidPrice($price)) {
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

    /** @return array{price: float, time: int} */
    public function latestTrade(string $symbol): array
    {
        $trades = $this->get('trades', [
            'symbol' => $symbol,
            'limit' => 1,
        ]);
        $trade = is_array($trades) ? ($trades[0] ?? null) : null;
        $price = $trade->price ?? null;
        $time = $trade->time ?? null;

        if (! $this->isValidPrice($price) || ! $this->isValidTimestamp($time)) {
            throw new UnexpectedValueException('Binance did not return a valid latest trade.');
        }

        return ['price' => (float) $price, 'time' => $time];
    }

    /** @param array<string, int|string> $query */
    private function get(string $endpoint, array $query): mixed
    {
        $response = Http::acceptJson()
            ->connectTimeout(3)
            ->timeout(10)
            ->withoutRedirecting()
            ->get('https://data-api.binance.vision/api/v3/'.$endpoint, $query);

        if (! $response->ok()) {
            throw new UnexpectedValueException('Binance returned HTTP '.$response->status().'.');
        }

        return json_decode($response->body());
    }

    /** @phpstan-assert-if-true numeric-string $price */
    private function isValidPrice(mixed $price): bool
    {
        return is_string($price) && is_numeric($price) && is_finite((float) $price) && (float) $price > 0;
    }

    /** @phpstan-assert-if-true int $timestamp */
    private function isValidTimestamp(mixed $timestamp): bool
    {
        return is_int($timestamp) && $timestamp > 0 && $timestamp <= 8_640_000_000_000_000;
    }
}
