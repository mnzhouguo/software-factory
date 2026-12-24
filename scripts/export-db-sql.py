#!/usr/bin/env python3
"""Export / import the oh_factory MySQL database using settings from config/database.yaml.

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

import yaml

ROOT = Path(__file__).resolve().parent.parent
SQL_DIR = ROOT / "server" / "sql"
DEFAULT_DUMP = SQL_DIR / "oh_factory-data.sql"
DATABASE_CONFIG = ROOT / "config" / "database.yaml"


def load_database():
    if not DATABASE_CONFIG.exists():
        raise FileNotFoundError(f"missing database config: {DATABASE_CONFIG}")
    with DATABASE_CONFIG.open(encoding="utf-8") as fh:
        cfg = yaml.safe_load(fh) or {}
    required = ("host", "port", "user", "database")
    missing = [key for key in required if cfg.get(key) in (None, "")]
    if missing:
        raise RuntimeError(f"config/database.yaml missing keys: {', '.join(missing)}")
    return {
        "host": str(cfg["host"]),
        "port": str(cfg["port"]),
        "user": str(cfg["user"]),
        "password": "" if cfg.get("password") is None else str(cfg["password"]),
        "database": str(cfg["database"]),
    }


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
    if cfg.get("password"):
        env["MYSQL_PWD"] = cfg["password"]
    return env


def base_args(cfg, exe):
    return [
        exe,
        "-h", cfg["host"],
        "-P", cfg["port"],
        "-u", cfg["user"],
    ]


def main():
    parser = argparse.ArgumentParser(description="Export or import oh_factory SQL dump")
    parser.add_argument("--import", dest="import_file", nargs="?", const=str(DEFAULT_DUMP),
                        help="Import a SQL file (default: server/sql/oh_factory-data.sql)")
    parser.add_argument("--output", default=str(DEFAULT_DUMP),
                        help="Output path for export (default: server/sql/oh_factory-data.sql)")
    args = parser.parse_args()

    cfg = load_database()
    database = cfg["database"]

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
