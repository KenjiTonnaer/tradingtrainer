<?php

namespace App\Http\Controllers;

use App\Actions\FetchBinanceMarketData;
use App\Actions\LoadReplayAccount;
use App\MarketPair;
use App\MarketTimeframe;
use App\ReplayPeriod;
use App\TradingDemo;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use UnexpectedValueException;

class MarketChartController extends Controller
{
    private const int HISTORY_MILLISECONDS = 86_400_000;

    public function __construct(private LoadReplayAccount $loadReplayAccount) {}

    public function __invoke(Request $request, FetchBinanceMarketData $marketData): Response
    {
        return $this->renderChart($request, $marketData, $request->query('mode') === 'replay');
    }

    public function trading(Request $request, FetchBinanceMarketData $marketData): Response
    {
        return $this->renderChart($request, $marketData, false);
    }

    public function history(Request $request, FetchBinanceMarketData $marketData): Response
    {
        return $this->renderChart($request, $marketData, true);
    }

    public function latestTrade(Request $request, FetchBinanceMarketData $marketData): JsonResponse
    {
        $trade = $this->fetchLatestTrade($marketData, $this->selectedPair($request));

        return response()->json(['trade' => $trade], $trade === null ? 503 : 200);
    }

    public function candles(Request $request, FetchBinanceMarketData $marketData): JsonResponse
    {
        $candles = $this->fetchCandles($marketData, $this->selectedPair($request), $this->selectedTimeframe($request));

        return response()->json(['candles' => $candles], $candles === [] ? 503 : 200);
    }

    public function replayCandles(Request $request, FetchBinanceMarketData $marketData): JsonResponse
    {
        $symbol = $this->selectedPair($request);
        $timeframe = $this->selectedTimeframe($request);
        [$start, $end] = ReplayPeriod::bounds();
        $startTime = $start->getTimestamp() * 1000;
        $endTime = $end->getTimestamp() * 1000;

        try {
            $rows = $marketData->historicalCandles($symbol, $timeframe, $startTime, $endTime);
        } catch (ConnectionException|UnexpectedValueException $exception) {
            report($exception);

            return response()->json(['candles' => []], 503);
        }

        return response()->json([
            'pair' => $symbol,
            'timeframe' => $timeframe->value,
            'startTime' => intdiv($startTime, 1000),
            'endTime' => intdiv($endTime, 1000),
            'intervalSeconds' => intdiv($timeframe->milliseconds(), 1000),
            'candles' => $this->formatCandles($rows),
            'closingPrices' => array_column($rows, 4),
        ]);
    }

    private function renderChart(Request $request, FetchBinanceMarketData $marketData, bool $isReplay): Response
    {
        $symbol = $this->selectedPair($request);
        $timeframe = $this->selectedTimeframe($request);

        $localDemoActive = TradingDemo::isActive($request);
        $userId = (int) $request->session()->get(TradingDemo::SESSION_KEY);
        $replaySessionId = $isReplay && $localDemoActive ? TradingDemo::openSessionId($userId) : null;

        return Inertia::render('market/chart', [
            'pairs' => MarketPair::LABELS,
            'selectedPair' => $symbol,
            'timeframes' => array_map(fn (MarketTimeframe $option): array => [
                'value' => $option->value,
                'label' => $option->label(),
            ], MarketTimeframe::cases()),
            'selectedTimeframe' => $timeframe->value,
            'candleIntervalMilliseconds' => $timeframe->milliseconds(),
            'isReplay' => $isReplay,
            'localDemoActive' => $localDemoActive,
            'replaySessionId' => $replaySessionId,
            'replayAccount' => $replaySessionId === null
                ? null
                : $this->loadReplayAccount->handle($userId, $replaySessionId, $symbol),
            'candles' => $isReplay ? [] : $this->fetchCandles($marketData, $symbol, $timeframe),
            'latestTrade' => $isReplay ? null : $this->fetchLatestTrade($marketData, $symbol),
        ]);
    }

    /** @return list<array{time: int, open: float, high: float, low: float, close: float}> */
    private function fetchCandles(FetchBinanceMarketData $marketData, string $symbol, MarketTimeframe $timeframe): array
    {
        $limit = intdiv(self::HISTORY_MILLISECONDS, $timeframe->milliseconds());

        try {
            $rows = $marketData->candles($symbol, limit: $limit, timeframe: $timeframe);
        } catch (ConnectionException|UnexpectedValueException $exception) {
            report($exception);

            return [];
        }

        return $this->formatCandles($rows);
    }

    /**
     * @param  list<array{int, string, string, string, string}>  $rows
     * @return list<array{time: int, open: float, high: float, low: float, close: float}>
     */
    private function formatCandles(array $rows): array
    {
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

        return $candles;
    }

    private function selectedPair(Request $request): string
    {
        $symbol = $request->query('pair', 'BTCEUR');

        abort_unless(is_string($symbol) && isset(MarketPair::LABELS[$symbol]), 404);

        return $symbol;
    }

    private function selectedTimeframe(Request $request): MarketTimeframe
    {
        $value = $request->query('timeframe', MarketTimeframe::OneHour->value);
        $timeframe = is_string($value) ? MarketTimeframe::tryFrom($value) : null;

        abort_if($timeframe === null, 404);

        return $timeframe;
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
