<?php

namespace App\Support;

/**
 * Values memoized for the duration of ONE request (or one queued job).
 *
 * Registered as a scoped binding, so Laravel throws it away between requests
 * and between queued jobs: it can never serve data from a previous visit.
 * Used for settings rows that many helpers read several times per page.
 */
class RequestCache
{
    private array $items = [];

    public function remember(string $key, callable $callback): mixed
    {
        if (!array_key_exists($key, $this->items)) {
            $this->items[$key] = $callback();
        }

        return $this->items[$key];
    }

    public function forgetPrefix(string $prefix): void
    {
        foreach (array_keys($this->items) as $key) {
            if (str_starts_with($key, $prefix)) {
                unset($this->items[$key]);
            }
        }
    }

    public function flush(): void
    {
        $this->items = [];
    }
}
