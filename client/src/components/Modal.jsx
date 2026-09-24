import { useEffect } from "react";

function Modal({ onClose, ariaLabel, maxWidthClassName = "max-w-md", children }) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        onClick={(event) => event.stopPropagation()}
        className={`animate-panel-in max-h-[85vh] w-full overflow-y-auto rounded-lg border border-surface-border bg-white p-6 shadow-card ${maxWidthClassName}`}
      >
        {children}
      </div>
    </div>
  );
}

export default Modal;
