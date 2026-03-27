from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import Base, engine
from app.routes.attendance import router as attendance_router
from app.routes.auth import router as auth_router
from app.routes.courses import router as courses_router
from app.routes.face import router as face_router
from app.routes.sessions import router as sessions_router

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.api_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(courses_router)
app.include_router(face_router)
app.include_router(sessions_router)
app.include_router(attendance_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
