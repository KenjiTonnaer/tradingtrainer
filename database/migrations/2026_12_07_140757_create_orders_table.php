<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('simulation_session_id')->constrained()->cascadeOnDelete();
            $table->char('client_order_id', 36);
            $table->string('symbol', 12);
            $table->string('timeframe', 4);
            $table->string('side', 4);
            $table->decimal('quantity', 28, 12);
            $table->decimal('price_eur', 28, 12);
            $table->decimal('total_eur', 24, 2);
            $table->dateTime('market_at');
            $table->dateTime('executed_at');

            $table->unique(['simulation_session_id', 'client_order_id']);
            $table->index(['simulation_session_id', 'executed_at', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('orders');
    }
};
