import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { listVivaCampuses, listVivaInstructors, saveMyMeetLink } from "../api/viva";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AdminShell from "../components/AdminShell";
import VivaTodayTab from "../components/VivaTodayTab";
import VivaSlotsTab from "../components/VivaSlotsTab";
import VivaEligibleTab from "../components/VivaEligibleTab";
import { Segmented, SwapPresence } from "../components/VivaMotion";
import { IconCalendar, IconPencil, IconSun, IconUsers, IconVideo } from "../components/VivaIcons";
import { ROLES } from "../constants/roles";

const TABS = [
  { value: "today", label: "Today", icon: <IconSun className="h-4 w-4" /> },
  { value: "slots", label: "Slots", icon: <IconCalendar className="h-4 w-4" /> },
  { value: "eligible", label: "Students", icon: <IconUsers className="h-4 w-4" /> },
];

// Staff's own Meet room: always joinable once saved, so they can open the
// room early and stay in it across their seats.
function MeetingRoomCard({ meetLink, onSaved }) {
  const { showToast } = useToast();
  const [editing, setEditing] = useState(!meetLink);
  const [value, setValue] = useState(meetLink || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const data = await saveMyMeetLink(value);
      onSaved(data.vivaMeetLink);
      setEditing(false);
      showToast("Meet link saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <m.section
      layout
      transition={{ layout: { duration: 0.25 } }}
      className="flex flex-col gap-3 rounded-2xl border border-surface-border/70 bg-white p-4 shadow-card sm:flex-row sm:items-center"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meetLink ? "bg-accent/10 text-accent" : "bg-surface-light text-ink-muted"}`}>
          <IconVideo className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Your meeting room</p>
          <AnimatePresence mode="wait" initial={false}>
            {editing ? (
              <m.form
                key="edit"
                onSubmit={handleSave}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="mt-1 flex flex-wrap items-center gap-2"
              >
                <label htmlFor="meetLink" className="sr-only">
                  Google Meet link
                </label>
                <input
                  id="meetLink"
                  type="url"
                  autoFocus
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                  placeholder="https://meet.google.com/abc-defg-hij"
                  className="min-w-[240px] flex-1 rounded-lg border border-surface-border bg-surface-subtle/60 px-3 py-1.5 text-sm text-ink outline-none transition-shadow focus:border-accent focus:bg-white focus:ring-4 focus:ring-accent/10"
                />
                <button type="submit" disabled={saving} className="rounded-lg bg-primary px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-accent disabled:opacity-60">
                  {saving ? "Saving…" : "Save"}
                </button>
                {meetLink && (
                  <button type="button" onClick={() => setEditing(false)} className="rounded-lg px-2.5 py-1.5 text-sm text-ink-muted hover:bg-surface-light">
                    Cancel
                  </button>
                )}
                {error && <p className="w-full text-xs text-danger">{error}</p>}
              </m.form>
            ) : (
              <m.p key="view" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-0.5 flex items-center gap-2 text-sm text-ink">
                <span className="truncate font-mono text-[13px]">{meetLink.replace("https://", "")}</span>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-accent transition-colors hover:bg-accent/[0.07]"
                >
                  <IconPencil className="h-3.5 w-3.5" />
                  Edit
                </button>
              </m.p>
            )}
          </AnimatePresence>
          <p className="mt-1 text-[11px] text-ink-muted">
            Students receive this link only during their 15 minutes. Keep Meet's "Quick access" off so you admit each student.
          </p>
        </div>
      </div>
      {meetLink ? (
        <m.a
          href={meetLink}
          target="_blank"
          rel="noopener noreferrer"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.97 }}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-white shadow-[0_6px_16px_-6px_rgba(43,120,188,0.7)] outline-none transition-colors hover:bg-primary focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
        >
          <IconVideo className="h-4 w-4" />
          Join Now
        </m.a>
      ) : (
        <button
          type="button"
          disabled
          title="Add your Meet link first"
          className="inline-flex h-10 shrink-0 cursor-not-allowed items-center gap-2 rounded-full bg-surface-light px-5 text-sm font-medium text-ink-muted"
        >
          <IconVideo className="h-4 w-4" />
          Join Now
        </button>
      )}
    </m.section>
  );
}

function VivaPageContent() {
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;
  const [searchParams, setSearchParams] = useSearchParams();
  const [meetLink, setMeetLink] = useState(user?.vivaMeetLink || null);
  const [campuses, setCampuses] = useState(null);
  const [instructors, setInstructors] = useState([]);
  const [loadError, setLoadError] = useState(null);

  const requestedTab = searchParams.get("tab");
  const activeTab = TABS.some((tab) => tab.value === requestedTab) ? requestedTab : "today";
  const selectedStudentId = searchParams.get("student");

  useEffect(() => {
    listVivaCampuses()
      .then((data) => setCampuses(data.campuses))
      .catch((err) => setLoadError(err.message));
    if (isAdmin) {
      listVivaInstructors()
        .then((data) => setInstructors(data.instructors))
        .catch(() => setInstructors([]));
    }
  }, [isAdmin]);

  function openStudent(studentId) {
    setSearchParams({ tab: "today", student: studentId });
  }

  const instructorOptions = instructors.length ? instructors : [{ id: user?.id, name: user?.name, hasMeetLink: Boolean(meetLink) }];

  let content = null;
  if (loadError) {
    content = <p className="rounded-2xl bg-danger/5 px-4 py-3 text-sm text-danger">Unable to load viva settings. Please try again.</p>;
  } else if (!campuses) {
    content = <div className="h-64 animate-pulse rounded-2xl bg-surface-light/60" aria-label="Loading viva" />;
  } else if (activeTab === "today") {
    content = (
      <VivaTodayTab
        isAdmin={isAdmin}
        instructors={instructorOptions}
        currentUserId={user?.id}
        selectedStudentId={selectedStudentId}
        onSelectStudent={openStudent}
      />
    );
  } else if (activeTab === "slots") {
    content = (
      <VivaSlotsTab
        isAdmin={isAdmin}
        currentUserId={user?.id}
        campuses={campuses}
        instructors={instructorOptions}
        hasMeetLink={Boolean(meetLink)}
        onEvaluate={openStudent}
      />
    );
  } else {
    content = <VivaEligibleTab isAdmin={isAdmin} campuses={campuses} onEvaluate={openStudent} />;
  }

  return (
    <AdminShell
      title="Viva"
      subtitle="Schedule, conduct and evaluate vivas. All times are IST."
      actions={<Segmented options={TABS} value={activeTab} onChange={(tab) => setSearchParams({ tab })} ariaLabel="Viva sections" />}
    >
      <MeetingRoomCard meetLink={meetLink} onSaved={setMeetLink} />
      <div className="mt-6">
        <SwapPresence swapKey={campuses ? activeTab : "loading"}>{content}</SwapPresence>
      </div>
    </AdminShell>
  );
}

export default VivaPageContent;
