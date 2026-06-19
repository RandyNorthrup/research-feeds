'use client';

import { useEffect, useRef, type ReactNode } from 'react';

type StickySidebarProps = {
  children: ReactNode;
};

const FOOTER_SELECTOR = '.status-bar';
const MIN_SIDEBAR_HEIGHT_PX = 320;

export function StickySidebar({ children }: StickySidebarProps) {
  const sidebarRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const sidebarElement = sidebarRef.current;
    if (sidebarElement === null) {
      return undefined;
    }
    const sidebar: HTMLElement = sidebarElement;

    let frameId: number | null = null;

    function updateAvailableHeight(sidebar: HTMLElement) {
      frameId = null;
      const footer = document.querySelector<HTMLElement>(FOOTER_SELECTOR);
      const sidebarTop = Math.max(0, sidebar.getBoundingClientRect().top);
      const footerTop = footer?.getBoundingClientRect().top ?? window.innerHeight;
      const pinnedBottom = Math.min(window.innerHeight, footerTop);
      const nextHeight = Math.max(MIN_SIDEBAR_HEIGHT_PX, pinnedBottom - sidebarTop);
      sidebar.style.setProperty('--sidebar-available-height', `${nextHeight}px`);
    }

    function scheduleUpdate() {
      if (frameId !== null) {
        return;
      }
      frameId = window.requestAnimationFrame(() => updateAvailableHeight(sidebar));
    }

    const resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scheduleUpdate);
    const footer = document.querySelector<HTMLElement>(FOOTER_SELECTOR);
    if (footer !== null) {
      resizeObserver?.observe(footer);
    }
    resizeObserver?.observe(sidebar);

    updateAvailableHeight(sidebar);
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('scroll', scheduleUpdate, { passive: true });

    return () => {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
      resizeObserver?.disconnect();
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', scheduleUpdate);
    };
  }, []);

  return (
    <aside ref={sidebarRef} className="panel panel--filters">
      <div className="panel--filters__scroll">{children}</div>
    </aside>
  );
}
