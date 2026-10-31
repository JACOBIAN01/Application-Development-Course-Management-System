function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

const SIZES = { sm: "h-7 w-7 text-[11px]", md: "h-9 w-9 text-xs", lg: "h-12 w-12 text-sm" };

// Initials in a soft circle - a person marker without loading photos.
function VivaAvatar({ name, size = "md" }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-surface-light to-[#dbe7f1] font-semibold text-primary ring-1 ring-inset ring-primary/10 ${SIZES[size]}`}
    >
      {initials(name)}
    </span>
  );
}

export default VivaAvatar;
