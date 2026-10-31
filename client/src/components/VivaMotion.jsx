import { useEffect, useId } from "react";
import { AnimatePresence, LazyMotion, MotionConfig, m } from "framer-motion";

const loadFeatures = () => import("./vivaMotionFeatures").then((module) => module.default);

// Short, calm curves - movement should feel settled, never bouncy.
export const EASE = [0.22, 1, 0.36, 1];
export const SPRING = { type: "spring", stiffness: 420, damping: 36, mass: 0.8 };

export const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.16, ease: EASE } },
};

// Lists fade in with a short stagger. Pass `custom={index}` to each item;
// the delay stops growing after the first rows so long lists (hundreds of
// students) still appear almost at once.
export const listStagger = { animate: {} };

export const listItem = {
  initial: { opacity: 0, y: 6 },
  animate: (index = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: EASE, delay: Math.min(index, 8) * 0.035 },
  }),
};

// Wraps every viva screen. `reducedMotion="user"` turns movement off for
// anyone who has asked their OS to reduce motion.
export function VivaMotionProvider({ children }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.28, ease: EASE }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

// iOS-style segmented control: the selected pill slides between options.
export function Segmented({ options, value, onChange, ariaLabel, size = "md", stretch = false }) {
  const groupId = useId();
  const pad = size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm";
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex rounded-lg bg-surface-light/80 p-0.5 ${stretch ? "flex w-full" : ""}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`relative rounded-md font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent ${pad} ${
              stretch ? "flex-1" : ""
            } ${active ? "text-ink" : "text-ink-muted hover:text-ink"}`}
          >
            {active && (
              <m.span
                layoutId={`seg-${groupId}`}
                transition={SPRING}
                className="absolute inset-0 rounded-md bg-white shadow-[0_1px_2px_rgba(23,43,77,0.12),0_0_0_0.5px_rgba(23,43,77,0.06)]"
              />
            )}
            <span className="relative flex items-center justify-center gap-1.5">
              {option.icon}
              {option.label}
              {option.badge !== undefined && <span className="tabular-nums text-ink-muted">{option.badge}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// Animated dialog: backdrop fades, sheet rises and settles. Render it
// conditionally inside the caller's <AnimatePresence> so it animates out.
export function MotionModal({ onClose, ariaLabel, maxWidthClassName = "max-w-md", children }) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <m.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 px-4 backdrop-blur-[2px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.16 } }}
      onClick={onClose}
    >
      <m.div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        onClick={(event) => event.stopPropagation()}
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING }}
        exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.16 } }}
        className={`max-h-[85vh] w-full overflow-y-auto rounded-2xl border border-surface-border/70 bg-white p-6 shadow-[0_24px_48px_-12px_rgba(23,43,77,0.25)] ${maxWidthClassName}`}
      >
        {children}
      </m.div>
    </m.div>
  );
}

// Content that swaps (tabs, selected student) cross-fades instead of
// jumping.
export function SwapPresence({ swapKey, children, className }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <m.div key={swapKey} variants={fadeUp} initial="initial" animate="animate" exit="exit" className={className}>
        {children}
      </m.div>
    </AnimatePresence>
  );
}
