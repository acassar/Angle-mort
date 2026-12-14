import { useEffect, useRef, type ReactNode } from "react";

/** Feuille modale native (<dialog>) : focus, Échap et accessibilité fournis par le navigateur. */
export function Dialog({ title, onClose, children, kicker }: { title: string; onClose: () => void; children: ReactNode; kicker?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="sheet-grip" aria-hidden="true" />
      {kicker && <div className="kicker">{kicker}</div>}
      <h2 id="sheet-title">{title}</h2>
      {children}
    </dialog>
  );
}
