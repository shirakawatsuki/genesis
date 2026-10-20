from fastapi import HTTPException


def fail(status: int, detail: str) -> HTTPException:
    """Ошибка в формате FastAPI {"detail": "..."} — фронтенд показывает detail как есть."""
    return HTTPException(status_code=status, detail=detail)
