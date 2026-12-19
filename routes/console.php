<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Scheduled bulk product edits (promos with a start and/or end date).
// Needs the server cron: * * * * * php artisan schedule:run
// (AppServiceProvider also runs it at most once a minute on web traffic, as a fallback.)
\Illuminate\Support\Facades\Schedule::command('products:process-scheduled-edits')->everyMinute()->withoutOverlapping();

// WhatsApp alert to company owners whose plan expires today (09:00, app timezone).
// Moved from app/Console/Kernel.php, which Laravel 12 no longer reads.
\Illuminate\Support\Facades\Schedule::command('plans:send-expiry-whatsapp-alerts')->dailyAt('09:00')->onOneServer();
