<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Scheduled bulk edits: a promo can start later (starts_at, applied to the
     * products chosen at the time, product_ids) and end by itself (ends_at,
     * the batch is then restored automatically).
     */
    public function up(): void
    {
        Schema::table('product_bulk_edits', function (Blueprint $table) {
            // scheduled → applied → reverted, or scheduled → cancelled
            $table->string('status', 20)->default('applied')->after('product_count');
            $table->timestamp('starts_at')->nullable()->after('status');
            $table->timestamp('ends_at')->nullable()->after('starts_at');
            $table->json('product_ids')->nullable()->after('ends_at');

            $table->index(['status', 'starts_at']);
            $table->index(['status', 'ends_at']);
        });
    }

    public function down(): void
    {
        Schema::table('product_bulk_edits', function (Blueprint $table) {
            $table->dropIndex(['status', 'starts_at']);
            $table->dropIndex(['status', 'ends_at']);
            $table->dropColumn(['status', 'starts_at', 'ends_at', 'product_ids']);
        });
    }
};
