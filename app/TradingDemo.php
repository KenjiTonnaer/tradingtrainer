<?php

namespace App;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class TradingDemo
{
    public const string EMAIL = 'demo@tradingtrainer.test';

    public const string SESSION_KEY = 'trading_demo_user_id';

    private const string STARTING_BALANCE_EUR = '10000.00';

    public static function isAvailable(Request $request): bool
    {
        return app()->environment('local')
            && in_array($request->ip(), ['127.0.0.1', '::1'], true);
    }

    public static function userId(): ?int
    {
        $id = User::query()
            ->where('email', self::EMAIL)
            ->whereIn('id', DB::table('simulation_sessions')->select('user_id'))
            ->value('id');

        return $id === null ? null : (int) $id;
    }

    public static function openSessionId(int $userId): ?int
    {
        $id = DB::table('simulation_sessions')
            ->where('user_id', $userId)
            ->whereNull('closed_at')
            ->orderByDesc('id')
            ->value('id');

        return $id === null ? null : (int) $id;
    }

    public static function createSession(int $userId): void
    {
        [$marketStart, $marketEnd] = ReplayPeriod::bounds();
        $now = now('UTC');

        DB::table('simulation_sessions')->insert([
            'user_id' => $userId,
            'starting_balance_eur' => self::STARTING_BALANCE_EUR,
            'cash_balance_eur' => self::STARTING_BALANCE_EUR,
            'market_start_at' => $marketStart,
            'market_end_at' => $marketEnd,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
    }

    public static function restartSession(int $userId, int $sessionId): void
    {
        DB::transaction(function () use ($userId, $sessionId): void {
            User::query()->lockForUpdate()->findOrFail($userId);

            $sessions = DB::table('simulation_sessions')->where('user_id', $userId)->where('id', $sessionId);
            $session = (clone $sessions)->lockForUpdate()->first(['closed_at']);
            abort_if($session === null, 404);

            // A retry for a closed round should leave the new round intact.
            if ($session->closed_at !== null) {
                return;
            }

            $now = now('UTC');
            $sessions->update(['closed_at' => $now, 'updated_at' => $now]);
            self::createSession($userId);
        }, attempts: 3);
    }

    public static function isActive(Request $request): bool
    {
        $userId = $request->session()->get(self::SESSION_KEY);

        return self::isAvailable($request) && is_int($userId) && $userId === self::userId();
    }
}
