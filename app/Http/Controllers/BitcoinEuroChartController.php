<?php

namespace App\Http\Controllers;

use App\Actions\FetchBitcoinEuroCandles;
use Illuminate\Http\Client\ConnectionException;
use Inertia\Inertia;
use Inertia\Response;
use UnexpectedValueException;

class BitcoinEuroChartController extends Controller
{
    public function __invoke(FetchBitcoinEuroCandles $fetchCandles): Response
    {
        try {
            $rows = $fetchCandles->handle(limit: 24);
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

        return Inertia::render('market/chart', ['candles' => $candles]);
    }
}
