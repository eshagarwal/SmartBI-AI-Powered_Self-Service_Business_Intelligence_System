"""Test the database image against data/olist.sqlite.

Run: python3 db/test_image.py [image]
It uses throwaway containers, one volume and random passwords, and removes them at the end.
"""

import json
import os
import re
import secrets
import shutil
import sqlite3
import subprocess
import sys
import time
from pathlib import Path

IMAGE = sys.argv[1] if len(sys.argv) > 1 else "localhost/smartbi-olist-db:1.0"
PODMAN = shutil.which("podman") or "/opt/podman/bin/podman"
SOURCE = Path(__file__).resolve().parent.parent / "data" / "olist.sqlite"
NAME = f"smartbi-db-test-{secrets.token_hex(4)}"
ENV = os.environ | {
    "POSTGRES_PASSWORD": secrets.token_urlsafe(24),
    "SMARTBI_READER_PASSWORD": secrets.token_urlsafe(24),
}
failures = []


def check(label, passed, detail=""):
    print(f"{'PASS' if passed else 'FAIL'}  {label}{f'  ({detail})' if detail else ''}", flush=True)
    if not passed:
        failures.append(label)


def podman(*args, env=ENV, **kwargs):
    return subprocess.run([PODMAN, *args], env=env, capture_output=True, text=True, **kwargs)


def psql_command(statements, reader=False, database="olist", password=None):
    """Connect to the container's own address, where a password is required even inside it."""
    role = "smartbi_reader" if reader else "postgres"
    variable = "SMARTBI_READER_PASSWORD" if reader else "POSTGRES_PASSWORD"
    env = ENV | {"PGPASSWORD": password or ENV[variable]}
    script = 'exec psql -h "$(hostname -i | cut -d" " -f1)" -v ON_ERROR_STOP=1 -XqAt "$@"'
    command = ["exec", "-e", "PGPASSWORD", NAME, "bash", "-c", script, "psql"]
    command += ["-U", role, "-d", database]
    for statement in statements:
        command += ["-c", statement]
    return command, env


def psql(*statements, **kwargs):
    command, env = psql_command(statements, **kwargs)
    return podman(*command, env=env)


def value(statement):
    result = psql(statement)
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()


def start(*options):
    """Start the container and return the seconds until it accepts network connections."""
    began = time.monotonic()
    result = podman("run", "-d", "--name", NAME, "--shm-size=256m", "-p", "127.0.0.1::5432",
                    "-v", f"{NAME}:/var/lib/postgresql/data", *options, IMAGE)
    if result.returncode:
        raise RuntimeError(result.stderr)
    while time.monotonic() - began < 300:
        # The temporary server that runs the load does not listen on the network.
        if podman("exec", NAME, "pg_isready", "-q", "-h", "127.0.0.1").returncode == 0:
            return time.monotonic() - began
        if podman("inspect", "-f", "{{.State.Running}}", NAME).stdout.strip() != "true":
            break
        time.sleep(0.5)
    raise RuntimeError("the database did not start:\n" + podman("logs", "--tail", "20", NAME).stderr)


UNESCAPE = {"n": "\n", "r": "\r", "t": "\t", "b": "\b", "f": "\f", "v": "\v", "\\": "\\"}


def from_postgres(field, kind):
    if field == "\\N":
        return None
    if kind == "double precision":
        return repr(float(field))
    return re.sub(r"\\(.)", lambda m: UNESCAPE[m[1]], field) if "\\" in field else field


def from_sqlite(field, kind):
    if field is None:
        return None
    if kind == "numeric":
        return f"{field:.2f}"
    if kind == "integer":
        return str(int(field))
    return str(field)


def compare_table(source, table):
    """Compare every value of every row, in any order, and the NULL count of each column."""
    columns = json.loads(value(
        "SELECT json_agg(json_build_array(column_name, data_type) ORDER BY ordinal_position) "
        f"FROM information_schema.columns WHERE table_name = '{table}' AND table_schema = 'public'"))
    names = [name for name, _ in columns]
    kinds = [kind for _, kind in columns]
    original = [row[1] for row in source.execute(f"PRAGMA table_info({table})")]
    check(f"{table}: same column names", names == original)

    def summarise(rows):
        count = total = non_ascii = 0
        nulls = [0] * len(names)
        for row in rows:
            count += 1
            total += hash(row)
            if None in row:
                nulls = [n + (field is None) for n, field in zip(nulls, row)]
            non_ascii += any(field is not None and not field.isascii() for field in row)
        return count, total, nulls, non_ascii

    expected = summarise(
        tuple(map(from_sqlite, row, kinds)) for row in source.execute(f"SELECT * FROM {table}"))
    command, env = psql_command([f"COPY {table} TO STDOUT"])
    with subprocess.Popen([PODMAN, *command], env=env, stdout=subprocess.PIPE,
                          encoding="utf-8") as process:
        actual = summarise(
            tuple(map(from_postgres, line[:-1].split("\t"), kinds)) for line in process.stdout)
    check(f"{table}: row count", actual[0] == expected[0], f"{actual[0]} rows")
    check(f"{table}: NULL count per column", actual[2] == expected[2], f"{sum(actual[2])} NULLs")
    check(f"{table}: every value equal", actual[1] == expected[1],
          f"{actual[3]} rows with non-ASCII text")

    for name, kind in columns:
        if kind.startswith(("timestamp", "date")):
            query = f"SELECT min({name}) || '|' || max({name}) FROM {table}"
            found = value(query)
            check(f"{table}.{name}: min and max", found == source.execute(query).fetchone()[0], found)


