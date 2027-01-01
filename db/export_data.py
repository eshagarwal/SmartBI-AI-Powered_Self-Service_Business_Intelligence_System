"""Export data/olist.sqlite to compressed files that PostgreSQL's COPY reads (text format).

Run from anywhere: python3 db/export_data.py
"""

import gzip
import sqlite3
from pathlib import Path

DB_DIR = Path(__file__).resolve().parent
SOURCE = DB_DIR.parent / "data" / "olist.sqlite"
OUTPUT = DB_DIR / "build"

# SQLite stores these whole numbers as 40.0. Their PostgreSQL columns are integer.
WHOLE_NUMBERS = {
    "declared_product_catalog_size",
    "product_name_lenght",
    "product_description_lenght",
    "product_photos_qty",
    "product_weight_g",
    "product_length_cm",
    "product_height_cm",
    "product_width_cm",
}
ESCAPES = str.maketrans({"\\": "\\\\", "\t": "\\t", "\n": "\\n", "\r": "\\r"})


def encode(value, whole):
    """Write one value for COPY. NULL becomes \\N; an empty string stays empty."""
    if value is None:
        return "\\N"
    if isinstance(value, str):
        return value.translate(ESCAPES)
    if whole:
        if value != int(value):
            raise ValueError(f"expected a whole number, found {value}")
        return str(int(value))
    return repr(value)


def main():
    if not SOURCE.is_file() or SOURCE.stat().st_size < 1_000_000:
        raise SystemExit(f"{SOURCE} is missing or only a Git LFS pointer: run 'git lfs pull'")
    OUTPUT.mkdir(exist_ok=True)
    connection = sqlite3.connect(f"{SOURCE.as_uri()}?mode=ro", uri=True)
    tables = [
        name
        for (name,) in connection.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table' "
            "AND name NOT LIKE 'sqlite_%' ORDER BY name"
        )
    ]
    manifest = []
    for table in tables:
        cursor = connection.execute(f'SELECT * FROM "{table}"')
        columns = [column[0] for column in cursor.description]
        whole = [column in WHOLE_NUMBERS for column in columns]
        rows = 0
        # A fixed name and time make the output identical from run to run.
        with (
            open(OUTPUT / f"{table}.copy.gz", "wb") as raw,
            gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as out,
        ):
            for row in cursor:
                line = "\t".join(map(encode, row, whole)) + "\n"
                out.write(line.encode("utf-8"))
                rows += 1
        manifest.append(f"{table}\t{rows}\t{','.join(columns)}\n")
        print(f"{table}: {rows} rows")
    (OUTPUT / "manifest.tsv").write_text("".join(manifest), encoding="utf-8")


if __name__ == "__main__":
    main()
