"""DatabaseConnection (Section 6.2): the only class that touches a database driver.

Repositories call connect() / fetch_all() / close(); they never import psycopg.
"""
from abc import ABC, abstractmethod
from contextlib import contextmanager
from typing import Iterator


class DatabaseConnection(ABC):
    @abstractmethod
    def connect(self) -> "DatabaseConnection": ...

    @abstractmethod
    def close(self) -> None: ...

    @abstractmethod
    def fetch_all(self, sql: str, params: tuple = ()) -> list[dict]:
        """Run a SELECT (placeholders are %s) and return one dict per row."""


@contextmanager
def opened(connection: DatabaseConnection) -> Iterator[DatabaseConnection]:
    """Connect, and always close, even if the query fails."""
    try:
        yield connection.connect()
    finally:
        connection.close()


class PsycopgConnection(DatabaseConnection):
    """Real PostgreSQL connection (pip install -r requirements.txt)."""

    def __init__(self, dsn: str):
        self._dsn = dsn
        self._conn = None

    def connect(self) -> "PsycopgConnection":
        import psycopg  # imported here so tests and JSON mode need no driver
        self._conn = psycopg.connect(self._dsn)
        return self

    def close(self) -> None:
        if self._conn is not None:
            self._conn.close()
            self._conn = None

    def fetch_all(self, sql: str, params: tuple = ()) -> list[dict]:
        from psycopg.rows import dict_row
        with self._conn.cursor(row_factory=dict_row) as cursor:
            cursor.execute(sql, params)
            return cursor.fetchall()
