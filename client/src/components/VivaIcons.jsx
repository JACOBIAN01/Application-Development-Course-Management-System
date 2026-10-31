// One consistent line-icon set for the viva screens: 20px grid, 1.5
// stroke, rounded joins. Decorative by default (aria-hidden) - every
// icon sits next to a text label.
function Icon({ children, className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export const IconVideo = (p) => (
  <Icon {...p}>
    <rect x="2.5" y="5" width="11" height="10" rx="2.5" />
    <path d="M13.5 8.5 17.5 6v8l-4-2.5" />
  </Icon>
);
export const IconCalendar = (p) => (
  <Icon {...p}>
    <rect x="3" y="4" width="14" height="13" rx="2.5" />
    <path d="M3 8h14M7 2.5V5M13 2.5V5" />
  </Icon>
);
export const IconClock = (p) => (
  <Icon {...p}>
    <circle cx="10" cy="10" r="7.25" />
    <path d="M10 6v4l2.75 1.75" />
  </Icon>
);
export const IconUser = (p) => (
  <Icon {...p}>
    <circle cx="10" cy="7" r="3.25" />
    <path d="M3.75 17c.8-3 3.3-4.75 6.25-4.75S15.45 14 16.25 17" />
  </Icon>
);
export const IconUsers = (p) => (
  <Icon {...p}>
    <circle cx="7.5" cy="7.5" r="2.75" />
    <path d="M2.5 16.5c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" />
    <path d="M13 5a2.5 2.5 0 0 1 0 5M14.5 12.75c1.6.5 2.6 1.8 3 3.75" />
  </Icon>
);
export const IconCheck = (p) => (
  <Icon {...p}>
    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
  </Icon>
);
export const IconX = (p) => (
  <Icon {...p}>
    <path d="m5.5 5.5 9 9M14.5 5.5l-9 9" />
  </Icon>
);
export const IconSearch = (p) => (
  <Icon {...p}>
    <circle cx="8.75" cy="8.75" r="5.25" />
    <path d="m12.75 12.75 4 4" />
  </Icon>
);
export const IconDownload = (p) => (
  <Icon {...p}>
    <path d="M10 3v9.5M6 9l4 4 4-4M3.5 16.5h13" />
  </Icon>
);
export const IconPlus = (p) => (
  <Icon {...p}>
    <path d="M10 4v12M4 10h12" />
  </Icon>
);
export const IconArrowRight = (p) => (
  <Icon {...p}>
    <path d="M4 10h12M11.5 5.5 16 10l-4.5 4.5" />
  </Icon>
);
export const IconRefresh = (p) => (
  <Icon {...p}>
    <path d="M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3h-3" />
  </Icon>
);
export const IconTrash = (p) => (
  <Icon {...p}>
    <path d="M4 6h12M8 6V4.5h4V6M5.5 6l.75 10h7.5L14.5 6" />
  </Icon>
);
export const IconMove = (p) => (
  <Icon {...p}>
    <path d="M3.5 7h11.5l-3-3M16.5 13H5l3 3" />
  </Icon>
);
export const IconPencil = (p) => (
  <Icon {...p}>
    <path d="M12.75 3.75 16.25 7.25 7 16.5H3.5V13z" />
  </Icon>
);
export const IconGrid = (p) => (
  <Icon {...p}>
    <rect x="3" y="3" width="5.5" height="5.5" rx="1.5" />
    <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.5" />
    <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.5" />
    <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.5" />
  </Icon>
);
export const IconSun = (p) => (
  <Icon {...p}>
    <circle cx="10" cy="10" r="3.25" />
    <path d="M10 2.5v1.75M10 15.75v1.75M2.5 10h1.75M15.75 10h1.75M4.7 4.7l1.25 1.25M14.05 14.05l1.25 1.25M4.7 15.3l1.25-1.25M14.05 5.95l1.25-1.25" />
  </Icon>
);
export const IconReport = (p) => (
  <Icon {...p}>
    <rect x="4" y="2.75" width="12" height="14.5" rx="2" />
    <path d="M7 7h6M7 10h6M7 13h3.5" />
  </Icon>
);
export const IconBook = (p) => (
  <Icon {...p}>
    <path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H16v12H5.5A1.5 1.5 0 0 0 4 16.5zM4 16.5A1.5 1.5 0 0 0 5.5 18H16" />
  </Icon>
);
export const IconChart = (p) => (
  <Icon {...p}>
    <path d="M3.5 16.5h13M6 13.5V9M10 13.5V5.5M14 13.5v-6" />
  </Icon>
);
export const IconSliders = (p) => (
  <Icon {...p}>
    <path d="M4 5.5h7M14 5.5h2M4 10h2M9 10h7M4 14.5h9M16 14.5h0" />
    <circle cx="12.5" cy="5.5" r="1.5" />
    <circle cx="7.5" cy="10" r="1.5" />
    <circle cx="14.5" cy="14.5" r="1.5" />
  </Icon>
);
export const IconBuilding = (p) => (
  <Icon {...p}>
    <path d="M3.5 16.5h13M5 16.5V7l5-3.5L15 7v9.5M8.5 16.5v-3.5h3v3.5M8 9.5h.01M12 9.5h.01" />
  </Icon>
);
export const IconShield = (p) => (
  <Icon {...p}>
    <path d="M10 2.75 4.5 5v4.5c0 3.5 2.4 6.2 5.5 7.75 3.1-1.55 5.5-4.25 5.5-7.75V5z" />
  </Icon>
);
export const IconArrowLeft = (p) => (
  <Icon {...p}>
    <path d="M16 10H4M8.5 5.5 4 10l4.5 4.5" />
  </Icon>
);
