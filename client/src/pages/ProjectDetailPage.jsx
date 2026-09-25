import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getProject, getProjectTimeline, getExecutableDownloadUrl } from "../api/projects";
import { getDeadlines, getMajorProjectRubric, getCapstoneRubrics } from "../api/settings";
import { getTeam, updateTeamMarks, getTeamCapstoneMarks, updateCapstoneMarks } from "../api/teams";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";
import StatusBadge from "../components/StatusBadge";
import DeadlineBadge from "../components/DeadlineBadge";
import Timeline from "../components/Timeline";
import CommitDetailModal from "../components/CommitDetailModal";
import CampusBadge from "../components/CampusBadge";
import TeamCommitBreakdown from "../components/TeamCommitBreakdown";
import { formatMark } from "../utils/marks";
import { ROLES } from "../constants/roles";

const EXECUTABLE_PROJECT_TYPES = ["Desktop Application", "Mobile Application"];

// Rubric-driven: one row per current Settings.majorProjectRubric component
// plus Final Marks. Admin/teacher get an editable form (saved via
// teamService.updateTeamMarks, which mirrors immediately to the Group
// Project MasterSheet); a student sees the same data read-only.
function TeamMarksSection({ team, rubric, canEdit, onSaved }) {
  const [draft, setDraft] = useState(() => ({ ...team.marks.components }));
  const [finalDraft, setFinalDraft] = useState(team.marks.final);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      const data = await updateTeamMarks(team.id, { components: draft, final: finalDraft });
      onSaved(data.team);
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!canEdit) {
    return (
      <dl className="space-y-2">
        {rubric.map((component) => (
          <div key={component.key} className="flex items-center justify-between text-sm">
            <dt className="text-ink-muted">{component.label}</dt>
            <dd className="font-medium text-ink">
              {formatMark(team.marks.components[component.key])}
              {component.maxMarks !== null ? ` / ${component.maxMarks}` : ""}
            </dd>
          </div>
        ))}
        <div className="flex items-center justify-between border-t border-surface-border pt-2 text-sm">
          <dt className="font-semibold text-ink">Final Marks</dt>
          <dd className="font-semibold text-ink">{formatMark(team.marks.final)}</dd>
        </div>
      </dl>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {rubric.map((component) => (
        <div key={component.key} className="flex items-center justify-between gap-3">
          <label htmlFor={`rubric-${component.key}`} className="text-sm text-ink">
            {component.label}
            {component.maxMarks !== null ? ` (out of ${component.maxMarks})` : ""}
          </label>
          <input
            id={`rubric-${component.key}`}
            type="number"
            value={draft[component.key] ?? ""}
            onChange={(event) =>
              setDraft((prev) => ({
                ...prev,
                [component.key]: event.target.value === "" ? null : Number(event.target.value),
              }))
            }
            className="w-24 rounded-md border border-surface-border px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>
      ))}

      <div className="flex items-center justify-between gap-3 border-t border-surface-border pt-3">
        <label htmlFor="rubric-final" className="text-sm font-semibold text-ink">
          Final Marks
        </label>
        <input
          id="rubric-final"
          type="number"
          value={finalDraft ?? ""}
          onChange={(event) => setFinalDraft(event.target.value === "" ? null : Number(event.target.value))}
          className="w-24 rounded-md border border-surface-border px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none"
        />
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}
      {success && <p className="text-sm text-success">Marks saved and synced to the sheet.</p>}

      <button
        type="submit"
        disabled={saving}
        className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save Marks"}
      </button>
    </form>
  );
}

const CAPSTONE_SUBJECTS = [
  { id: "asd", label: "ASD" },
  { id: "isd", label: "ISD" },
  { id: "de", label: "DE" },
];

const DE_STACKS = [
  { id: "rdbms", label: "RDBMS" },
  { id: "orm", label: "ORM" },
  { id: "mongodb", label: "MongoDB" },
];

