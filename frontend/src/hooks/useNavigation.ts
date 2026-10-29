import { useState, useEffect, useCallback } from 'react';
import type { PageId } from '../types/navigation';

const VALID_PAGES: PageId[] = ['overview', 'analytics', 'posts', 'sources', 'system', 'settings'];

function getPageFromHash(): PageId {
  if (typeof window === 'undefined') return 'overview';
  const raw = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  return VALID_PAGES.includes(raw as PageId) ? (raw as PageId) : 'overview';
}

export function useNavigation(defaultPage: PageId = 'overview') {
  const [activePage, setActivePage] = useState<PageId>(() => {
    const fromHash = getPageFromHash();
    return fromHash || defaultPage;
  });

  const navigateTo = useCallback((page: PageId) => {
    if (!VALID_PAGES.includes(page)) return;
    setActivePage(page);
    window.location.hash = page;
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const page = getPageFromHash();
      setActivePage(page);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  return { activePage, navigateTo };
}
