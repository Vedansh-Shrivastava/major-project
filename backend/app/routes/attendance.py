from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_role
from app.models import AttendanceRecord, AttendanceSession, CourseSection, Enrollment, FaceProfile, User
from app.schemas import AttendanceCheckInRequest, AttendanceRecordRead, AttendanceReportRow, StudentAttendanceRow
from app.services.audit import log_action
from app.services.face import FaceProcessingError, face_engine

router = APIRouter(prefix="/attendance", tags=["attendance"])


@router.post("/check-in", response_model=AttendanceRecordRead, status_code=status.HTTP_201_CREATED)
def check_in(
    payload: AttendanceCheckInRequest,
    db: Session = Depends(get_db),
    student: User = Depends(require_role("student")),
) -> AttendanceRecordRead:
    session = db.get(AttendanceSession, payload.session_id)
    if not session or session.status != "active":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Session is not active")

    enrolled = db.scalar(
        select(Enrollment).where(
            and_(Enrollment.course_section_id == session.course_section_id, Enrollment.student_id == student.id)
        )
    )
    if not enrolled:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student is not enrolled in this course")

    existing = db.scalar(
        select(AttendanceRecord).where(and_(AttendanceRecord.session_id == payload.session_id, AttendanceRecord.student_id == student.id))
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Attendance already marked for this session")

    profile = db.scalar(select(FaceProfile).where(FaceProfile.user_id == student.id))
    if not profile:
        raise HTTPException(status_code=status.HTTP_412_PRECONDITION_FAILED, detail="Face enrollment is required")

    try:
        result = face_engine.verify(payload.frames, profile.embedding_vector, payload.challenge)
    except FaceProcessingError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    if not result.accepted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "message": "Face verification failed",
                "match_confidence": result.match_confidence,
                "liveness_score": result.liveness_score,
            },
        )

    record = AttendanceRecord(
        session_id=payload.session_id,
        student_id=student.id,
        match_confidence=result.match_confidence,
        liveness_score=result.liveness_score,
        source=payload.source,
        validation_meta=result.diagnostics,
    )
    db.add(record)
    log_action(
        db,
        actor_user_id=student.id,
        action="attendance_check_in",
        entity_type="attendance_record",
        entity_id=str(payload.session_id),
        metadata=result.diagnostics,
    )
    db.commit()
    db.refresh(record)
    return AttendanceRecordRead.model_validate(record)


@router.get("/courses/{course_id}", response_model=list[AttendanceReportRow])
def course_attendance(
    course_id: int,
    db: Session = Depends(get_db),
    teacher: User = Depends(require_role("teacher")),
) -> list[AttendanceReportRow]:
    course = db.get(CourseSection, course_id)
    if not course or course.teacher_id != teacher.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    rows = db.execute(
        select(
            AttendanceRecord.id,
            AttendanceRecord.student_id,
            User.name,
            AttendanceRecord.session_id,
            AttendanceSession.start_time,
            AttendanceRecord.check_in_time,
            AttendanceRecord.match_confidence,
            AttendanceRecord.liveness_score,
        )
        .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
        .join(User, User.id == AttendanceRecord.student_id)
        .where(AttendanceSession.course_section_id == course_id)
        .order_by(AttendanceRecord.check_in_time.desc())
    ).all()
    return [
        AttendanceReportRow(
            record_id=row.id,
            student_id=row.student_id,
            student_name=row.name,
            session_id=row.session_id,
            session_started_at=row.start_time,
            check_in_time=row.check_in_time,
            match_confidence=row.match_confidence,
            liveness_score=row.liveness_score,
        )
        for row in rows
    ]


@router.get("/students/me", response_model=list[StudentAttendanceRow])
def my_attendance(
    db: Session = Depends(get_db),
    student: User = Depends(require_role("student")),
) -> list[StudentAttendanceRow]:
    rows = db.execute(
        select(
            AttendanceRecord.id,
            CourseSection.name,
            CourseSection.subject_code,
            AttendanceRecord.session_id,
            AttendanceRecord.check_in_time,
            AttendanceRecord.match_confidence,
            AttendanceRecord.liveness_score,
        )
        .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
        .join(CourseSection, CourseSection.id == AttendanceSession.course_section_id)
        .where(AttendanceRecord.student_id == student.id)
        .order_by(AttendanceRecord.check_in_time.desc())
    ).all()
    return [
        StudentAttendanceRow(
            record_id=row.id,
            course_name=row.name,
            subject_code=row.subject_code,
            session_id=row.session_id,
            check_in_time=row.check_in_time,
            match_confidence=row.match_confidence,
            liveness_score=row.liveness_score,
        )
        for row in rows
    ]
