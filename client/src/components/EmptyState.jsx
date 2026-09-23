const TONE_CLASSES = {
  default: "text-ink-muted",
  danger: "text-danger",
};

function EmptyState({ message, tone = "default" }) {
  return <p className={`text-sm ${TONE_CLASSES[tone] || TONE_CLASSES.default}`}>{message}</p>;
}

export default EmptyState;
