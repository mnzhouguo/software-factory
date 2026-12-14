#!/usr/bin/env python3
"""Health check for the compile server."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from _common import connect_ssh, die, load_settings, run_command  # noqa: E402

CHECKS = [
    ("identity", "whoami; id; hostname; uname -a"),
    ("uptime", "uptime"),
    ("memory", "free -h 2>/dev/null || vm_stat 2>/dev/null || true"),
    ("disk", "df -h"),
    ("home", "echo HOME=$HOME; ls -la ~ | head -n 30"),
    (
        "build_tools",
        "command -v python3; command -v git; command -v repo; "
        "command -v ninja; command -v clang; command -v gcc; "
        "command -v ccache; command -v docker; true",
    ),
    (
        "load_top",
        "ps -eo pid,user,pcpu,pmem,comm --sort=-pcpu 2>/dev/null | head -n 15 || true",
    ),
]


def main() -> None:
    try:
        settings = load_settings()
    except Exception as e:
        die(str(e))

    print(
        f"=== Compile server check: {settings['user']}@{settings['host']}:{settings['port']} ==="
    )
    if settings.get("description"):
        print(f"desc: {settings['description']}")
    if settings.get("uid") is not None:
        print(f"expected uid: {settings['uid']}")
    print()

    try:
        client = connect_ssh(settings)
    except Exception as e:
        die(f"SSH connect failed: {e}")

    failed = 0
    try:
        for name, cmd in CHECKS:
            print(f"--- {name} ---")
            code, out, err = run_command(client, cmd, timeout=45)
            if out.strip():
                print(out.rstrip())
            if err.strip():
                print(err.rstrip(), file=sys.stderr)
            if code != 0:
                print(f"[exit {code}]", file=sys.stderr)
                failed += 1
            print()
    finally:
        client.close()

    if failed:
        die(f"Completed with {failed} failed section(s).", code=2)
    print("All checks finished OK.")


if __name__ == "__main__":
    main()
