import { useEffect, useRef, useState } from "react";

export const COOKIE_STORAGE_KEY = "cookie-consent-v2";

export function CookieBanner() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [enabled, setEnabled] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const open = () => {
      try {
        setEnabled(localStorage.getItem(COOKIE_STORAGE_KEY) !== "declined");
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
    <dialog ref={dialog} aria-labelledby="cookie-settings-title"
      style={{margin:"auto",padding:"2rem",borderRadius:"1rem",background:"#181323",color:"white",maxWidth:"90vw"}}>
      <h2 id="cookie-settings-title">Cookie settings</h2>
      <p style={{margin:"1rem 0"}}>Current setting: {enabled ? "Accept all" : "Essential only"}</p>
      <div className="flex flex-wrap gap-3">
        <button className="rounded-full border px-4 py-2" onClick={() => save("accepted")}>Accept all</button>
        <button className="rounded-full border px-4 py-2" onClick={() => save("declined")}>Essential only</button>
      </div>
      <button className="mt-4 underline" onClick={() => dialog.current?.close()}>Close</button>
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