// `mark.student` may come back as a raw id or a populated user ref -
// normalize either shape to a plain string for comparison against a team
// member's id.
function getMarkStudentId(mark) {
  const student = mark?.student;
  if (!student) return "";
  if (typeof student === "object") return String(student.id ?? student._id ?? "");
  return String(student);
}

// ASD/ISD: one row per student, one editable number input per rubric
// criterion plus a manually-typed Final column - mirrors TeamMarksSection's
// input styling exactly, just scoped per (student, subject) instead of per
// team.
function FlatSubjectMarkRow({ team, member, subject, rubric, mark, canEdit, onSaved }) {
  const [draft, setDraft] = useState(() => ({ ...(mark?.components || {}) }));
  const [finalDraft, setFinalDraft] = useState(mark?.final ?? null);
  const [remarksDraft, setRemarksDraft] = useState(mark?.remarks ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      await updateCapstoneMarks(team.id, member.id, subject, { components: draft, final: finalDraft, remarks: remarksDraft });
      setSuccess(true);
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!canEdit) {
    return (
      <tr className="border-b border-surface-border last:border-0">
        <td className="py-2 pr-3 align-top text-ink">{member.name}</td>
        {rubric.map((component) => (
          <td key={component.key} className="py-2 px-3 align-top text-ink">
            {formatMark(mark?.components?.[component.key])}
          </td>
        ))}
        <td className="py-2 px-3 align-top font-medium text-ink">{formatMark(mark?.final)}</td>
        <td className="py-2 px-3 align-top text-ink-muted">{mark?.remarks || "—"}</td>
      </tr>
    );
  }

  return (
    <tr className="border-b border-surface-border last:border-0">
      <td className="py-2 pr-3 align-top text-ink">{member.name}</td>
      {rubric.map((component) => (
        <td key={component.key} className="py-2 px-3 align-top">
          <input
            type="number"
            value={draft[component.key] ?? ""}
            onChange={(event) =>
              setDraft((prev) => ({
                ...prev,
                [component.key]: event.target.value === "" ? null : Number(event.target.value),
              }))
            }
            className="w-24 rounded-md border border-surface-border px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </td>
      ))}
      <td className="py-2 px-3 align-top">
        <input
          type="number"
          value={finalDraft ?? ""}
          onChange={(event) => setFinalDraft(event.target.value === "" ? null : Number(event.target.value))}
          className="w-24 rounded-md border border-surface-border px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none"
        />
      </td>
      <td className="py-2 px-3 align-top">
        <textarea
          value={remarksDraft}
          onChange={(event) => setRemarksDraft(event.target.value)}
          rows={2}
          placeholder="Optional"
          className="w-40 rounded-md border border-surface-border px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none"
        />
      </td>
      <td className="py-2 px-3 align-top">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-md border border-surface-border px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save"}
        </button>
        {error && <p className="mt-1 text-xs text-danger">{error}</p>}
        {success && <p className="mt-1 text-xs text-success">Saved.</p>}
      </td>
    </tr>
  );
}

