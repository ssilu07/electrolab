import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  NativeAdPluginEvents,
  type NativeAdFeed,
} from '@capacitor-community/admob';
import { adService } from '../services/adService';
import { billingService } from '../services/billingService';

interface NativeAdCardProps {
  /** Base feed identifier (made unique per mount so rapid reopen never collides) */
  feedId: string;
  /** Stable slot key for the native ad inside this feed */
  slotKey: string;
  /** Change this value whenever surrounding filter/search/tab layout changes */
  layoutKey?: string | number;
  /** Optional scroll container ref (used for iOS native scroll tracking) */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  className?: string;
}

let feedMountSeq = 0;

/**
 * AdMob Policy-Safe Native Ad Card
 *
 * - Renders ONLY on native Android/iOS for non-Pro users.
 * - Uses Google Mobile Ads SDK's plugin-owned Small template (with official AdChoices
 *   and "Ad" attribution badge) styled to match ElectroLab's dark theme.
 * - Collapses cleanly to null if offline, no-fill, or Pro is unlocked — never leaves
 *   an empty gap or overlaps modal controls.
 */
export const NativeAdCard: React.FC<NativeAdCardProps> = ({
  feedId,
  slotKey,
  layoutKey,
  scrollContainerRef,
  className = '',
}) => {
  const [isPro, setIsPro] = useState<boolean>(() => billingService.isPro);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const slotRef = useRef<HTMLDivElement | null>(null);
  const feedRef = useRef<NativeAdFeed | null>(null);

  const isNative = Capacitor.isNativePlatform();

  useEffect(() => {
    return billingService.onEntitlementChange(() => {
      setIsPro(billingService.isPro);
    });
  }, []);

  useEffect(() => {
    if (!isNative || isPro || status === 'failed') return;

    let cancelled = false;
    const uniqueFeedId = `${feedId}-${++feedMountSeq}`;
    let localFeed: NativeAdFeed | null = null;
    const handles: Array<{ remove: () => Promise<void> }> = [];

    // Defer native ad creation slightly so modal open/close transitions stay 60fps
    // and rapid open/close taps cancel cleanly before touching native AdMob.
    const startTimer = window.setTimeout(() => {
      if (cancelled) return;
      void (async () => {
      const feed = await adService.createNativeAdFeed(
        uniqueFeedId,
        scrollContainerRef?.current ?? null
      );

      if (cancelled || !feed) {
        if (feed) {
          await adService.destroyNativeAdFeed(feed);
        } else if (!cancelled) {
          setStatus('failed');
        }
        return;
      }

      localFeed = feed;
      feedRef.current = feed;

      try {
        const loadedHandle = await feed.addListener(NativeAdPluginEvents.Loaded, (evt) => {
          if (!cancelled && evt.slotKey === slotKey) {
            adService.recordNativeLoadSuccess();
            setStatus('loaded');
          }
        });
        handles.push(loadedHandle);

        const failedHandle = await feed.addListener(NativeAdPluginEvents.FailedToLoad, (evt) => {
          if (!cancelled && evt.slotKey === slotKey) {
            adService.recordNativeLoadFailure();
            setStatus('failed');
          }
        });
        handles.push(failedHandle);
      } catch {
        // Listener attachment failed — destroy cleanly
        if (!cancelled) setStatus('failed');
        await adService.destroyNativeAdFeed(feed);
        feedRef.current = null;
        return;
      }

      if (!cancelled && slotRef.current) {
        try {
          feed.attach(slotKey, slotRef.current);
        } catch {
          setStatus('failed');
        }
      }
      })();
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      const el = slotRef.current;
      const feed = localFeed ?? feedRef.current;
      feedRef.current = null;

      void (async () => {
        for (const h of handles) {
          try {
            await h.remove();
          } catch {
            // ignore
          }
        }
        if (feed && el) {
          try {
            feed.detach(el);
          } catch {
            // ignore
          }
        }
        await adService.destroyNativeAdFeed(feed);
      })();
    };
  }, [feedId, slotKey, isNative, isPro, scrollContainerRef]);

  // Re-measure native overlay whenever surrounding filter/search layout changes
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || status === 'failed') return;
    feed.invalidateLayout().catch(() => {});
  }, [layoutKey, status]);

  if (!isNative || isPro || status === 'failed') {
    return null;
  }

  return (
    <div
      className={`col-span-full w-full rounded-2xl overflow-hidden border border-slate-700/60 bg-slate-900/70 transition-opacity duration-200 ${
        status === 'loaded' ? 'opacity-100' : 'opacity-90'
      } ${className}`}
      aria-label="Sponsored content"
    >
      {/* Stable 132px slot (>= 120px minimum required by NativeAdTemplate.Small) */}
      <div
        ref={slotRef}
        className="w-full h-[132px] min-h-[120px] block"
      />
    </div>
  );
};
