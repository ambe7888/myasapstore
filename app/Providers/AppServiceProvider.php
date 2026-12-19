<?php

namespace App\Providers;

use App\Models\User;
use App\Models\Plan;
use App\Models\Product;
use App\Observers\UserObserver;
use App\Observers\PlanObserver;
use App\Observers\ProductObserver;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(\App\Services\WebhookService::class);
        $this->app->scoped(\App\Support\RequestCache::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Register the UserObserver
        User::observe(UserObserver::class);
        
        // Register the PlanObserver
        Plan::observe(PlanObserver::class);

        // Register the ProductObserver (invalidates the product listing cache)
        Product::observe(ProductObserver::class);

        // Scheduled promos must start and end on time even when the server's
        // cron (schedule:run) is not set up: after a web response, at most
        // once a minute, apply/restore the bulk product edits that are due.
        if (!$this->app->runningInConsole()) {
            $this->app->terminating(function () {
                try {
                    if (\Illuminate\Support\Facades\Cache::add('product_bulk_edits:due_check', 1, 60)) {
                        app(\App\Services\ProductBulkEditService::class)->processDue();
                    }
                } catch (\Throwable $e) {
                    report($e);
                }
            });
        }

        // Settings are memoized per request (see settingsRows()); drop the copies as soon as one is written.
        $forgetSettings = fn () => app(\App\Support\RequestCache::class)->forgetPrefix('settings:');
        \App\Models\Setting::saved($forgetSettings);
        \App\Models\Setting::deleted($forgetSettings);
        $forgetStoreConfig = fn () => app(\App\Support\RequestCache::class)->forgetPrefix('store_config:');
        \App\Models\StoreConfiguration::saved($forgetStoreConfig);
        \App\Models\StoreConfiguration::deleted($forgetStoreConfig);
        $forgetStoreChecks = fn () => app(\App\Support\RequestCache::class)->forgetPrefix('current_store_ok:');
        \App\Models\Store::deleted($forgetStoreChecks);
        \App\Models\Store::saved($forgetStoreChecks);


        // Configure dynamic storage disks
        try {
            \App\Services\DynamicStorageService::configureDynamicDisks();
        } catch (\Exception $e) {
            // Silently fail during migrations or when database is not ready
        }
    }
}