import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { createConnectionMonitor, probeInternet } from "../lib/connectionMonitor.js";

const OFFLINE_TOAST_ID = "connection-offline";
const ONLINE_TOAST_ID = "connection-online";

export default function ConnectionStatus() {
  const { t } = useLanguage();
  const tRef = useRef(t);
  const offlineToastIdRef = useRef(null);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof document === "undefined" ||
      typeof navigator === "undefined"
    ) {
      return undefined;
    }

    const monitor = createConnectionMonitor({
      windowTarget: window,
      documentTarget: document,
      navigatorTarget: navigator,
      probeInternet,
      onOffline: () => {
        offlineToastIdRef.current = toast.error({
          id: OFFLINE_TOAST_ID,
          title: tRef.current("connectionLost"),
          duration: 0,
        });
      },
      onOnline: () => {
        if (offlineToastIdRef.current) {
          toast.dismiss(offlineToastIdRef.current);
          offlineToastIdRef.current = null;
        }
        toast.success({
          id: ONLINE_TOAST_ID,
          title: tRef.current("connectionRestored"),
        });
      },
    });

    monitor.start();
    return () => monitor.stop();
  }, []);

  return null;
}
