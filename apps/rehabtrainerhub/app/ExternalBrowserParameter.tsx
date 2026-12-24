'use client';

import { useEffect } from 'react';
import { DropExternalBrowserParameter } from './openExternally';

export function ExternalBrowserParameter() {
  // The router starts watching history in its own effect, which runs after this one.
  useEffect(() => {
    const timer = setTimeout(DropExternalBrowserParameter);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
