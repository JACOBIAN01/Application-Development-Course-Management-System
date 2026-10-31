import { Link, useLocation } from "react-router-dom";
import { m } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import AppHeader from "./AppHeader";
import { SPRING, VivaMotionProvider, fadeUp } from "./VivaMotion";
import { IconBuilding, IconCalendar, IconChart, IconShield, IconSliders, IconUsers } from "./VivaIcons";
import { ROLES } from "../constants/roles";

const NAV = [
  { to: "/", label: "Students", icon: IconUsers, match: (path) => path === "/" || path.startsWith("/students") },
  { to: "/admin/viva", label: "Viva", icon: IconCalendar, match: (path) => path.startsWith("/admin/viva") },
  { to: "/admin/analytics", label: "Analytics", icon: IconChart, match: (path) => path.startsWith("/admin/analytics") },
  { to: "/admin/settings", label: "Config", icon: IconSliders, match: (path) => path.startsWith("/admin/settings") },
  { to: "/admin/users", label: "All Users", icon: IconShield, adminOnly: true, match: (path) => path.startsWith("/admin/users") },
  { to: "/admin/campuses", label: "Campuses", icon: IconBuilding, adminOnly: true, match: (path) => path.startsWith("/admin/campuses") },
];

// Section navigation for staff: the active pill slides between sections.
function AdminNav() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const items = NAV.filter((item) => !item.adminOnly || user?.role === ROLES.ADMIN);

  return (
    <nav aria-label="Admin sections">
      <ul className="flex gap-0.5 overflow-x-auto xl:justify-center">
        {items.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <li key={item.to} className="shrink-0">
              <Link
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent ${
                  active ? "text-primary" : "text-ink-muted hover:text-ink"
                }`}
              >
                {active && (
                  <m.span
                    layoutId="admin-nav-active"
                    transition={SPRING}
                    className="absolute inset-0 rounded-lg bg-accent/[0.08] ring-1 ring-inset ring-accent/15"
                  />
                )}
                <Icon className="relative h-4 w-4" />
                <span className="relative">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const WIDTHS = { md: "max-w-4xl", lg: "max-w-6xl", xl: "max-w-[1440px]" };

// Frame for every staff page: header, section nav, page title, content.
function AdminShell({ title, subtitle, actions, back, width = "xl", children }) {
  return (
    <VivaMotionProvider>
      <div className="min-h-screen bg-surface-subtle">
        <AppHeader nav={<AdminNav />} />
        <m.main variants={fadeUp} initial="initial" animate="animate" className={`mx-auto px-6 py-8 ${WIDTHS[width]}`}>
          {back}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-[28px] font-semibold tracking-tight text-ink">{title}</h1>
              {subtitle && <p className="mt-1 max-w-2xl text-sm text-ink-muted">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
          <div className="mt-6">{children}</div>
        </m.main>
      </div>
    </VivaMotionProvider>
  );
}

export default AdminShell;
