import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getStudentMarks } from "../api/students";
import AdminShell from "../components/AdminShell";
import VivaAvatar from "../components/VivaAvatar";
import { Skeleton, ui } from "../components/adminUi";
import { IconArrowLeft } from "../components/VivaIcons";
import CampusBadge from "../components/CampusBadge";
import StudentMarksTable, { marksSummary } from "../components/StudentMarksTable";

// Read-only staff view of one student's marks - the same table, values and
// Major Project breakdown the student sees on their own Marks Portal.
function StudentMarksPage() {
  const { studentId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getStudentMarks(studentId)
      .then(setData)
      .catch((err) => setError(err));
  }, [studentId]);

  const { grandTotalMax } = marksSummary(data?.marks, data?.viva, data?.majorProject);

  return (
    <AdminShell
      width="lg"
      back={
        <Link to="/" className="mb-4 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium text-accent transition-colors hover:bg-accent/[0.07]">
          <IconArrowLeft className="h-4 w-4" />
          Students
        </Link>
      }
      title={data ? (
        <span className="flex flex-wrap items-center gap-3">
          <VivaAvatar name={data.student.name} size="lg" />
          {data.student.name}
          <CampusBadge campus={data.student.campus} />
        </span>
      ) : "Student Marks"}
      subtitle={data ? `${data.student.email} · URN ${data.student.urn || "—"}` : undefined}
    >
      {error && (
        <p className={ui.error}>
          {error.status === 404 ? "This student could not be found." : "Unable to load this student's marks. Please try again."}
        </p>
      )}
      {!error && !data && <Skeleton className="h-64" label="Loading student marks" />}

      {data && (
        <section className={ui.cardPad}>
          <h2 className="text-[15px] font-semibold tracking-tight text-ink">Marks</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Project and viva evaluation marks{grandTotalMax !== null ? `, out of ${grandTotalMax} for continuous assessment.` : "."}
            {" Click a project name to see its component marks and feedback."}
          </p>
          <div className="mt-4">
            <StudentMarksTable
              marks={data.marks}
              marksError={data.marksError}
              viva={data.viva}
              vivaError={data.vivaError}
              majorProject={data.majorProject}
              majorProjectLoading={false}
              majorProjectError={data.majorProjectError}
              breakdowns={data.breakdowns}
              showStaffRemarks
            />
          </div>
          {data.breakdownsError && (
            <p className="mt-3 text-xs text-danger">Component marks for Terminal, Desktop and Mobile could not be loaded.</p>
          )}
        </section>
      )}
    </AdminShell>
  );
}

export default StudentMarksPage;
