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
