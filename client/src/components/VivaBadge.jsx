import { Link } from "react-router-dom";
import { useServerClock, useViva } from "../context/VivaContext";
import { formatCountdown, formatVivaDate, formatVivaTime } from "../utils/vivaTime";
import VivaJoinButton, { joinInfoText } from "./VivaJoinButton";
import { IconCalendar } from "./VivaIcons";
import InfoTip from "./InfoTip";

function BadgeContent({ booking }) {
  const now = useServerClock();
  const startMs = new Date(booking.startAt).getTime();
  const showCountdown = now < startMs;

  return (
    <div
      className="animate-panel-in flex items-center gap-2 rounded-full border border-surface-border/80 bg-white py-1 pl-3 pr-1 text-xs shadow-sm"
    >
      <Link to="/?view=viva" className="flex items-center gap-1.5 font-medium text-ink transition-colors hover:text-accent">
        <IconCalendar className="h-3.5 w-3.5 text-accent" />
        Viva · {formatVivaDate(booking.startAt)}, {formatVivaTime(booking.startAt)}
      </Link>
      {showCountdown && <span className="hidden tabular-nums text-ink-muted md:inline">{formatCountdown(startMs - now)}</span>}
      <InfoTip label="About the Join button" text={joinInfoText(booking)} />
      <VivaJoinButton booking={booking} />
    </div>
  );
}

// Navbar badge for a student with a booked viva. Hidden for everyone else.
function VivaBadge() {
  const { status } = useViva();
  if (!status?.booking) {
    return null;
  }
  return <BadgeContent booking={status.booking} />;
}

export default VivaBadge;
