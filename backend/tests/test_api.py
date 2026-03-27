import base64
import os
from io import BytesIO
from pathlib import Path

os.environ["DATABASE_URL"] = "sqlite:///./test_smartattend.db"
os.environ["FACE_MATCH_THRESHOLD"] = "0.70"
os.environ["LIVENESS_MIN_SCORE"] = "0.30"

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.database import Base, engine
from app.main import app

client = TestClient(app)


def make_frame(seed: int, shift: int = 0) -> str:
    image = Image.new("RGB", (96, 96), color=(190 + seed, 160, 150))
    draw = ImageDraw.Draw(image)
    draw.ellipse((20 + shift, 18, 40 + shift, 38), fill=(60, 60, 60))
    draw.ellipse((56 + shift, 18, 76 + shift, 38), fill=(60, 60, 60))
    draw.rectangle((28 + shift, 58, 68 + shift, 66), fill=(120, 50 + seed, 50))
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def make_sequence(seed: int) -> list[str]:
    return [make_frame(seed, shift=offset) for offset in (0, 2, 4, 6)]


def setup_module() -> None:
    db_path = Path("test_smartattend.db")
    if db_path.exists():
        db_path.unlink()
    Base.metadata.create_all(bind=engine)


def auth_headers(email: str, password: str) -> dict[str, str]:
    login = client.post("/auth/login", json={"email": email, "password": password})
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_teacher_student_attendance_flow() -> None:
    teacher = client.post(
        "/auth/register",
        json={"name": "Asha", "email": "teacher@example.com", "password": "password123", "role": "teacher"},
    )
    assert teacher.status_code == 201

    student = client.post(
        "/auth/register",
        json={"name": "Ravi", "email": "student@example.com", "password": "password123", "role": "student"},
    )
    assert student.status_code == 201

    teacher_headers = auth_headers("teacher@example.com", "password123")
    student_headers = auth_headers("student@example.com", "password123")

    created_course = client.post(
        "/courses",
        json={"name": "Physics Lab", "subject_code": "PHY101"},
        headers=teacher_headers,
    )
    assert created_course.status_code == 201
    course = created_course.json()

    joined = client.post(
        f"/courses/{course['id']}/join",
        json={"join_code": course["join_code"]},
        headers=student_headers,
    )
    assert joined.status_code == 200

    enrolled = client.post(
        "/face/enroll",
        json={"frames": make_sequence(4)},
        headers=student_headers,
    )
    assert enrolled.status_code == 201
    assert enrolled.json()["enrolled"] is True

    session = client.post("/sessions", json={"course_section_id": course["id"]}, headers=teacher_headers)
    assert session.status_code == 201
    session_id = session.json()["id"]

    checked_in = client.post(
        "/attendance/check-in",
        json={"session_id": session_id, "challenge": "turn_left", "frames": make_sequence(4), "source": "webcam"},
        headers=student_headers,
    )
    assert checked_in.status_code == 201

    report = client.get(f"/attendance/courses/{course['id']}", headers=teacher_headers)
    assert report.status_code == 200
    assert len(report.json()) == 1


def test_duplicate_attendance_is_blocked() -> None:
    teacher_headers = auth_headers("teacher@example.com", "password123")
    student_headers = auth_headers("student@example.com", "password123")

    courses = client.get("/courses", headers=teacher_headers)
    course_id = courses.json()[0]["id"]
    active = client.get(f"/courses/{course_id}/active-session", headers=teacher_headers)
    session_id = active.json()["id"]

    duplicate = client.post(
        "/attendance/check-in",
        json={"session_id": session_id, "challenge": "turn_left", "frames": make_sequence(4), "source": "webcam"},
        headers=student_headers,
    )
    assert duplicate.status_code == 409
