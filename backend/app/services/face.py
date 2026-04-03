import base64
from dataclasses import dataclass
from io import BytesIO

import numpy as np
from PIL import Image

from app.config import get_settings

settings = get_settings()


class FaceProcessingError(ValueError):
    pass


@dataclass
class EnrollmentResult:
    embedding: list[float]
    quality_score: float
    provider: str
    diagnostics: dict


@dataclass
class VerificationResult:
    embedding: list[float]
    provider: str
    match_confidence: float
    liveness_score: float
    accepted: bool
    diagnostics: dict


class HeuristicFaceEngine:
    provider_name = "heuristic-v1"

    def enroll(self, frames: list[str]) -> EnrollmentResult:
        arrays = [self._decode_frame(frame) for frame in frames]
        quality_scores = [self._quality_score(array) for array in arrays]
        average_quality = float(np.mean(quality_scores))
        if average_quality < 0.38:
            raise FaceProcessingError("Capture quality is too low. Improve lighting and face visibility.")

        embedding = self._aggregate_embedding(arrays)
        diagnostics = {
            "frame_count": len(arrays),
            "quality_scores": [round(score, 4) for score in quality_scores],
        }
        return EnrollmentResult(
            embedding=embedding,
            quality_score=round(average_quality, 4),
            provider=self.provider_name,
            diagnostics=diagnostics,
        )

    def verify(self, frames: list[str], reference_embedding: list[float], challenge: str) -> VerificationResult:
        arrays = [self._decode_frame(frame) for frame in frames]
        live_embedding = self._aggregate_embedding(arrays)
        match_confidence = self._cosine_similarity(np.array(live_embedding), np.array(reference_embedding))
        liveness_score = self._liveness_score(arrays, challenge)
        accepted = (
            match_confidence >= settings.face_match_threshold
            and liveness_score >= settings.liveness_min_score
        )
        diagnostics = {
            "frame_count": len(arrays),
            "challenge": challenge,
            "thresholds": {
                "match": settings.face_match_threshold,
                "liveness": settings.liveness_min_score,
            },
        }
        return VerificationResult(
            embedding=live_embedding,
            provider=self.provider_name,
            match_confidence=round(match_confidence, 4),
            liveness_score=round(liveness_score, 4),
            accepted=accepted,
            diagnostics=diagnostics,
        )

    def _decode_frame(self, payload: str) -> np.ndarray:
        if "," in payload:
            _, payload = payload.split(",", maxsplit=1)
        try:
            raw = base64.b64decode(payload)
        except Exception as exc:  # noqa: BLE001
            raise FaceProcessingError("Invalid image payload") from exc
        image = Image.open(BytesIO(raw)).convert("RGB").resize((96, 96))
        return np.asarray(image, dtype=np.float32) / 255.0

    def _aggregate_embedding(self, frames: list[np.ndarray]) -> list[float]:
        embeddings = [self._frame_embedding(frame) for frame in frames]
        vector = np.mean(np.stack(embeddings), axis=0)
        norm = np.linalg.norm(vector)
        if norm == 0:
            raise FaceProcessingError("Could not extract a usable face embedding")
        return (vector / norm).astype(np.float32).tolist()

    def _frame_embedding(self, frame: np.ndarray) -> np.ndarray:
        gray = frame.mean(axis=2)
        small = np.asarray(Image.fromarray((gray * 255).astype(np.uint8)).resize((8, 8)), dtype=np.float32) / 255.0
        histograms = [
            np.histogram(frame[:, :, channel], bins=16, range=(0.0, 1.0), density=True)[0]
            for channel in range(3)
        ]
        vector = np.concatenate([small.flatten(), *histograms])
        norm = np.linalg.norm(vector)
        return vector if norm == 0 else vector / norm

    def _quality_score(self, frame: np.ndarray) -> float:
        gray = frame.mean(axis=2)
        brightness = float(gray.mean())
        contrast = float(gray.std())
        centered_brightness = 1.0 - min(1.0, abs(brightness - 0.5) / 0.5)
        contrast_score = min(1.0, contrast / 0.22)
        return round((0.45 * centered_brightness) + (0.55 * contrast_score), 4)

    def _liveness_score(self, frames: list[np.ndarray], challenge: str) -> float:
        grays = [frame.mean(axis=2) for frame in frames]
        motion = [
            float(np.mean(np.abs(grays[index + 1] - grays[index])))
            for index in range(len(grays) - 1)
        ]
        motion_score = min(1.0, (float(np.mean(motion)) if motion else 0.0) / 0.06)

        texture_values = [float(gray.std()) for gray in grays]
        texture_score = min(1.0, float(np.mean(texture_values)) / 0.18)

        challenge_score = self._challenge_score(grays, challenge)
        spoof_penalty = 0.25 if max(motion, default=0.0) < 0.01 else 0.0

        score = (0.4 * motion_score) + (0.25 * texture_score) + (0.35 * challenge_score) - spoof_penalty
        return float(max(0.0, min(1.0, score)))

    def _challenge_score(self, grays: list[np.ndarray], challenge: str) -> float:
        challenge = challenge.lower()
        if challenge == "blink":
            band = [gray[18:42, 24:72].mean() for gray in grays]
            return min(1.0, (max(band) - min(band)) / 0.05 if band else 0.0)

        if challenge in {"turn_left", "turn_right"}:
            asymmetry = []
            for gray in grays:
                left = gray[:, :48].mean()
                right = gray[:, 48:].mean()
                asymmetry.append(abs(left - right))
            return min(1.0, (max(asymmetry) - min(asymmetry)) / 0.04 if asymmetry else 0.0)

        return 0.25

    def _cosine_similarity(self, vector_a: np.ndarray, vector_b: np.ndarray) -> float:
        denom = np.linalg.norm(vector_a) * np.linalg.norm(vector_b)
        if denom == 0:
            return 0.0
        return float(np.dot(vector_a, vector_b) / denom)


