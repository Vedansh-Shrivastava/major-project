from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_role
from app.models import AttendanceSession, CourseSection, Enrollment, User
from app.schemas import CourseCreate, CourseDetail, CourseJoinRequest, CourseSummary, StudentSummary
from app.services.audit import log_action
from app.utils import generate_join_code

router = APIRouter(prefix="/courses", tags=["courses"])


def _course_summary(db: Session, course: CourseSection) -> CourseSummary:
    roster_count = db.scalar(select(func.count()).select_from(Enrollment).where(Enrollment.course_section_id == course.id)) or 0
    active_session = db.scalar(
        select(AttendanceSession)
        .where(and_(AttendanceSession.course_section_id == course.id, AttendanceSession.status == "active"))
        .order_by(AttendanceSession.start_time.desc())
    )
    return CourseSummary(
        id=course.id,
        name=course.name,
        subject_code=course.subject_code,
        join_code=course.join_code,
        teacher_id=course.teacher_id,
        status=course.status,
        roster_count=roster_count,
        active_session=active_session,
    )


@router.post("", response_model=CourseSummary, status_code=status.HTTP_201_CREATED)
def create_course(
    payload: CourseCreate,
    db: Session = Depends(get_db),
    teacher: User = Depends(require_role("teacher")),
) -> CourseSummary:
    join_code = generate_join_code()
    while db.scalar(select(CourseSection).where(CourseSection.join_code == join_code)):
        join_code = generate_join_code()

    course = CourseSection(
        teacher_id=teacher.id,
        name=payload.name.strip(),
        subject_code=payload.subject_code.strip().upper(),
        join_code=join_code,
        status="active",
    )
    db.add(course)
    log_action(db, actor_user_id=teacher.id, action="create_course", entity_type="course", entity_id=join_code)
    db.commit()
    db.refresh(course)
    return _course_summary(db, course)


@router.get("", response_model=list[CourseSummary])
def list_courses(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> list[CourseSummary]:
    if current_user.role == "teacher":
        courses = db.scalars(
            select(CourseSection).where(CourseSection.teacher_id == current_user.id).order_by(CourseSection.created_at.desc())
        ).all()
    else:
        courses = db.scalars(
            select(CourseSection)
            .join(Enrollment, Enrollment.course_section_id == CourseSection.id)
            .where(Enrollment.student_id == current_user.id)
            .order_by(CourseSection.created_at.desc())
        ).all()
    return [_course_summary(db, course) for course in courses]


@router.post("/join", response_model=CourseSummary)
def join_course_by_code(
    payload: CourseJoinRequest,
    db: Session = Depends(get_db),
    student: User = Depends(require_role("student")),
) -> CourseSummary:
    course = db.scalar(select(CourseSection).where(CourseSection.join_code == payload.join_code))
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Join code is invalid")

    existing = db.scalar(
        select(Enrollment).where(and_(Enrollment.course_section_id == course.id, Enrollment.student_id == student.id))
    )
    if existing:
        return _course_summary(db, course)

    enrollment = Enrollment(course_section_id=course.id, student_id=student.id)
    db.add(enrollment)
    log_action(db, actor_user_id=student.id, action="join_course", entity_type="course", entity_id=str(course.id))
    db.commit()
    return _course_summary(db, course)


@router.get("/{course_id}", response_model=CourseDetail)
def get_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CourseDetail:
    course = db.get(CourseSection, course_id)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    if current_user.role == "teacher" and course.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your course")

    if current_user.role == "student":
        enrolled = db.scalar(
            select(Enrollment).where(
                and_(Enrollment.course_section_id == course_id, Enrollment.student_id == current_user.id)
            )
        )
        if not enrolled:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enrolled in this course")

    students = db.execute(
        select(User.id, User.name, User.email)
        .join(Enrollment, Enrollment.student_id == User.id)
        .where(Enrollment.course_section_id == course_id)
        .order_by(User.name.asc())
    ).all()

    summary = _course_summary(db, course)
    return CourseDetail(
        **summary.model_dump(),
        students=[StudentSummary(id=row.id, name=row.name, email=row.email) for row in students],
    )


@router.post("/{course_id}/join", response_model=CourseSummary)
def join_course(
    course_id: int,
    payload: CourseJoinRequest,
    db: Session = Depends(get_db),
    student: User = Depends(require_role("student")),
) -> CourseSummary:
    course = db.get(CourseSection, course_id)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")
    if course.join_code != payload.join_code:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Join code is invalid")

    existing = db.scalar(
        select(Enrollment).where(and_(Enrollment.course_section_id == course_id, Enrollment.student_id == student.id))
    )
    if existing:
        return _course_summary(db, course)

    enrollment = Enrollment(course_section_id=course_id, student_id=student.id)
    db.add(enrollment)
    log_action(db, actor_user_id=student.id, action="join_course", entity_type="course", entity_id=str(course_id))
    db.commit()
    return _course_summary(db, course)
