const ROLE_STYLES = {
  student: "bg-accent/10 text-accent border-accent/20",
  teacher: "bg-warning/10 text-warning border-warning/20",
  admin: "bg-primary/10 text-primary border-primary/20",
};

function RoleBadge({ role }) {
  if (!role) {
    return null;
  }

  const styles = ROLE_STYLES[role] || ROLE_STYLES.student;

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${styles}`}
    >
      {role}
    </span>
  );
}

export default RoleBadge;
