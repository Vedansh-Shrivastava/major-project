from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_role
from app.models import AttendanceSession, CourseSection, Enrollment, User
from app.schemas import SessionCreate, SessionRead
from app.services.audit import log_action

router = APIRouter(tags=["sessions"])


@router.post("/sessions", response_model=SessionRead, status_code=status.HTTP_201_CREATED)
def start_session(
    payload: SessionCreate,
    db: Session = Depends(get_db),
    teacher: User = Depends(require_role("teacher")),
) -> SessionRead:
    course = db.get(CourseSection, payload.course_section_id)
    if not course or course.teacher_id != teacher.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    active = db.scalar(
        select(AttendanceSession).where(
            and_(AttendanceSession.course_section_id == payload.course_section_id, AttendanceSession.status == "active")
        )
    )
    if active:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An active session already exists")

    session = AttendanceSession(course_section_id=payload.course_section_id, started_by=teacher.id, status="active")
    db.add(session)
    log_action(db, actor_user_id=teacher.id, action="start_session", entity_type="session", entity_id=str(payload.course_section_id))
    db.commit()
    db.refresh(session)
    return SessionRead.model_validate(session)


@router.post("/sessions/{session_id}/end", response_model=SessionRead)
def end_session(
    session_id: int,
    db: Session = Depends(get_db),
    teacher: User = Depends(require_role("teacher")),
) -> SessionRead:
    session = db.get(AttendanceSession, session_id)
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")

    course = db.get(CourseSection, session.course_section_id)
    if not course or course.teacher_id != teacher.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your session")

    session.status = "closed"
    session.end_time = datetime.utcnow()
    log_action(db, actor_user_id=teacher.id, action="end_session", entity_type="session", entity_id=str(session_id))
    db.commit()
    db.refresh(session)
    return SessionRead.model_validate(session)


@router.get("/courses/{course_id}/active-session", response_model=SessionRead | None)
def active_session(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SessionRead | None:
    course = db.get(CourseSection, course_id)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    if current_user.role == "teacher" and course.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your course")

    if current_user.role == "student":
        enrolled = db.scalar(
            select(Enrollment).where(and_(Enrollment.course_section_id == course_id, Enrollment.student_id == current_user.id))
        )
        if not enrolled:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enrolled in this course")

    session = db.scalar(
        select(AttendanceSession)
        .where(and_(AttendanceSession.course_section_id == course_id, AttendanceSession.status == "active"))
        .order_by(AttendanceSession.start_time.desc())
    )
    return SessionRead.model_validate(session) if session else None
