"""Limits for numbers that go straight into the database.

SQLite stores integers in 64 bits, so it cannot take a value above
9223372036854775807. Python ints have no limit, so without a check a request
like GET /menu/9223372036854775808 crashes when the value is sent to SQLite
(OverflowError -> HTTP 500).

Every database ID the API accepts (in the URL, the query string or a request
body) uses one of the types below, so a value out of range, zero or negative is
refused with a normal 422 before the database is asked. IDs start at 1, so 0 and
negative numbers can never match anything anyway.
"""
from typing import Annotated

from fastapi import Path, Query
from pydantic import Field

DB_INT_MAX = 2**63 - 1  # 9223372036854775807, the largest SQLite INTEGER

# A database ID in the URL, e.g. /menu/{item_id}
IdPath = Annotated[int, Path(ge=1, le=DB_INT_MAX, description="A positive ID")]

# A database ID in a request body
DbId = Annotated[int, Field(ge=1, le=DB_INT_MAX)]

# An optional database ID in the query string (a filter)
OptionalIdQuery = Annotated[
    int | None, Query(ge=1, le=DB_INT_MAX, description="A positive ID")
]

# Pagination offset: also goes into the SQL query, so it needs the same limit
OffsetQuery = Annotated[int, Query(ge=0, le=DB_INT_MAX)]
