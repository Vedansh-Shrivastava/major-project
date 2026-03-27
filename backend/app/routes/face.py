from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_role
from app.models import FaceProfile, User
from app.schemas import FaceEnrollRequest, FaceStatusResponse
from app.services.audit import log_action
from app.services.face import FaceProcessingError, face_engine

router = APIRouter(prefix="/face", tags=["face"])


@router.post("/enroll", response_model=FaceStatusResponse, status_code=status.HTTP_201_CREATED)
def enroll_face(
    payload: FaceEnrollRequest,
    db: Session = Depends(get_db),
    student: User = Depends(require_role("student")),
) -> FaceStatusResponse:
    try:
        result = face_engine.enroll(payload.frames)
    except FaceProcessingError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    profile = db.scalar(select(FaceProfile).where(FaceProfile.user_id == student.id))
    if not profile:
        profile = FaceProfile(
            user_id=student.id,
            embedding_vector=result.embedding,
            enrollment_status="ready",
            quality_score=result.quality_score,
            provider=result.provider,
        )
        db.add(profile)
    else:
        profile.embedding_vector = result.embedding
        profile.enrollment_status = "ready"
        profile.quality_score = result.quality_score
        profile.provider = result.provider

    log_action(
        db,
        actor_user_id=student.id,
        action="enroll_face",
        entity_type="face_profile",
        entity_id=str(student.id),
        metadata=result.diagnostics,
    )
    db.commit()
    db.refresh(profile)

    return FaceStatusResponse(
        enrolled=True,
        enrollment_status=profile.enrollment_status,
        quality_score=profile.quality_score,
        provider=profile.provider,
        updated_at=profile.updated_at,
    )


@router.get("/status", response_model=FaceStatusResponse)
def face_status(
    db: Session = Depends(get_db),
    student: User = Depends(require_role("student")),
) -> FaceStatusResponse:
    profile = db.scalar(select(FaceProfile).where(FaceProfile.user_id == student.id))
    if not profile:
        return FaceStatusResponse(enrolled=False, enrollment_status="missing")

    return FaceStatusResponse(
        enrolled=True,
        enrollment_status=profile.enrollment_status,
        quality_score=profile.quality_score,
        provider=profile.provider,
        updated_at=profile.updated_at,
    )
