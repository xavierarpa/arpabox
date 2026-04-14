"""Health check endpoint."""

from importlib.metadata import version, PackageNotFoundError

from fastapi import APIRouter

router = APIRouter()

try:
    _VERSION = version("cockpit-backend")
except PackageNotFoundError:
    _VERSION = "dev"


@router.get("/health")
async def health() -> dict:
    return {"status": "ok", "version": _VERSION}
