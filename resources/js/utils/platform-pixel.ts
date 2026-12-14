// The platform's own Meta pixel (marketing site, signup, seller dashboard), set by the superadmin.
// The page template loads it and sends the first PageView; this module sends a PageView on
// each later page change and fires the conversions the server queued (signup, payment...).
// Everything goes through trackSingle, so a seller's own pixel never receives these events.

type QueuedEvent = { name: string; id: string; custom?: boolean; data?: Record<string, unknown> };
type PixelProps = { id: string; events?: QueuedEvent[] } | null | undefined;

const FIRED_KEY = 'platform_pixel_fired';
let pixelId: string | null = null;
let lastPath: string | null = null;

function fbq(...args: unknown[]): void {
  try {
    (window as any).fbq?.(...args);
  } catch {
    // Tracking must never break the page.
  }
}

function alreadyFired(eventId: string): boolean {
  try {
    const fired: string[] = JSON.parse(sessionStorage.getItem(FIRED_KEY) || '[]');
    if (fired.includes(eventId)) return true;
    sessionStorage.setItem(FIRED_KEY, JSON.stringify([...fired, eventId].slice(-50)));
  } catch {
    // No sessionStorage (private mode): fire anyway, the server copy has the same id.
  }
  return false;
}

/** Call with every Inertia page (Inertia's "navigate" event, which also fires on the first load). */
export function syncPlatformPixel(page: any): void {
  const pixel: PixelProps = page?.props?.platformPixel;
  pixelId = pixel?.id || null;
  if (!pixelId || typeof (window as any).fbq !== 'function') return;

  // One PageView per page actually visited: the template sent the one of the full page load,
  // and reloads of the same page (filters, partial reloads) are not new views.
  const path = String(page?.url || '').split(/[?#]/)[0];
  if (lastPath !== null && path !== lastPath) fbq('trackSingle', pixelId, 'PageView');
  lastPath = path;

  for (const event of pixel?.events || []) {
    if (!event?.name || !event.id || alreadyFired(event.id)) continue;
    fbq(event.custom ? 'trackSingleCustom' : 'trackSingle', pixelId, event.name, event.data || {}, { eventID: event.id });
  }
}

/** A conversion that only the browser sees, e.g. opening the payment window of a plan. */
export function trackPlatformEvent(name: string, data: Record<string, unknown> = {}, custom = false): void {
  if (!pixelId) return;
  fbq(custom ? 'trackSingleCustom' : 'trackSingle', pixelId, name, data, {
    eventID: `${name.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  });
}
