<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Bearer-token auth for the seller mobile app (no Sanctum dependency).
 * Tokens are stored hashed in mobile_tokens; the plain token only exists on the phone.
 */
class MobileAuth
{
    public function handle(Request $request, Closure $next)
    {
        $plain = $request->bearerToken();
        $row = $plain ? DB::table('mobile_tokens')->where('token_hash', hash('sha256', $plain))->first() : null;
        $user = $row ? User::find($row->user_id) : null;

        if (!$user || $user->type !== 'company') {
            return response()->json(['message' => 'Non autorisé.'], 401);
        }

        DB::table('mobile_tokens')->where('id', $row->id)->update(['last_used_at' => now()]);
        Auth::setUser($user);
        $request->attributes->set('mobile_token_id', $row->id);

        return $next($request);
    }
}
