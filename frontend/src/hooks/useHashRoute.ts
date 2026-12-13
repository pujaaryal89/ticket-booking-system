import { useSyncExternalStore } from 'react';

// Tiny hash router (#/ and #/admin) so no routing library is needed.
function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

export function useHashRoute(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash || '#/');
}