function FlatSubjectMarksTable({ team, subject, rubric, members, marks, canEdit, onSaved }) {
  if (rubric.length === 0) {
    return <p className="text-sm text-ink-muted">No {subject.toUpperCase()} rubric has been configured yet.</p>;
  }
  if (members.length === 0) {
    return <p className="text-sm text-ink-muted">No {subject.toUpperCase()} marks recorded yet.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-surface-border text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <th className="py-2 pr-3">Student</th>
            {rubric.map((component) => (
              <th key={component.key} className="py-2 px-3 font-semibold">
                {component.label}
                {component.maxMarks !== null ? ` (/${component.maxMarks})` : ""}
              </th>
            ))}
            <th className="py-2 px-3 font-semibold">Final</th>
            <th className="py-2 px-3 font-semibold">Remarks</th>
            {canEdit && <th className="py-2 px-3 font-semibold"></th>}
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <FlatSubjectMarkRow
              key={member.id}
              team={team}
              member={member}
              subject={subject}
              rubric={rubric}
              mark={marks.find((mark) => getMarkStudentId(mark) === String(member.id)) || null}
              canEdit={canEdit}
              onSaved={onSaved}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// DE: same per-student rows, but the evaluator picks which of the 3
// sub-rubrics (RDBMS/ORM/MongoDB) apply to a student's actual DB stack via
// checkboxes, and "Final (Computed)" is always server-derived - never a
// client-editable input, even for admins/teachers.
function DeMarksRow({ team, member, rubrics, mark, canEdit, onSaved }) {
  const [selectedStacks, setSelectedStacks] = useState(() => mark?.deStacks || []);
  const [subScores, setSubScores] = useState(() => ({
    rdbms: { ...(mark?.deSubScores?.rdbms || {}) },
    orm: { ...(mark?.deSubScores?.orm || {}) },
    mongodb: { ...(mark?.deSubScores?.mongodb || {}) },
  }));
  const [remarksDraft, setRemarksDraft] = useState(mark?.remarks ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  function toggleStack(stackId) {
    setSelectedStacks((prev) => (prev.includes(stackId) ? prev.filter((id) => id !== stackId) : [...prev, stackId]));
  }

  function updateScore(stackId, key, value) {
    setSubScores((prev) => ({
      ...prev,
      [stackId]: { ...prev[stackId], [key]: value === "" ? null : Number(value) },
    }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      await updateCapstoneMarks(team.id, member.id, "de", { deStacks: selectedStacks, deSubScores: subScores, remarks: remarksDraft });
      setSuccess(true);
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!canEdit) {
    return (
      <tr className="border-b border-surface-border last:border-0">
        <td className="py-2 pr-3 align-top text-ink">{member.name}</td>
        {DE_STACKS.map((stack) => (
          <td key={stack.id} className="py-2 px-3 align-top text-ink-muted">
            {(mark?.deStacks || []).includes(stack.id) ? "Yes" : "—"}
          </td>
        ))}
        {DE_STACKS.flatMap((stack) =>
          (rubrics[stack.id] || []).map((component) => (
            <td key={`${stack.id}-${component.key}`} className="py-2 px-3 align-top text-ink">
              {(mark?.deStacks || []).includes(stack.id)
                ? formatMark(mark?.deSubScores?.[stack.id]?.[component.key])
                : "—"}
            </td>
          ))
        )}
        <td className="py-2 px-3 align-top font-medium text-ink">{formatMark(mark?.final)}</td>
        <td className="py-2 px-3 align-top text-ink-muted">{mark?.remarks || "—"}</td>
      </tr>
    );
  }

  return (
    <tr className="border-b border-surface-border last:border-0">
      <td className="py-2 pr-3 align-top text-ink">{member.name}</td>
      {DE_STACKS.map((stack) => (
        <td key={stack.id} className="py-2 px-3 align-top">
          <input
            type="checkbox"
            checked={selectedStacks.includes(stack.id)}
            onChange={() => toggleStack(stack.id)}
            aria-label={`Use ${stack.label} rubric for ${member.name}`}
            className="h-4 w-4 rounded border-surface-border text-accent focus:outline-none"
          />
        </td>
      ))}
      {DE_STACKS.flatMap((stack) =>
        (rubrics[stack.id] || []).map((component) => (
          <td key={`${stack.id}-${component.key}`} className="py-2 px-3 align-top">
            <input
              type="number"
              disabled={!selectedStacks.includes(stack.id)}
              value={subScores[stack.id]?.[component.key] ?? ""}
              onChange={(event) => updateScore(stack.id, component.key, event.target.value)}
              className="w-20 rounded-md border border-surface-border px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none disabled:bg-surface-subtle disabled:text-ink-muted"
            />
          </td>
        ))
      )}
      <td className="py-2 px-3 align-top font-medium text-ink-muted">{formatMark(mark?.final)}</td>
      <td className="py-2 px-3 align-top">
        <textarea
          value={remarksDraft}
          onChange={(event) => setRemarksDraft(event.target.value)}
          rows={2}
          placeholder="Optional"
          className="w-40 rounded-md border border-surface-border px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none"
        />
      </td>
      <td className="py-2 px-3 align-top">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-md border border-surface-border px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save"}
        </button>
        {error && <p className="mt-1 text-xs text-danger">{error}</p>}
        {success && <p className="mt-1 text-xs text-success">Saved.</p>}
      </td>
    </tr>
  );
}

function DeMarksTable({ team, rubrics, members, marks, canEdit, onSaved }) {
  const hasAnyRubric = DE_STACKS.some((stack) => (rubrics[stack.id] || []).length > 0);
  if (!hasAnyRubric) {
    return <p className="text-sm text-ink-muted">No DE rubric has been configured yet.</p>;
  }
  if (members.length === 0) {
    return <p className="text-sm text-ink-muted">No DE marks recorded yet.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-surface-border text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <th className="py-2 pr-3">Student</th>
            {DE_STACKS.map((stack) => (
              <th key={stack.id} className="py-2 px-3 font-semibold">
                {stack.label}
              </th>
            ))}
            {DE_STACKS.flatMap((stack) =>
              (rubrics[stack.id] || []).map((component) => (
                <th key={`${stack.id}-${component.key}`} className="py-2 px-3 font-semibold">
                  {stack.label}: {component.label}
                  {component.maxMarks !== null ? ` (/${component.maxMarks})` : ""}
                </th>
              ))
            )}
            <th className="py-2 px-3 font-semibold">Final (Computed)</th>
            <th className="py-2 px-3 font-semibold">Remarks</th>
            {canEdit && <th className="py-2 px-3 font-semibold"></th>}
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <DeMarksRow
              key={member.id}
              team={team}
              member={member}
              rubrics={rubrics}
              mark={marks.find((mark) => getMarkStudentId(mark) === String(member.id)) || null}
              canEdit={canEdit}
              onSaved={onSaved}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Per-student, per-subject (ASD/ISD/DE) capstone grading. Purely additive
// alongside TeamMarksSection above, which keeps driving the legacy flat
// per-team rubric unchanged. Tabs (not stacked tables) because the 3
// subjects are deliberately never compared side-by-side and each table can
// already run to 3 students x ~10 criteria.
function CapstoneMarksSection({ team, rubrics, marks, canEdit, onMarksChanged }) {
  const [activeSubject, setActiveSubject] = useState("asd");

  function marksForSubject(subject) {
    return marks.filter((mark) => mark.subject === subject);
  }

  // Staff grade every team member, including ones not graded yet. A student
  // viewer only ever receives their own record(s) from the API, so deriving
  // rows from the marks actually returned (rather than from team.members)
  // keeps a student from seeing a teammate's row rendered at all.
  function visibleMembers(subjectMarks) {
    if (canEdit) return team.members;
    return team.members.filter((member) => subjectMarks.some((mark) => getMarkStudentId(mark) === String(member.id)));
  }

  const activeSubjectMarks = marksForSubject(activeSubject);

  return (
    <>
      <div className="flex gap-1 rounded border border-surface-border p-0.5 text-xs">
        {CAPSTONE_SUBJECTS.map((subject) => (
          <button
            key={subject.id}
            type="button"
            onClick={() => setActiveSubject(subject.id)}
            className={`flex-1 rounded px-3 py-1.5 font-medium transition-colors ${
              activeSubject === subject.id ? "bg-primary text-white" : "text-ink-muted hover:text-ink"
            }`}
          >
            {subject.label}
          </button>
        ))}
      </div>

      <div className="mt-3">
        {activeSubject === "de" ? (
          <DeMarksTable
            team={team}
            rubrics={rubrics.de}
            members={visibleMembers(activeSubjectMarks)}
            marks={activeSubjectMarks}
            canEdit={canEdit}
            onSaved={onMarksChanged}
          />
        ) : (
          <FlatSubjectMarksTable
            team={team}
            subject={activeSubject}
            rubric={rubrics[activeSubject] || []}
            members={visibleMembers(activeSubjectMarks)}
            marks={activeSubjectMarks}
            canEdit={canEdit}
            onSaved={onMarksChanged}
          />
        )}
      </div>
    </>
  );
}

function ProjectDetailPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [project, setProject] = useState(null);
  const [student, setStudent] = useState(null);
  const [projectError, setProjectError] = useState(null);
  const [weeks, setWeeks] = useState(null);
  const [timelineError, setTimelineError] = useState(null);
  const [selectedSha, setSelectedSha] = useState(null);
  const [deadlines, setDeadlines] = useState({});
  const [teamDetails, setTeamDetails] = useState(null);
  const [rubric, setRubric] = useState(null);
  const [capstoneRubrics, setCapstoneRubrics] = useState(null);
  const [capstoneMarks, setCapstoneMarks] = useState(null);

  useEffect(() => {
    // Deadlines depend on the project owner's campus, so this fetch is
    // sequenced after getProject resolves (rather than fired in parallel)
    // to get the owning student's id - resolving deadlines for the
    // viewer's own campus would be wrong when a teacher/admin is viewing
    // another student's project.
    getProject(projectId)
      .then((data) => {
        setProject(data.project);
        setStudent(data.student);
        getDeadlines({ studentId: data.student.id })
          .then((deadlinesData) => setDeadlines(deadlinesData.deadlines))
          .catch(() => {
            // Deadlines are informational - a failure here shouldn't block
            // the rest of the page from loading.
          });

        if (data.project.team) {
          getTeam(data.project.team.id)
            .then((teamData) => setTeamDetails(teamData.team))
            .catch(() => {
              // Marks/breakdown are supplementary - a failure here
              // shouldn't block the rest of the page from loading.
            });
          getMajorProjectRubric()
            .then((rubricData) => setRubric(rubricData.rubric))
            .catch(() => {});
          getCapstoneRubrics()
            .then((rubricsData) => setCapstoneRubrics(rubricsData.rubrics))
            .catch(() => {
              // Supplementary - a failure here shouldn't block the rest of
              // the page from loading.
            });
          getTeamCapstoneMarks(data.project.team.id)
            .then((marksData) => setCapstoneMarks(marksData.marks))
            .catch(() => {
              // Supplementary - a failure here shouldn't block the rest of
              // the page from loading.
            });
        }
      })
      .catch((err) => setProjectError(err.message));

    getProjectTimeline(projectId)
      .then((data) => setWeeks(data.weeks))
      .catch((err) => setTimelineError(err.message));
  }, [projectId]);

  function reloadCapstoneMarks() {
    if (!project?.team) return Promise.resolve();
    return getTeamCapstoneMarks(project.team.id)
      .then((marksData) => setCapstoneMarks(marksData.marks))
      .catch(() => {});
  }

  const canEditMarks = user?.role === ROLES.ADMIN || user?.role === ROLES.TEACHER;

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-5xl px-6 py-8">
        {projectError && (
          <p className="text-sm text-danger">Unable to load this project. Please try again.</p>
        )}

        {!projectError && !project && <p className="text-sm text-ink-muted">Loading project...</p>}

        {project && (
          <>
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-xl font-semibold text-ink">{project.type}</h1>
              <div className="flex items-center gap-2">
                <DeadlineBadge deadline={deadlines[project.type]} />
                <StatusBadge status={project.status} />
              </div>
            </div>

            {student && (
              <section className="mt-6 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Student</h2>
                <div className="mt-2 flex items-center gap-2">
                  <p className="text-sm font-medium text-ink">{student.name}</p>
                  <CampusBadge campus={student.campus} />
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  {student.email} · URN {student.urn || "—"}
                </p>
              </section>
            )}

            <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">Problem Statement</h2>
              {project.problemStatement ? (
                <>
                  <p className="mt-2 text-sm font-medium text-ink">{project.problemStatement.title}</p>
                  <p className="mt-1 text-sm text-ink-muted">{project.problemStatement.description}</p>
                </>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">No problem statement selected yet.</p>
              )}
            </section>

            {!project.team && project.pendingGroup && (
              <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Team</h2>
                <p className="mt-2 text-sm text-ink-muted">
                  Waiting for all of {project.pendingGroup.groupName}'s members to register before your team is
                  formed.
                </p>
                <ul className="mt-2 space-y-1">
                  {project.pendingGroup.members.map((member) => (
                    <li key={member.name} className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                      <span>{member.name}</span>
                      <span className={member.registered ? "text-success" : "text-ink-muted"}>
                        {member.registered ? "Registered" : "Not registered yet"}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">Repository</h2>
              {project.team && (
                <p className="mt-1 text-xs text-ink-muted">
                  Shared team repository - team: {project.team.members.map((member) => member.name).join(" and ")}
                </p>
              )}
              {project.repository ? (
                <>
                  <a
                    href={project.repository.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 block text-sm text-accent hover:underline"
                  >
                    {project.repository.url}
                  </a>
                  <p className="mt-1 text-xs text-ink-muted">
                    {project.lastSyncStatus === "error" ? (
                      <span className="text-danger">Unable to synchronize repository.</span>
                    ) : project.lastSyncedAt ? (
                      `Last synced ${new Date(project.lastSyncedAt).toLocaleString()}`
                    ) : (
                      "Not yet synchronized — synced automatically by the platform on the configured schedule, no action needed"
                    )}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">No repository submitted yet.</p>
              )}
            </section>

            <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">AI Chat History</h2>
              {project.aiChatHistoryLink ? (
                <a
                  href={project.aiChatHistoryLink.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 block text-sm text-accent hover:underline"
                >
                  {project.aiChatHistoryLink.url}
                </a>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">No AI chat history link submitted yet.</p>
              )}
            </section>

            {EXECUTABLE_PROJECT_TYPES.includes(project.type) && (
              <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Executable</h2>
                {project.executable ? (
                  <>
                    <a
                      href={getExecutableDownloadUrl(project.id)}
                      className="mt-2 block text-sm text-accent hover:underline"
                    >
                      {project.executable.filename}
                    </a>
                    <p className="mt-1 text-xs text-ink-muted">
                      Submitted {new Date(project.executable.submittedAt).toLocaleString()}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-ink-muted">No executable submitted yet.</p>
                )}
              </section>
            )}

            {project.team && (
              <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Commit Activity by Member</h2>
                <div className="mt-3">
                  <TeamCommitBreakdown teamId={project.team.id} />
                </div>
              </section>
            )}

            {project.team && teamDetails && rubric && (
              <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Marks</h2>
                {rubric.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-muted">No marking rubric has been configured yet.</p>
                ) : (
                  <div className="mt-3">
                    <TeamMarksSection
                      team={teamDetails}
                      rubric={rubric}
                      canEdit={canEditMarks}
                      onSaved={setTeamDetails}
                    />
                  </div>
                )}
              </section>
            )}

            {project.team && teamDetails && capstoneRubrics && (
              <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Capstone Marks (ASD / ISD / DE)</h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Each team member is graded individually per subject based on their own contribution.
                </p>
                <div className="mt-3">
                  <CapstoneMarksSection
                    team={teamDetails}
                    rubrics={capstoneRubrics}
                    marks={capstoneMarks || []}
                    canEdit={canEditMarks}
                    onMarksChanged={reloadCapstoneMarks}
                  />
                </div>
              </section>
            )}

            <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">Official Timeline</h2>
              {timelineError && (
                <p className="mt-2 text-sm text-danger">Unable to load the timeline. Please try again.</p>
              )}
              {!timelineError && !weeks && <p className="mt-2 text-sm text-ink-muted">Loading timeline...</p>}
              {weeks && <Timeline weeks={weeks} onSelectCommit={setSelectedSha} />}
            </section>
          </>
        )}
      </main>

      {selectedSha && (
        <CommitDetailModal
          projectId={projectId}
          sha={selectedSha}
          onClose={() => setSelectedSha(null)}
        />
      )}
    </div>
  );
}

export default ProjectDetailPage;
