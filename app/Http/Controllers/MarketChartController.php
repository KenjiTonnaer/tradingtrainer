<?php

namespace App\Http\Controllers;

use App\Actions\FetchBinanceMarketData;
use Illuminate\Http\Client\ConnectionException;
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

    public function __invoke(Request $request, FetchBinanceMarketData $marketData): Response
    {
        $symbol = $request->query('pair', 'BTCEUR');

        abort_unless(is_string($symbol) && isset(self::PAIRS[$symbol]), 404);

        try {
            $rows = $marketData->candles($symbol, limit: 24);
        } catch (ConnectionException|UnexpectedValueException $exception) {
            report($exception);

            $rows = [];
        }

        try {
            $latestTrade = $marketData->latestTrade($symbol);
        } catch (ConnectionException|UnexpectedValueException $exception) {
            report($exception);

            $latestTrade = null;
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
            'candles' => $candles,
            'latestTrade' => $latestTrade,
        ]);
    }
}
