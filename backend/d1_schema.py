"""Generate the baseline for an empty D1 database and the Worker column list."""
import json
from pathlib import Path

from sqlalchemy.dialects.sqlite import dialect
from sqlalchemy.schema import CreateIndex, CreateTable

from app.models import Base


def generate():
    tables = {}
    statements = [
        "CREATE TABLE lt_revision (id INTEGER PRIMARY KEY CHECK(id = 1), revision INTEGER NOT NULL CHECK(revision >= 0))",
        "INSERT INTO lt_revision VALUES (1, 0)",
    ]
    for table in Base.metadata.sorted_tables:
        key, = table.primary_key.columns.keys()
        tables[table.name] = [key, *[c.name for c in table.columns if c.name != key]]
        statements.append(str(CreateTable(table).compile(dialect=dialect())).strip())
        for index in sorted(table.indexes, key=lambda i: i.name):
            statements.append(str(CreateIndex(index).compile(dialect=dialect())))
    sql = ";\n\n".join(statements) + ";\n"
    return tables, "\n".join(line.rstrip() for line in sql.split("\n"))


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "cloudflare"
    tables, sql = generate()
    (root / "migrations").mkdir(exist_ok=True)
    (root / "migrations/0001_labtrace.sql").write_text(sql, encoding="utf8")
    (root / "tables.json").write_text(json.dumps(tables, indent=2) + "\n", encoding="utf8")
