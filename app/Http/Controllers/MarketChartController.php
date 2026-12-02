<?php

namespace App\Http\Controllers;

use App\Actions\FetchBinanceMarketData;
use App\MarketTimeframe;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use UnexpectedValueException;

class MarketChartController extends Controller
{
    private const array PAIRS = [
        'BTCEUR' => 'BTC/EUR',
        'ETHEUR' => 'ETH/EUR',
    ];

    private const int HISTORY_MILLISECONDS = 86_400_000;

    public function __invoke(Request $request, FetchBinanceMarketData $marketData): Response
    {
        $symbol = $this->selectedPair($request);

        $timeframeValue = $request->query('timeframe', MarketTimeframe::OneHour->value);
        $timeframe = is_string($timeframeValue) ? MarketTimeframe::tryFrom($timeframeValue) : null;

        abort_if($timeframe === null, 404);

        $limit = intdiv(self::HISTORY_MILLISECONDS, $timeframe->milliseconds());

        try {
            $rows = $marketData->candles($symbol, limit: $limit, timeframe: $timeframe);
        } catch (ConnectionException|UnexpectedValueException $exception) {
            report($exception);

            $rows = [];
        }

        $candles = [];

        foreach ($rows as [$openTime, $open, $high, $low, $close]) {
            $candles[] = [
                'time' => intdiv($openTime, 1000),
                'open' => (float) $open,
                'high' => (float) $high,
                'low' => (float) $low,
                'close' => (float) $close,
            ];
        }

        return Inertia::render('market/chart', [
            'pairs' => self::PAIRS,
            'selectedPair' => $symbol,
            'timeframes' => array_map(fn (MarketTimeframe $option): array => [
                'value' => $option->value,
                'label' => $option->label(),
            ], MarketTimeframe::cases()),
            'selectedTimeframe' => $timeframe->value,
            'candles' => $candles,
            'latestTrade' => $this->fetchLatestTrade($marketData, $symbol),
        ]);
    }

    public function latestTrade(Request $request, FetchBinanceMarketData $marketData): JsonResponse
    {
        $trade = $this->fetchLatestTrade($marketData, $this->selectedPair($request));

        return response()->json(['trade' => $trade], $trade === null ? 503 : 200);
    }

    private function selectedPair(Request $request): string
    {
        $symbol = $request->query('pair', 'BTCEUR');

        abort_unless(is_string($symbol) && isset(self::PAIRS[$symbol]), 404);

        return $symbol;
    }

    /** @return array{price: float, time: int}|null */
    private function fetchLatestTrade(FetchBinanceMarketData $marketData, string $symbol): ?array
    {
        try {
            return $marketData->latestTrade($symbol);
        } catch (ConnectionException|UnexpectedValueException $exception) {
            report($exception);

            return null;
        }
    }
}
