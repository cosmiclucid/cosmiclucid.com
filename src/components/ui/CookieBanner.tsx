import { useEffect, useRef, useState } from "react";

import AuroraButton from "./AuroraButton";
import "./cookie-settings.css";

export const COOKIE_STORAGE_KEY = "cookie-consent-v2";

export function CookieBanner() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const open = () => {
      try {
        setEnabled(localStorage.getItem(COOKIE_STORAGE_KEY) === "accepted");
      } catch {
        setEnabled(false);
      }
      setError("");
      dialog.current?.showModal();
    };
    window.addEventListener("open-cookie-settings", open);
    return () => window.removeEventListener("open-cookie-settings", open);
  }, []);

  function save(value: "accepted" | "declined") {
    try {
      localStorage.setItem(COOKIE_STORAGE_KEY, value);
    } catch {
      setError("Your browser could not save this preference.");
      return;
    }
    dialog.current?.close();
    window.location.reload();
  }

  return (
    <dialog ref={dialog} className="cookie-settings" aria-labelledby="cookie-settings-title">
      <h2 id="cookie-settings-title">Cookie settings</h2>
      <p className="cookie-settings__status">Current setting: {enabled ? "Accept all" : "Essential only"}</p>
      <div className="cookie-settings__actions">
        <AuroraButton label="Accept all" onClick={() => save("accepted")} />
        <AuroraButton label="Essential only" onClick={() => save("declined")} />
      </div>
      <button type="button" className="cookie-settings__close" aria-label="Close cookie settings" onClick={() => dialog.current?.close()}>×</button>
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
