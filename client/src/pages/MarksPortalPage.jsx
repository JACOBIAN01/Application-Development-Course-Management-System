import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMyMarks } from "../api/marks";
import { getMyVivaMarks } from "../api/viva";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";
import CampusBadge from "../components/CampusBadge";
import {
  INDIVIDUAL_PROJECT_MARK_ROWS,
  TEAM_PROJECT_MARK_ROWS,
  VIVA_MARK_ROWS,
  formatMark,
  grandTotalMax as computeGrandTotalMax,
  computeGrandTotal,
} from "../utils/marks";

function MarksPortalPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [marks, setMarks] = useState(null);
  const [marksError, setMarksError] = useState(null);
  const [viva, setViva] = useState(null);
  const [vivaError, setVivaError] = useState(null);

  useEffect(() => {
    getMyMarks()
      .then((data) => setMarks(data.marks))
      .catch((err) => setMarksError(err.message));

    getMyVivaMarks()
      .then((data) => setViva(data.viva))
      .catch((err) => setVivaError(err.message));
  }, []);

  const projectMarkRows = marks
    ? marks.isCapstoneTeamed
      ? TEAM_PROJECT_MARK_ROWS
      : INDIVIDUAL_PROJECT_MARK_ROWS
    : null;
  const projectRows = marks && projectMarkRows ? projectMarkRows.map((row) => ({ ...row, value: marks[row.key] })) : null;
  const vivaRows = viva ? VIVA_MARK_ROWS.map((row) => ({ ...row, value: viva[row.key] })) : null;
  const allRows = projectRows && vivaRows ? [...projectRows, ...vivaRows] : null;
  const grandTotal = projectMarkRows ? computeGrandTotal(marks, viva, projectMarkRows) : null;
  const grandTotalMax = projectMarkRows ? computeGrandTotalMax(projectMarkRows) : null;

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-2xl px-6 py-8">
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
          <table className="w-full text-left text-sm">
            <thead className="border-b border-surface-border text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="py-2 font-medium">Component</th>
                <th className="py-2 text-right font-medium">Marks</th>
              </tr>
            </thead>
            <tbody>
              {projectRows ? (
                projectRows.map((row) => (
                  <tr key={row.key} className="border-b border-surface-border last:border-0">
                    <td className="py-3 text-ink">{row.label}</td>
                    <td className="py-3 text-right font-medium text-ink">
                      {formatMark(row.value, row.pendingLabel)}
                      {row.value !== null && row.value !== undefined && row.max !== null ? ` / ${row.max}` : ""}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={2} className={`py-3 text-sm ${marksError ? "text-danger" : "text-ink-muted"}`}>
                    {marksError ? "Unable to load project marks. Please try again." : "Loading project marks..."}
                  </td>
                </tr>
              )}

              {vivaRows ? (
                vivaRows.map((row) => (
                  <tr key={row.key} className="border-b border-surface-border last:border-0">
                    <td className="py-3 text-ink">{row.label}</td>
                    <td className="py-3 text-right font-medium text-ink">
                      {formatMark(row.value)}
                      {row.value !== null && row.value !== undefined ? ` / ${row.max}` : ""}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={2} className={`py-3 text-sm ${vivaError ? "text-danger" : "text-ink-muted"}`}>
                    {vivaError ? "Unable to load viva marks. Please try again." : "Loading viva marks..."}
                  </td>
                </tr>
              )}

              {allRows && (
                <tr>
                  <td className="py-3 font-semibold text-ink">Total</td>
                  <td className="py-3 text-right font-semibold text-ink">
                    {formatMark(grandTotal)}
                    {grandTotal !== null ? ` / ${grandTotalMax}` : ""}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}

export default MarksPortalPage;
