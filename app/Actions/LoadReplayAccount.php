<?php

namespace App\Actions;

use Brick\Math\BigDecimal;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use stdClass;

/**
 * @phpstan-type RecentReplayOrder array{id: int, pair: string, side: string, quantity: string, totalEur: string, marketAt: string}
 */
class LoadReplayAccount
{
    /** @return array{cashBalanceEur: string, heldQuantity: string, orders: list<RecentReplayOrder>}|null */
    public function handle(int $userId, int $sessionId, string $pair): ?array
    {
        return DB::transaction(function () use ($userId, $sessionId, $pair): ?array {
            // Keep the balance, holding and orders on the same side of any concurrent order.
            $cashBalance = DB::table('simulation_sessions')
                ->where('user_id', $userId)
                ->where('id', $sessionId)
                ->sharedLock()
                ->value('cash_balance_eur');

            if ($cashBalance === null) {
                return null;
            }

            $heldQuantity = DB::table('holdings')
                ->where('simulation_session_id', $sessionId)
                ->where('symbol', $pair)
                ->value('quantity');

            $orders = DB::table('orders')
                ->where('simulation_session_id', $sessionId)
                ->orderByDesc('executed_at')
                ->orderByDesc('id')
                ->limit(10)
                ->get()
                ->map(fn (stdClass $order): array => [
                    'id' => (int) $order->id,
                    'pair' => (string) $order->symbol,
                    'side' => (string) $order->side,
                    'quantity' => (string) BigDecimal::of((string) $order->quantity)->toScale(12),
                    'totalEur' => (string) BigDecimal::of((string) $order->total_eur)->toScale(2),
                    'marketAt' => Date::parse($order->market_at, 'UTC')->toIso8601String(),
                ])
                ->all();

            return [
                'cashBalanceEur' => (string) BigDecimal::of((string) $cashBalance)->toScale(2),
                'heldQuantity' => (string) BigDecimal::of((string) ($heldQuantity ?? '0'))->toScale(12),
                'orders' => array_values($orders),
            ];
        }, attempts: 3);
    }
}
