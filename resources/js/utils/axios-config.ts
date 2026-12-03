import axios from 'axios';
import { router } from '@inertiajs/react';
import { toast } from '@/components/custom-toast';

// Set CSRF token for all requests
axios.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest';

// Intercept requests to add fresh CSRF token
axios.interceptors.request.use((config) => {
  let csrfToken = null;
  
  // Try to get CSRF token from meta tag first (most reliable)
  const metaToken = document.head.querySelector('meta[name="csrf-token"]');
  if (metaToken) {
    csrfToken = (metaToken as HTMLMetaElement).content;
  }
  
  // Override with Inertia token if available (fresher after login)
  try {
    if (typeof window !== 'undefined' && (window as any).page?.props?.csrf_token) {
      csrfToken = (window as any).page.props.csrf_token;
    }
  } catch (e) {
    // Ignore errors accessing window.page
  }
  
  if (csrfToken) {
    config.headers['X-CSRF-TOKEN'] = csrfToken;
  }
  
  return config;
});

// Pages prefetched on hover (sidebar links) are cached for 30s. After anything is
// saved or deleted (Inertia form or API call), drop that cache so the next click
// shows fresh data instead of the list as it was before the change.
const flushPrefetchAfterWrite = (method?: string) => {
  if (method && method.toLowerCase() !== 'get') {
    try {
      router.flushAll();
    } catch (e) {
      // Ignore: router not ready yet
    }
  }
};

// Intercept responses to handle demo mode errors
axios.interceptors.response.use(
  (response) => {
    flushPrefetchAfterWrite(response.config?.method);
    return response;
  },
  (error) => {
    flushPrefetchAfterWrite(error.config?.method);
    if (error.response?.status === 403 && error.response?.data?.demo_mode) {
      toast.error(error.response.data.message || 'This action is disabled in demo mode.');
    }
    return Promise.reject(error);
  }
);

export default axios;