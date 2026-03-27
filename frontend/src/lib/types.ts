export type Role = "teacher" | "student";

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Session {
  id: number;
  course_section_id: number;
  started_by: number;
  start_time: string;
  end_time: string | null;
  status: string;
}

export interface Course {
  id: number;
  name: string;
  subject_code: string;
  join_code: string;
  teacher_id: number;
  status: string;
  roster_count: number;
  active_session: Session | null;
}

export interface FaceStatus {
  enrolled: boolean;
  enrollment_status: string;
  quality_score?: number | null;
  provider?: string | null;
  updated_at?: string | null;
}

export interface AttendanceRow {
  record_id: number;
  student_id: number;
  student_name: string;
  session_id: number;
  session_started_at: string;
  check_in_time: string;
  match_confidence: number;
  liveness_score: number;
}

export interface StudentAttendanceRow {
  record_id: number;
  course_name: string;
  subject_code: string;
  session_id: number;
  check_in_time: string;
  match_confidence: number;
  liveness_score: number;
}
