from contextlib import asynccontextmanager

from fastapi import FastAPI

from app import models  # noqa: F401  (ensures models are registered)
from app.database import Base, engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create all tables on startup (SQLite file: restaurant.db)
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="Restaurant Ordering API", version="0.1.0", lifespan=lifespan)


@app.get("/")
def root():
    return {"message": "Restaurant Ordering API is running"}


@app.get("/health")
def health():
    return {"status": "ok"}
