from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import config, models  # noqa: F401  (ensures models are registered)
from app.database import Base, engine
from app.routers import auth, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    if config.SECRET_KEY == config.DEFAULT_SECRET_KEY:
        print("WARNING: using the default SECRET_KEY. Set the SECRET_KEY "
              "environment variable before deploying.", flush=True)
    # Create all tables on startup (SQLite file: restaurant.db)
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="Restaurant Ordering API", version="0.2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router)


@app.get("/")
def root():
    return {"message": "Restaurant Ordering API is running"}


@app.get("/health")
def health():
    return {"status": "ok"}
