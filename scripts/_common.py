"""Shared helpers for loading config and opening SSH connections."""

from __future__ import annotations

import sys
from pathlib import Path

import paramiko
import yaml
from dotenv import load_dotenv
import os

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "config" / "server.yaml"
ENV_PATH = ROOT / ".env"


def load_settings() -> dict:
    load_dotenv(ENV_PATH)
    if not CONFIG_PATH.exists():
        raise FileNotFoundError(f"missing config: {CONFIG_PATH}")

    with CONFIG_PATH.open(encoding="utf-8") as f:
        cfg = yaml.safe_load(f) or {}

    password = os.getenv("SSH_PASSWORD", "").strip()
    if not password:
        raise RuntimeError(
            "SSH_PASSWORD is empty. Copy .env.example to .env and set SSH_PASSWORD."
        )

    required = ("host", "port", "user")
    missing = [k for k in required if not cfg.get(k)]
    if missing:
        raise RuntimeError(f"config/server.yaml missing keys: {', '.join(missing)}")

    return {
        "host": str(cfg["host"]),
        "port": int(cfg["port"]),
        "user": str(cfg["user"]),
        "uid": cfg.get("uid"),
        "password": password,
        "description": cfg.get("description", ""),
    }


def connect_ssh(settings: dict | None = None) -> paramiko.SSHClient:
    s = settings or load_settings()
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        hostname=s["host"],
        port=s["port"],
        username=s["user"],
        password=s["password"],
        timeout=20,
        allow_agent=False,
        look_for_keys=False,
    )
    return client


def run_command(client: paramiko.SSHClient, command: str, timeout: int = 60) -> tuple[int, str, str]:
    stdin, stdout, stderr = client.exec_command(command, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    code = stdout.channel.recv_exit_status()
    return code, out, err


def die(msg: str, code: int = 1) -> None:
    print(msg, file=sys.stderr)
    raise SystemExit(code)