class DeepFaceEngine:
    provider_name = "deepface-vggface-v1"

    def enroll(self, frames: list[str]) -> EnrollmentResult:
        from deepface import DeepFace
        
        arrays = [self._decode_to_cv2(frame) for frame in frames]
        embeddings = []
        
        for img in arrays:
            try:
                # Use VGG-Face as default, enforce_detection=True to ensure we have a face
                objs = DeepFace.represent(img, model_name="VGG-Face", enforce_detection=True, detector_backend="opencv")
                if objs:
                    embeddings.append(objs[0]["embedding"])
            except Exception:
                continue
        
        if not embeddings:
            raise FaceProcessingError("No clear face detected in the enrollment frames. Ensure good lighting and look directly at the camera.")
        
        # Average the embeddings for a more robust profile
        vector = np.mean(embeddings, axis=0)
        norm = np.linalg.norm(vector)
        final_embedding = (vector / norm).tolist() if norm > 0 else vector.tolist()

        return EnrollmentResult(
            embedding=final_embedding,
            quality_score=1.0,
            provider=self.provider_name,
            diagnostics={"frame_count": len(frames), "successful_extractions": len(embeddings)}
        )

    def verify(self, frames: list[str], reference_embedding: list[float], challenge: str) -> VerificationResult:
        from deepface import DeepFace
        
        arrays = [self._decode_to_cv2(frame) for frame in frames]
        live_embeddings = []
        
        for img in arrays:
            try:
                objs = DeepFace.represent(img, model_name="VGG-Face", enforce_detection=True, detector_backend="opencv")
                if objs:
                    live_embeddings.append(objs[0]["embedding"])
            except Exception:
                continue

        if not live_embeddings:
            raise FaceProcessingError("Authentication failed: No face detected. Please center your face in the frame.")

        # Average live embeddings
        live_vector = np.mean(live_embeddings, axis=0)
        
        # Calculate cosine similarity manually (DeepFace represent returns raw embeddings)
        ref_vector = np.array(reference_embedding)
        similarity = np.dot(live_vector, ref_vector) / (np.linalg.norm(live_vector) * np.linalg.norm(ref_vector))
        match_confidence = float(max(0.0, similarity))

        # Use heuristic liveness (requires RGB 0-1 arrays)
        heuristic = HeuristicFaceEngine()
        rgb_arrays = [cv2_to_rgb_normalized(img) for img in arrays]
        liveness_score = heuristic._liveness_score(rgb_arrays, challenge)

        accepted = (
            match_confidence >= settings.face_match_threshold
            and liveness_score >= settings.liveness_min_score
        )

        return VerificationResult(
            embedding=live_vector.tolist(),
            provider=self.provider_name,
            match_confidence=round(match_confidence, 4),
            liveness_score=round(liveness_score, 4),
            accepted=accepted,
            diagnostics={"challenge": challenge, "frames_processed": len(live_embeddings)}
        )

    def _decode_to_cv2(self, payload: str) -> np.ndarray:
        if "," in payload:
            _, payload = payload.split(",", maxsplit=1)
        raw = base64.b64decode(payload)
        img = Image.open(BytesIO(raw)).convert("RGB")
        # DeepFace/OpenCV works best with BGR or RGB numpy arrays
        return np.array(img)

def cv2_to_rgb_normalized(img: np.ndarray) -> np.ndarray:
    # Converts 0-255 RGB to 0-1 RGB for the heuristic engine
    return img.astype(np.float32) / 255.0

try:
    import deepface
    face_engine = DeepFaceEngine()
except ImportError:
    face_engine = HeuristicFaceEngine()
