import { useEffect, useRef, useState } from "react";
import { useServerClock, useViva } from "../context/VivaContext";
import { formatVivaTime } from "../utils/vivaTime";
import { IconVideo } from "./VivaIcons";

const RETRY_MS = 5000;

// Join is live only inside the booking's join window (2 min before the
// seat to 2 min after, or later if staff reopened it). The backend only
// sends the Meet link inside that window, so when the window opens this
// re-fetches to receive it - retrying, since the server may be waking up.
function VivaJoinButton({ booking, size = "sm" }) {
  const { refresh } = useViva();
  const now = useServerClock();
  const [connecting, setConnecting] = useState(false);
  const retryTimer = useRef(null);

  const opensAt = new Date(booking.joinOpensAt).getTime();
  const closesAt = new Date(booking.joinClosesAt).getTime();
  const isOpen = now >= opensAt && now < closesAt;
  const isOver = now >= closesAt;
  const needsLink = isOpen && !booking.meetLink;

  useEffect(() => {
    if (!needsLink) {
      setConnecting(false);
      return undefined;
    }
    setConnecting(true);
    function retryLater() {
      retryTimer.current = setTimeout(attempt, RETRY_MS);
    }
    function attempt() {
      refresh()
        .then((latest) => {
          if (!latest?.booking?.meetLink) retryLater();
        })
        .catch(retryLater);
    }
    attempt();
    return () => clearTimeout(retryTimer.current);
  }, [needsLink, refresh]);

  // The window closed while a link was held - drop it.
  useEffect(() => {
    if (isOver && booking.meetLink) {
      refresh().catch(() => {});
    }
  }, [isOver, booking.meetLink, refresh]);

  const canJoin = isOpen && Boolean(booking.meetLink);
  const sizeClasses = size === "md" ? "h-10 px-5 text-sm" : "h-8 px-3.5 text-xs";

  let label = `Opens ${formatVivaTime(opensAt)}`;
  if (connecting) label = "Connecting…";
  if (isOver) label = "Viva ended";

  return (
    <>
      {/* Announced once when Join becomes available - not the ticking countdown. */}
      <span className="sr-only" aria-live="polite">
        {canJoin ? "Join is now available." : ""}
      </span>
      {canJoin ? (
        <a
          key="live"
          href={booking.meetLink}
          target="_blank"
          rel="noopener noreferrer"
          className={`animate-panel-in inline-flex items-center gap-2 rounded-full bg-accent font-semibold text-white shadow-[0_6px_16px_-6px_rgba(43,120,188,0.7)] outline-none transition duration-200 ease-apple hover:-translate-y-px hover:bg-primary focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 active:scale-[0.97] ${sizeClasses}`}
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-white motion-reduce:animate-none" aria-hidden="true" />
          <IconVideo className="h-4 w-4" />
          Join Viva
        </a>
      ) : (
        <button
          key="idle"
          type="button"
          disabled
          className={`animate-panel-in inline-flex cursor-not-allowed items-center gap-2 rounded-full bg-surface-light font-medium text-ink-muted ${sizeClasses}`}
        >
          <IconVideo className="h-4 w-4 opacity-70" />
          {label}
        </button>
      )}
    </>
  );
}

export function joinInfoText(booking) {
  return `Join turns on 2 minutes before your viva (${formatVivaTime(booking.startAt)} IST) and turns off 2 minutes after it ends (${formatVivaTime(
    new Date(new Date(booking.endAt).getTime() + 2 * 60000)
  )} IST). If you get disconnected, ask your instructor to reopen it.`;
}

export default VivaJoinButton;
