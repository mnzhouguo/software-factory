#!/usr/bin/env python3
"""Export / import the oh_factory MySQL database using settings from .env.

Usage:
  python scripts/export-db-sql.py                 # dump -> server/sql/oh_factory-data.sql
  python scripts/export-db-sql.py --import        # import server/sql/oh_factory-data.sql
  python scripts/export-db-sql.py --import server/sql/file-data.sql
"""

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SQL_DIR = ROOT / "server" / "sql"
DEFAULT_DUMP = SQL_DIR / "oh_factory-data.sql"


def load_env():
    env = {}
    path = ROOT / ".env"
    if not path.exists():
        return env
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def find_bin(name):
    found = shutil.which(name)
    if found:
        return found
    candidates = [
        Path(r"C:\Program Files\MariaDB 13.0\bin") / (name + ".exe"),
        Path(r"C:\Program Files\MySQL\MySQL Server 8.0\bin") / (name + ".exe"),
    ]
    for candidate in candidates:
        if candidate.exists():
            return str(candidate)
    raise FileNotFoundError(f"{name} not found in PATH or known MariaDB/MySQL locations")


def client_env(cfg):
    env = os.environ.copy()
    if cfg.get("MYSQL_PASSWORD"):
        env["MYSQL_PWD"] = cfg["MYSQL_PASSWORD"]
    return env


def base_args(cfg, exe):
    return [
        exe,
        "-h", cfg.get("MYSQL_HOST", "127.0.0.1"),
        "-P", cfg.get("MYSQL_PORT", "3307"),
        "-u", cfg.get("MYSQL_USER", "root"),
    ]


def main():
    parser = argparse.ArgumentParser(description="Export or import oh_factory SQL dump")
    parser.add_argument("--import", dest="import_file", nargs="?", const=str(DEFAULT_DUMP),
                        help="Import a SQL file (default: server/sql/oh_factory-data.sql)")
    parser.add_argument("--output", default=str(DEFAULT_DUMP),
                        help="Output path for export (default: server/sql/oh_factory-data.sql)")
    args = parser.parse_args()

    cfg = load_env()
    database = cfg.get("MYSQL_DATABASE", "oh_factory")

    if args.import_file:
        exe = find_bin("mysql")
        cmd = base_args(cfg, exe) + [database]
        sql_path = Path(args.import_file)
        if not sql_path.is_absolute():
            sql_path = ROOT / sql_path
        print("Importing", sql_path, "->", database)
        with sql_path.open("rb") as fh:
            subprocess.run(cmd, stdin=fh, env=client_env(cfg), check=True)
    else:
        exe = find_bin("mysqldump")
        cmd = base_args(cfg, exe) + [
            "--single-transaction",
            "--routines",
            "--triggers",
            "--databases",
            "--default-character-set=utf8mb4",
            database,
        ]
        out_path = Path(args.output)
        if not out_path.is_absolute():
            out_path = ROOT / out_path
        out_path.parent.mkdir(parents=True, exist_ok=True)
        print("Dumping", database, "->", out_path)
        with out_path.open("wb") as fh:
            subprocess.run(cmd, stdout=fh, stderr=subprocess.PIPE, env=client_env(cfg), check=True)
        print(f"Done: {out_path.stat().st_size} bytes")


if __name__ == "__main__":
    try:
        main()
    except (FileNotFoundError, subprocess.CalledProcessError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        sys.exit(1)
