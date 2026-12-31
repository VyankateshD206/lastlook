import { useEffect, useState } from "react";

export default function OfflineStatus() {
  const [status, setStatus] = useState("Preparing offline use…");
  useEffect(() => {
    if (import.meta.env.DEV) {
      setStatus("Offline use is available in the production build");
      return;
    }
    if (!("serviceWorker" in navigator)) {
      setStatus("Offline use unavailable in this browser");
      return;
    }
    let active = true;
    const ready = () => {
      if (active && navigator.serviceWorker.controller)
        setStatus("Offline ready");
    };
    navigator.serviceWorker.addEventListener("controllerchange", ready);
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((registration) => {
        if (!registration.installing && !registration.waiting) ready();
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (
            worker.state === "redundant" &&
            !navigator.serviceWorker.controller &&
            active
          )
            setStatus(
              "Offline setup unavailable — reconnect and reload to retry",
            );
        });
      })
      .catch(() => {
        if (active)
          setStatus(
            "Offline setup unavailable — reconnect and reload to retry",
          );
      });
    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener("controllerchange", ready);
    };
  }, []);
  return (
    <span role="status" data-testid="offline-status">
      {status} · Your documents stay in this browser
    </span>
  );
}
