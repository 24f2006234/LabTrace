"""Generate the D1 schema files and the Worker column list."""
import json
from pathlib import Path

from sqlalchemy.dialects.sqlite import dialect
from sqlalchemy.schema import CreateIndex, CreateTable

from app.models import Base


SETUP_MIGRATION = "0003_software_setups.sql"
SETUP_TABLES = {"software_setups", "outcome_software_setups"}


def migration_sql(statements):
    sql = ";\n\n".join(statements) + ";\n"
    return "\n".join(line.rstrip() for line in sql.split("\n"))


def generate():
    tables = {}
    baseline = [
        "CREATE TABLE lt_revision (id INTEGER PRIMARY KEY CHECK(id = 1), revision INTEGER NOT NULL CHECK(revision >= 0))",
        "INSERT INTO lt_revision VALUES (1, 0)",
    ]
    software_setups = []
    for table in Base.metadata.sorted_tables:
        key, = table.primary_key.columns.keys()
        tables[table.name] = [key, *[c.name for c in table.columns if c.name != key]]
        statements = software_setups if table.name in SETUP_TABLES else baseline
        statements.append(str(CreateTable(table).compile(dialect=dialect())).strip())
        for index in sorted(table.indexes, key=lambda i: i.name):
            statements.append(str(CreateIndex(index).compile(dialect=dialect())))
    schemas = {"0001_labtrace.sql": baseline, SETUP_MIGRATION: software_setups}
    return tables, {name: migration_sql(statements) for name, statements in schemas.items()}


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "cloudflare"
    tables, schemas = generate()
    (root / "migrations").mkdir(exist_ok=True)
    for name, sql in schemas.items():
        (root / "migrations" / name).write_text(sql, encoding="utf8")
    (root / "tables.json").write_text(json.dumps(tables, indent=2) + "\n", encoding="utf8")
