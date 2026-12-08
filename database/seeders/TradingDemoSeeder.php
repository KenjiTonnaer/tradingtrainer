<?php

namespace Database\Seeders;

use App\Models\User;
use App\ReplayPeriod;
use App\TradingDemo;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TradingDemoSeeder extends Seeder
{
    public const string DEMO_EMAIL = TradingDemo::EMAIL;

    private const string STARTING_BALANCE_EUR = '10000.00';

    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            return;
        }

        DB::transaction(function (): void {
            $user = User::query()->createOrFirst(
                ['email' => self::DEMO_EMAIL],
                ['name' => 'TradingTrainer Demo', 'password' => Str::random(64)],
            );

            User::query()->lockForUpdate()->findOrFail($user->getKey());

            $hasSession = DB::table('simulation_sessions')
                ->where('user_id', $user->getKey())
                ->lockForUpdate()
                ->first(['id']);

            if ($hasSession !== null) {
                return;
            }

            [$marketStart, $marketEnd] = ReplayPeriod::bounds();
            $now = now('UTC');

            DB::table('simulation_sessions')->insert([
                'user_id' => $user->getKey(),
                'starting_balance_eur' => self::STARTING_BALANCE_EUR,
                'cash_balance_eur' => self::STARTING_BALANCE_EUR,
                'market_start_at' => $marketStart,
                'market_end_at' => $marketEnd,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }, attempts: 3);
    }
}
