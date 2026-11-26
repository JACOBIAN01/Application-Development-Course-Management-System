import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMyMarks, getMyMajorProjectMarks, getMyProjectBreakdowns } from "../api/marks";
import { getMyVivaMarks } from "../api/viva";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";
import CampusBadge from "../components/CampusBadge";
import StudentMarksTable, { marksSummary } from "../components/StudentMarksTable";

function MarksPortalPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [marks, setMarks] = useState(null);
  const [marksError, setMarksError] = useState(null);
  const [viva, setViva] = useState(null);
  const [vivaError, setVivaError] = useState(null);

  // undefined = not loaded yet; null/object = loaded. Only fetched for
  // students on a Major Project team - nobody else has these marks.
  const [majorProject, setMajorProject] = useState(undefined);
  const [majorProjectError, setMajorProjectError] = useState(null);
  // Component-wise Terminal/Desktop/Mobile marks. Optional extra detail: if
  // it fails to load, those rows simply aren't expandable.
  const [breakdowns, setBreakdowns] = useState(null);
  const isCapstoneTeamed = Boolean(marks?.isCapstoneTeamed);

  useEffect(() => {
    getMyMarks()
      .then((data) => setMarks(data.marks))
      .catch((err) => setMarksError(err.message));

    getMyVivaMarks()
      .then((data) => setViva(data.viva))
      .catch((err) => setVivaError(err.message));

    getMyProjectBreakdowns()
      .then((data) => setBreakdowns(data.breakdowns))
      .catch(() => setBreakdowns(null));
  }, []);

  useEffect(() => {
    if (!isCapstoneTeamed) {
      return;
    }
    getMyMajorProjectMarks()
      .then((data) => setMajorProject(data.majorProject))
      .catch((err) => setMajorProjectError(err.message));
  }, [isCapstoneTeamed]);

  const { grandTotalMax } = marksSummary(marks, viva, majorProject);

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-3xl px-6 py-8">
        <h1 className="text-lg font-semibold text-ink">Marks Portal</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Your project and viva evaluation marks{grandTotalMax !== null ? `, out of ${grandTotalMax} for continuous assessment.` : " for continuous assessment."}
        </p>

        <section className="mt-6 rounded-md border border-surface-border bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Student</p>
          <div className="mt-2 flex items-center gap-2">
            <p className="text-sm font-medium text-ink">{user?.name}</p>
            <CampusBadge campus={user?.campus} />
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">{user?.email}</p>
        </section>

        <section className="mt-6 rounded-md border border-surface-border bg-white p-5">
          <StudentMarksTable
            marks={marks}
            marksError={marksError}
            viva={viva}
            vivaError={vivaError}
            majorProject={majorProject}
            majorProjectLoading={isCapstoneTeamed && majorProject === undefined && !majorProjectError}
            majorProjectError={majorProjectError}
            breakdowns={breakdowns}
          />
        </section>
      </main>
    </div>
  );
}

export default MarksPortalPage;
