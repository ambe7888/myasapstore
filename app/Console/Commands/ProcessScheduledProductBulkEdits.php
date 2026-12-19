<?php

namespace App\Console\Commands;

use App\Services\ProductBulkEditService;
use Illuminate\Console\Command;

class ProcessScheduledProductBulkEdits extends Command
{
    protected $signature = 'products:process-scheduled-edits';

    protected $description = 'Start the scheduled bulk product edits (promos) whose start date has come and restore those whose end date has come';

    public function handle(ProductBulkEditService $service): int
    {
        $done = $service->processDue();

        if ($done['started'] || $done['ended']) {
            $this->info("Started: {$done['started']}, ended: {$done['ended']}");
        }

        return self::SUCCESS;
    }
}
