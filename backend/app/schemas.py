from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class RoleEnum(str, Enum):
    teacher = "teacher"
    student = "student"


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: RoleEnum


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserRead(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: RoleEnum

    model_config = ConfigDict(from_attributes=True)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserRead


class CourseCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    subject_code: str = Field(min_length=2, max_length=50)


class CourseJoinRequest(BaseModel):
    join_code: str = Field(min_length=4, max_length=20)

    @field_validator("join_code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        return value.upper().strip()


class SessionRead(BaseModel):
    id: int
    course_section_id: int
    started_by: int
    start_time: datetime
    end_time: datetime | None
    status: str

    model_config = ConfigDict(from_attributes=True)


class CourseSummary(BaseModel):
    id: int
    name: str
    subject_code: str
    join_code: str
    teacher_id: int
    status: str
    roster_count: int
    active_session: SessionRead | None = None


class StudentSummary(BaseModel):
    id: int
    name: str
    email: EmailStr


class CourseDetail(CourseSummary):
    students: list[StudentSummary]


class SessionCreate(BaseModel):
    course_section_id: int


class FaceEnrollRequest(BaseModel):
    frames: list[str] = Field(min_length=3, max_length=12)


class FaceStatusResponse(BaseModel):
    enrolled: bool
    enrollment_status: str
    quality_score: float | None = None
    provider: str | None = None
    updated_at: datetime | None = None


class AttendanceCheckInRequest(BaseModel):
    session_id: int
    challenge: str = Field(min_length=3, max_length=30)
    frames: list[str] = Field(min_length=3, max_length=12)
    source: str = Field(default="webcam", max_length=30)

    @field_validator("challenge")
    @classmethod
    def normalize_challenge(cls, value: str) -> str:
        return value.lower().strip()


class AttendanceRecordRead(BaseModel):
    id: int
    session_id: int
    student_id: int
    check_in_time: datetime
    match_confidence: float
    liveness_score: float
    source: str

    model_config = ConfigDict(from_attributes=True)


class AttendanceReportRow(BaseModel):
    record_id: int
    student_id: int
    student_name: str
    session_id: int
    session_started_at: datetime
    check_in_time: datetime
    match_confidence: float
    liveness_score: float


class StudentAttendanceRow(BaseModel):
    record_id: int
    course_name: str
    subject_code: str
    session_id: int
    check_in_time: datetime
    match_confidence: float
    liveness_score: float

