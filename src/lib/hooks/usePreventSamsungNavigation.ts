import { useEffect } from 'react';

// Detect Samsung browser
const isSamsungBrowser = () => {
  const ua = navigator.userAgent;
  return /SamsungBrowser/i.test(ua) || 
         (/Chrome/i.test(ua) && /Android/i.test(ua) && /Samsung/i.test(ua));
};

export function usePreventSamsungNavigation() {
  useEffect(() => {
    if (!isSamsungBrowser()) return;

    // Prevent default form submission
    const handleSubmit = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    // Prevent navigation on button clicks
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'BUTTON' || target.closest('button')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    // Block popstate/hashchange events that might trigger navigation
    const blockNavigation = (e: PopStateEvent | HashChangeEvent) => {
      if (document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        e.stopPropagation();
        history.pushState(null, '', window.location.href);
      }
    };

    // Prevent back navigation while modal is open
    const preventBackNavigation = () => {
      if (document.querySelector('[role="dialog"]')) {
        history.pushState(null, '', window.location.href);
      }
    };

    // Add event listeners
    document.addEventListener('submit', handleSubmit, true);
    document.addEventListener('click', handleClick, true);
    window.addEventListener('popstate', blockNavigation);
    window.addEventListener('hashchange', blockNavigation);
    
    // Push initial state
    history.pushState(null, '', window.location.href);

    // Cleanup
    return () => {
      document.removeEventListener('submit', handleSubmit, true);
      document.removeEventListener('click', handleClick, true);
      window.removeEventListener('popstate', blockNavigation);
      window.removeEventListener('hashchange', blockNavigation);
    };
  }, []);
}