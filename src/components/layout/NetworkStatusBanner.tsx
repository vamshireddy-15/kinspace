import { Wifi, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export function NetworkStatusBanner() {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [reconnected, setReconnected] = useState(false);
  const wasOfflineRef = useRef(!online);

  useEffect(() => {
    let timer: number | undefined;

    const handleOffline = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      wasOfflineRef.current = true;
      setReconnected(false);
      setOnline(false);
    };

    const handleOnline = () => {
      setOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setReconnected(true);
        timer = window.setTimeout(() => setReconnected(false), 4000);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (online && !reconnected) return null;

  return (
    <div
      className={online ? 'network-banner is-online' : 'network-banner is-offline'}
      role="status"
      aria-live="polite"
    >
      {online ? (
        <>
          <Wifi size={16} aria-hidden="true" />
          <span>Back online — reconnecting to Kinspace.</span>
        </>
      ) : (
        <>
          <WifiOff size={16} aria-hidden="true" />
          <span>
            You are offline. Saved trip itineraries remain read-only; live syncing pauses until you
            reconnect.
          </span>
        </>
      )}
    </div>
  );
}
