import { useEffect, useState, type FormEvent } from "react";

import api, { getApiError } from "../lib/api";
import type { AttendanceRow, Course, Session } from "../lib/types";

export default function TeacherDashboard() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseName, setCourseName] = useState("");
  const [subjectCode, setSubjectCode] = useState("");
  const [attendance, setAttendance] = useState<Record<number, AttendanceRow[]>>({});
  const [busyCourseId, setBusyCourseId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadCourses() {
    const response = await api.get<Course[]>("/courses");
    setCourses(response.data);
  }

  useEffect(() => {
    void loadCourses().catch((loadError) => setError(getApiError(loadError, "Unable to load courses.")));
  }, []);

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await api.post<Course>("/courses", { name: courseName, subject_code: subjectCode });
      setCourseName("");
      setSubjectCode("");
      setMessage("Course section created.");
      await loadCourses();
    } catch (submitError) {
      setError(getApiError(submitError, "Unable to create course."));
    }
  }

  async function toggleSession(course: Course) {
    setBusyCourseId(course.id);
    setError(null);
    setMessage(null);
    try {
      if (course.active_session) {
        await api.post<Session>(`/sessions/${course.active_session.id}/end`);
        setMessage(`Closed session for ${course.name}.`);
      } else {
        await api.post<Session>("/sessions", { course_section_id: course.id });
        setMessage(`Started attendance session for ${course.name}.`);
      }
      await loadCourses();
    } catch (sessionError) {
      setError(getApiError(sessionError, "Unable to update session."));
    } finally {
      setBusyCourseId(null);
    }
  }

  async function loadAttendance(courseId: number) {
    setError(null);
    try {
      const response = await api.get<AttendanceRow[]>(`/attendance/courses/${courseId}`);
      setAttendance((current) => ({ ...current, [courseId]: response.data }));
    } catch (reportError) {
      setError(getApiError(reportError, "Unable to load attendance report."));
    }
  }

  return (
    <div className="space-y-8">
      <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[2rem] border border-white/70 bg-white/80 p-6 shadow-card backdrop-blur">
          <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Teacher control room</p>
          <h2 className="mt-3 font-display text-4xl text-slate-950">Run sections and attendance sessions from one place.</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">
            Create class spaces, share the join code with students, and start live sessions when attendance should open.
          </p>
        </div>
        <form className="rounded-[2rem] border border-slate-200 bg-slate-950 p-6 text-white shadow-card" onSubmit={(event) => void createCourse(event)}>
          <p className="text-xs uppercase tracking-[0.3em] text-mint">Create section</p>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <input
              value={courseName}
              onChange={(event) => setCourseName(event.target.value)}
              placeholder="Course name"
              required
              className="rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none placeholder:text-slate-400"
            />
            <input
              value={subjectCode}
              onChange={(event) => setSubjectCode(event.target.value)}
              placeholder="Subject code"
              required
              className="rounded-2xl border border-white/10 bg-white/10 px-4 py-3 uppercase outline-none placeholder:text-slate-400"
            />
          </div>
          <button type="submit" className="mt-5 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-white transition hover:bg-white hover:text-slate-950">
            Create course
          </button>
        </form>
      </section>

      {message ? <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}

      <section className="card-grid">
        {courses.map((course) => (
          <article key={course.id} className="rounded-[2rem] border border-white/70 bg-white/80 p-6 shadow-card backdrop-blur">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-slate-500">{course.subject_code}</p>
                <h3 className="mt-2 font-display text-3xl text-slate-950">{course.name}</h3>
              </div>
              <div className="rounded-full bg-slate-950 px-4 py-2 text-xs font-semibold uppercase tracking-[0.25em] text-sand">
                {course.active_session ? "Session live" : "Session closed"}
              </div>
            </div>

            <div className="mt-6 grid gap-3 text-sm text-slate-700 md:grid-cols-3">
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Join code</p>
                <p className="mt-2 font-mono text-lg font-semibold text-slate-950">{course.join_code}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Students</p>
                <p className="mt-2 text-lg font-semibold text-slate-950">{course.roster_count}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Latest session</p>
                <p className="mt-2 text-sm font-semibold text-slate-950">
                  {course.active_session ? new Date(course.active_session.start_time).toLocaleString() : "No active session"}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void toggleSession(course)}
                disabled={busyCourseId === course.id}
                className="rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-accent disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {busyCourseId === course.id ? "Working..." : course.active_session ? "End session" : "Start session"}
              </button>
              <button
                type="button"
                onClick={() => void loadAttendance(course.id)}
                className="rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-950 hover:text-slate-950"
              >
                Load attendance
              </button>
            </div>

            {attendance[course.id]?.length ? (
              <div className="mt-6 overflow-hidden rounded-[1.5rem] border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Student</th>
                      <th className="px-4 py-3 font-medium">Check-in</th>
                      <th className="px-4 py-3 font-medium">Match</th>
                      <th className="px-4 py-3 font-medium">Liveness</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {attendance[course.id].map((row) => (
                      <tr key={row.record_id}>
                        <td className="px-4 py-3">{row.student_name}</td>
                        <td className="px-4 py-3">{new Date(row.check_in_time).toLocaleString()}</td>
                        <td className="px-4 py-3">{row.match_confidence.toFixed(2)}</td>
                        <td className="px-4 py-3">{row.liveness_score.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </article>
        ))}
      </section>
    </div>
  );
}

