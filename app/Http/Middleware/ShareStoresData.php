<?php

namespace App\Http\Middleware;

use App\Models\Store;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class ShareStoresData
{
    /**
     * Handle an incoming request.
     *
     * The stores are shared lazily: HandleInertiaRequests (which runs after this
     * middleware) shares its own 'stores' prop, so querying here on every request
     * (Store::all() for admins) was wasted work.
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  \Closure  $next
     * @return mixed
     */
    public function handle(Request $request, Closure $next)
    {
        if (Auth::check()) {
            $user = Auth::user();

            // Superadmin users don't need store data as they don't manage stores
            if ($user->isSuperAdmin()) {
                Inertia::share('stores', []);
            } else if ($user->isAdmin()) {
                // For admin users, get all stores
                Inertia::share('stores', fn () => Store::all());
            } else {
                // For regular users, only get their own stores
                Inertia::share('stores', fn () => Store::where('user_id', $user->id)->get());
            }
        }

        return $next($request);
    }
}