def test_data():
    source = sqlite3.connect(f"{SOURCE.as_uri()}?mode=ro", uri=True)
    tables = [t for (t,) in source.execute("SELECT name FROM sqlite_master WHERE type='table'")]
    loaded = value("SELECT string_agg(tablename, ',') FROM pg_tables WHERE schemaname='public'")
    check("same tables", sorted(loaded.split(",")) == sorted(tables), f"{len(tables)} tables")
    for table in sorted(tables):
        compare_table(source, table)
    for table, column in (("order_payments", "payment_value"), ("order_items", "price")):
        query = f"SELECT sum({column}) FROM {table}"
        found = value(query)
        check(f"sum({column})", found == f"{source.execute(query).fetchone()[0]:.2f}", found)


def test_reader():
    result = psql("SELECT count(*) FROM orders", reader=True)
    check("reader: SELECT works", result.stdout.strip() == "99441")
    result = psql("SHOW default_transaction_read_only", "SHOW statement_timeout", reader=True)
    check("reader: read-only and 15s timeout by default", result.stdout.split() == ["on", "15s"])
    check("reader: wrong password refused",
          "authentication failed" in psql("SELECT 1", reader=True, password="wrong").stderr)
    check("reader: no access to the postgres database",
          "permission denied" in psql("SELECT 1", reader=True, database="postgres").stderr)

    attempts = {
        "INSERT": "INSERT INTO sellers VALUES ('x', 1, 'x', 'SP')",
        "UPDATE": "UPDATE orders SET order_status = 'x'",
        "DELETE": "DELETE FROM order_payments",
        "TRUNCATE": "TRUNCATE geolocation",
        "DROP TABLE": "DROP TABLE geolocation",
        "CREATE TABLE": "CREATE TABLE x (a int)",
        "CREATE TEMP TABLE": "CREATE TEMP TABLE x (a int)",
        "CREATE SCHEMA": "CREATE SCHEMA x",
        "COPY TO PROGRAM": "COPY orders TO PROGRAM 'cat > /tmp/x'",
        "COPY TO file": "COPY orders TO '/tmp/x'",
        "large object": "SELECT lo_from_bytea(0, 'x')",
        "read a server file": "SELECT pg_read_file('/etc/passwd')",
        "SET ROLE postgres": "SET ROLE postgres",
    }
    refused = ("permission denied", "must be owner", "read-only transaction")
    for label, statement in attempts.items():
        plain = psql(statement, reader=True)
        # With read-only mode off, only missing privileges can stop the statement.
        unlocked = psql("SET default_transaction_read_only = off", statement, reader=True)
        check(f"reader: {label} refused, also with read-only mode off",
              plain.returncode != 0 and any(text in plain.stderr for text in refused)
              and unlocked.returncode != 0 and any(text in unlocked.stderr for text in refused[:2]),
              unlocked.stderr.strip().splitlines()[0] if unlocked.stderr else "no error")
    result = psql("SELECT pg_sleep(20)", reader=True)
    check("reader: slow query cancelled", "statement timeout" in result.stderr)


def main():
    # A failed start must not create a usable volume or hide the reason.
    no_password = {k: v for k, v in ENV.items() if k != "SMARTBI_READER_PASSWORD"}
    result = podman("run", "--rm", "-e", "POSTGRES_PASSWORD", IMAGE, env=no_password)
    check("start without SMARTBI_READER_PASSWORD fails clearly",
          result.returncode != 0 and "set SMARTBI_READER_PASSWORD" in result.stderr)

    secrets_options = ("-e", "POSTGRES_PASSWORD", "-e", "SMARTBI_READER_PASSWORD")
    podman("volume", "create", NAME, check=True)
    try:
        seconds = start(*secrets_options)
        check("first start", True, f"ready after {seconds:.1f} s")
        logs = podman("logs", NAME)
        check("passwords are not in the log",
              not any(ENV[key] in logs.stdout + logs.stderr
                      for key in ("POSTGRES_PASSWORD", "SMARTBI_READER_PASSWORD")))
        print("      database size:", value("SELECT pg_size_pretty(pg_database_size('olist'))"))
        test_data()
        test_reader()

        podman("stop", NAME, check=True)
        podman("rm", NAME, check=True)
        seconds = start()
        counts = [value(f"SELECT count(*) FROM {t}") for t in ("orders", "geolocation", "sellers")]
        check("new container on the same volume keeps the data",
              counts == ["99441", "1000163", "3095"], f"ready after {seconds:.1f} s")
        check("reader can still log in", psql("SELECT 1", reader=True).stdout.strip() == "1")

        # Remove the marker to imitate a first start that was interrupted.
        podman("exec", NAME, "rm", "/var/lib/postgresql/data/olist_loaded", check=True)
        podman("stop", NAME, check=True)
        podman("rm", NAME, check=True)
        result = podman("run", "--rm", *secrets_options,
                        "-v", f"{NAME}:/var/lib/postgresql/data", IMAGE)
        check("incomplete volume is refused",
              result.returncode != 0 and "incomplete" in result.stderr)
    finally:
        podman("rm", "-f", "-v", NAME)
        podman("volume", "rm", NAME)
    print(f"\n{len(failures)} failed" if failures else "\nAll checks passed")
    sys.exit(bool(failures))


if __name__ == "__main__":
    main()
