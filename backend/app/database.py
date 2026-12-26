from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


def make_engine(url: str, **options):
    if url.startswith(("postgresql://", "postgres://", "postgresql+psycopg://")):
        from sqlalchemy.pool import NullPool

        # Use the provider's pooled endpoint across serverless instances.
        dsn = "postgresql+psycopg://" + url.split("://", 1)[1]
        return create_engine(dsn, **{"poolclass": NullPool, **options}, connect_args={"prepare_threshold": None})
    engine = create_engine(url, connect_args={"check_same_thread": False} if url.startswith("sqlite") else {}, **options)
    if url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def foreign_keys(connection, _):
            connection.execute("PRAGMA foreign_keys = ON")
    return engine


engine = make_engine(settings().database_url)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    from .d1 import d1_session

    with (d1_session() if settings().d1_worker_url else SessionLocal()) as db:
        yield db
