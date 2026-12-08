<?php

namespace App\Actions;

use App\MarketTimeframe;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use stdClass;
use UnexpectedValueException;

class PlaceReplayOrder
{
    public function __construct(private FetchBinanceMarketData $marketData) {}

    /** @return array{id: int, side: string, quantity: string, price_eur: string, total_eur: string} */
    public function handle(int $userId, int $sessionId, string $clientOrderId, string $pair, MarketTimeframe $timeframe, string $side, string $amount, int $replayTime): array
    {
        $session = DB::table('simulation_sessions')->where('user_id', $userId)->where('id', $sessionId)->first();
        abort_if($session === null, 404);

        $orders = DB::table('orders')->where('simulation_session_id', $sessionId);
        $existingOrder = (clone $orders)->where('client_order_id', $clientOrderId);
        if ($order = $existingOrder->first()) {
            return $this->orderResponse($order);
        }

        $this->ensureOpen($session);
        [$price, $marketAt] = $this->executionPrice($session, $pair, $timeframe, $replayTime);
        $requestedAmount = BigDecimal::of($amount);
        $quantity = $requestedAmount->dividedBy($price, 12, RoundingMode::Down);
        $total = $quantity->multipliedBy($price)->toScale(2, RoundingMode::HalfUp);

        if ($total->isZero()) {
            throw ValidationException::withMessages(['amount' => 'Dit bedrag is te klein voor deze order.']);
        }

        return DB::transaction(function () use ($userId, $sessionId, $orders, $existingOrder, $clientOrderId, $pair, $timeframe, $side, $requestedAmount, $price, $quantity, $total, $marketAt): array {
            $sessions = DB::table('simulation_sessions')->where('user_id', $userId)->where('id', $sessionId);
            $session = (clone $sessions)->lockForUpdate()->first();
            abort_if($session === null, 404);

            if ($order = $existingOrder->first()) {
                return $this->orderResponse($order);
            }

            $this->ensureOpen($session);
            $cash = BigDecimal::of((string) $session->cash_balance_eur);
            $holdings = DB::table('holdings')->where('simulation_session_id', $sessionId)->where('symbol', $pair);
            $owned = BigDecimal::of((string) ($holdings->value('quantity') ?? '0'));
            $isBuy = $side === 'buy';

            if ($isBuy && $cash->isLessThan($requestedAmount)) {
                throw ValidationException::withMessages(['amount' => 'Je hebt te weinig eurosaldo voor deze kooporder.']);
            }

            if (! $isBuy && $owned->isLessThan($quantity)) {
                throw ValidationException::withMessages(['amount' => 'Je hebt te weinig coins voor deze verkooporder.']);
            }

            $now = now('UTC');
            $quantityAfter = $isBuy ? $owned->plus($quantity) : $owned->minus($quantity);
            $cashAfter = $isBuy ? $cash->minus($total) : $cash->plus($total);

            DB::table('holdings')->upsert([[
                'simulation_session_id' => $sessionId,
                'symbol' => $pair,
                'quantity' => (string) $quantityAfter,
                'created_at' => $now,
                'updated_at' => $now,
            ]], ['simulation_session_id', 'symbol'], ['quantity', 'updated_at']);

            $sessions->update(['cash_balance_eur' => (string) $cashAfter, 'updated_at' => $now]);

            $order = [
                'simulation_session_id' => $sessionId,
                'client_order_id' => $clientOrderId,
                'symbol' => $pair,
                'timeframe' => $timeframe->value,
                'side' => $side,
                'quantity' => (string) $quantity,
                'price_eur' => (string) $price,
                'total_eur' => (string) $total,
                'market_at' => $marketAt,
                'executed_at' => $now,
            ];

            $id = $orders->insertGetId($order);

            return $this->orderResponse((object) ['id' => $id, ...$order]);
        }, attempts: 3);
    }

    /** @return array{BigDecimal, string} */
    private function executionPrice(stdClass $session, string $pair, MarketTimeframe $timeframe, int $replayTime): array
    {
        $start = strtotime($session->market_start_at.' UTC');
        $end = strtotime($session->market_end_at.' UTC');
        $interval = intdiv($timeframe->milliseconds(), 1000);

        if ($start === false || $end === false || $replayTime < $start + $interval || $replayTime > $end) {
            throw ValidationException::withMessages(['replay_time' => 'Kies een afspeelpunt met een afgeronde candle binnen de oefenronde.']);
        }

        $closeTime = $start + intdiv($replayTime - $start, $interval) * $interval;
        try {
            [[$openTime, , , , $close]] = $this->marketData->historicalCandles(
                $pair,
                $timeframe,
                ($closeTime - $interval) * 1000,
                $closeTime * 1000,
            );
        } catch (ConnectionException|UnexpectedValueException $exception) {
            report($exception);
            abort(503, 'De historische slotkoers is tijdelijk niet beschikbaar.');
        }

        $price = BigDecimal::of($close)->toScale(12, RoundingMode::Down);
        abort_if($price->isZero(), 503, 'De historische slotkoers is niet bruikbaar.');

        return [$price, gmdate('Y-m-d H:i:s', intdiv($openTime, 1000) + $interval)];
    }

    private function ensureOpen(stdClass $session): void
    {
        if ($session->closed_at !== null) {
            throw ValidationException::withMessages(['session_id' => 'Deze oefenronde is gesloten. Herlaad de pagina om verder te gaan.']);
        }
    }

    /** @return array{id: int, side: string, quantity: string, price_eur: string, total_eur: string} */
    private function orderResponse(stdClass $order): array
    {
        return [
            'id' => (int) $order->id,
            'side' => $order->side,
            'quantity' => (string) BigDecimal::of((string) $order->quantity)->toScale(12),
            'price_eur' => (string) BigDecimal::of((string) $order->price_eur)->toScale(12),
            'total_eur' => (string) BigDecimal::of((string) $order->total_eur)->toScale(2),
        ];
    }
}
