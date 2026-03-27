import { useEffect, useState, type FormEvent } from "react";

import CaptureSequencePanel from "../components/CaptureSequencePanel";
import api, { getApiError } from "../lib/api";
import type { Course, FaceStatus, Session, StudentAttendanceRow } from "../lib/types";

const CHALLENGES = [
  { value: "turn_left", label: "Turn your head slightly left" },
  { value: "turn_right", label: "Turn your head slightly right" },
  { value: "blink", label: "Blink once naturally" },
];

export default function StudentDashboard() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [faceStatus, setFaceStatus] = useState<FaceStatus | null>(null);
  const [attendance, setAttendance] = useState<StudentAttendanceRow[]>([]);
  const [joinCode, setJoinCode] = useState("");
  const [selectedChallenge, setSelectedChallenge] = useState("turn_left");
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadDashboard() {
    const [coursesResponse, faceResponse, attendanceResponse] = await Promise.all([
      api.get<Course[]>("/courses"),
      api.get<FaceStatus>("/face/status"),
      api.get<StudentAttendanceRow[]>("/attendance/students/me"),
    ]);
    setCourses(coursesResponse.data);
    setFaceStatus(faceResponse.data);
    setAttendance(attendanceResponse.data);
  }

  useEffect(() => {
    void loadDashboard().catch((loadError) => setError(getApiError(loadError, "Unable to load dashboard.")));
  }, []);

  async function joinCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.post("/courses/join", { join_code: joinCode });
      setJoinCode("");
      setMessage("Joined class successfully.");
      await loadDashboard();
    } catch (joinError) {
      setError(getApiError(joinError, "Unable to join class."));
    } finally {
      setBusy(false);
    }
  }

  async function handleEnroll(frames: string[]) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.post("/face/enroll", { frames });
      setMessage("Face profile enrolled successfully.");
      await loadDashboard();
    } catch (enrollError) {
      setError(getApiError(enrollError, "Unable to enroll face profile."));
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckIn(frames: string[]) {
    if (!activeSession) {
      return;
    }

    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.post("/attendance/check-in", {
        session_id: activeSession.id,
        challenge: selectedChallenge,
        frames,
        source: "webcam",
      });
      setMessage("Attendance marked successfully.");
      setActiveSession(null);
      await loadDashboard();
    } catch (checkInError) {
      setError(getApiError(checkInError, "Unable to verify attendance."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="grid gap-6 lg:grid-cols-[0.88fr_1.12fr]">
        <div className="rounded-[2rem] border border-white/70 bg-white/80 p-6 shadow-card backdrop-blur">
          <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Student dashboard</p>
          <h2 className="mt-3 font-display text-4xl text-slate-950">Join classes, enroll once, and check in when a session opens.</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-[1.5rem] bg-slate-50 p-4">
              <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Face profile</p>
              <p className="mt-2 text-lg font-semibold text-slate-950">
                {faceStatus?.enrolled ? "Ready for attendance" : "Enrollment needed"}
              </p>
              <p className="mt-2 text-sm text-slate-600">
                {faceStatus?.enrolled
                  ? `Quality ${(faceStatus.quality_score ?? 0).toFixed(2)} · ${faceStatus.provider}`
                  : "Complete the enrollment capture before trying to check in."}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-slate-50 p-4">
              <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Joined classes</p>
              <p className="mt-2 text-lg font-semibold text-slate-950">{courses.length}</p>
              <p className="mt-2 text-sm text-slate-600">You can belong to multiple course sections at the same time.</p>
            </div>
          </div>
        </div>

        <form className="rounded-[2rem] border border-slate-200 bg-slate-950 p-6 text-white shadow-card" onSubmit={(event) => void joinCourse(event)}>
          <p className="text-xs uppercase tracking-[0.3em] text-mint">Join with class code</p>
          <h3 className="mt-3 font-display text-3xl">Enter the code your teacher shared.</h3>
          <div className="mt-5 flex flex-col gap-4 md:flex-row">
            <input
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              placeholder="ABC123"
              required
              className="flex-1 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 font-mono uppercase outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-full bg-accent px-5 py-3 text-sm font-semibold text-white transition hover:bg-white hover:text-slate-950 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {busy ? "Working..." : "Join class"}
            </button>
          </div>
        </form>
      </section>

      {message ? <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}

      <CaptureSequencePanel
        title={faceStatus?.enrolled ? "Refresh face profile" : "Enroll your face profile"}
        description="Capture a short guided sequence in good lighting. The system stores an embedding only, not the raw images."
        challenge="Look into the camera"
        busy={busy}
        onCapture={handleEnroll}
      />

      <section className="card-grid">
        {courses.map((course) => (
          <article key={course.id} className="rounded-[2rem] border border-white/70 bg-white/80 p-6 shadow-card backdrop-blur">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-slate-500">{course.subject_code}</p>
                <h3 className="mt-2 font-display text-3xl text-slate-950">{course.name}</h3>
              </div>
              <div className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.25em] ${course.active_session ? "bg-accent text-white" : "bg-slate-100 text-slate-600"}`}>
                {course.active_session ? "Session live" : "Awaiting session"}
              </div>
            </div>
            <p className="mt-4 text-sm leading-7 text-slate-600">
              {course.active_session
                ? `Attendance is open. Session started ${new Date(course.active_session.start_time).toLocaleString()}.`
                : "Your teacher has not opened attendance for this class yet."}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!course.active_session || !faceStatus?.enrolled}
                onClick={() => setActiveSession(course.active_session)}
                className="rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-accent disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                Open scanner
              </button>
              <div className="rounded-full border border-slate-300 px-4 py-3 text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
                Join code {course.join_code}
              </div>
            </div>
          </article>
        ))}
      </section>

      {activeSession ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Active check-in</p>
              <h3 className="font-display text-3xl text-slate-950">Live attendance verification</h3>
            </div>
            <div className="flex items-center gap-3">
              <select
                value={selectedChallenge}
                onChange={(event) => setSelectedChallenge(event.target.value)}
                className="rounded-full border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700 outline-none"
              >
                {CHALLENGES.map((challenge) => (
                  <option key={challenge.value} value={challenge.value}>
                    {challenge.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setActiveSession(null)}
                className="rounded-full border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-950 hover:text-slate-950"
              >
                Close
              </button>
            </div>
          </div>

          <CaptureSequencePanel
            title="Mark attendance"
            description="Perform the selected challenge naturally while the capture sequence runs."
            challenge={CHALLENGES.find((item) => item.value === selectedChallenge)?.label ?? selectedChallenge}
            busy={busy}
            onCapture={handleCheckIn}
          />
        </section>
      ) : null}

      <section className="rounded-[2rem] border border-white/70 bg-white/80 p-6 shadow-card backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Your attendance history</p>
            <h3 className="mt-2 font-display text-3xl text-slate-950">Recent check-ins</h3>
          </div>
        </div>
        <div className="mt-6 overflow-hidden rounded-[1.5rem] border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Course</th>
                <th className="px-4 py-3 font-medium">Time</th>
                <th className="px-4 py-3 font-medium">Match</th>
                <th className="px-4 py-3 font-medium">Liveness</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {attendance.length ? (
                attendance.map((row) => (
                  <tr key={row.record_id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-950">{row.course_name}</div>
                      <div className="text-xs uppercase tracking-[0.2em] text-slate-500">{row.subject_code}</div>
                    </td>
                    <td className="px-4 py-3">{new Date(row.check_in_time).toLocaleString()}</td>
                    <td className="px-4 py-3">{row.match_confidence.toFixed(2)}</td>
                    <td className="px-4 py-3">{row.liveness_score.toFixed(2)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="px-4 py-6 text-slate-500" colSpan={4}>
                    No attendance records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

