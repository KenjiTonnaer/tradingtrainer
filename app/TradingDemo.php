<?php

namespace App;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class TradingDemo
{
    public const string EMAIL = 'demo@tradingtrainer.test';

    public const string SESSION_KEY = 'trading_demo_user_id';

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

    public static function isActive(Request $request): bool
    {
        $userId = $request->session()->get(self::SESSION_KEY);

        return self::isAvailable($request) && is_int($userId) && $userId === self::userId();
    }
}
