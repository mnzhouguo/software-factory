#!/usr/bin/env python3
"""Run a single remote command on the compile server."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from _common import connect_ssh, die, load_settings, run_command  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Run one remote SSH command")
    parser.add_argument("command", help="Shell command to execute on the server")
    parser.add_argument(
        "--timeout",
        type=int,
        default=120,
        help="Command timeout in seconds (default: 120)",
    )
    args = parser.parse_args()

    try:
        settings = load_settings()
    except Exception as e:
        die(str(e))

    try:
        client = connect_ssh(settings)
    except Exception as e:
        die(f"SSH connect failed: {e}")

    try:
        code, out, err = run_command(client, args.command, timeout=args.timeout)
    finally:
        client.close()

    if out:
        sys.stdout.write(out)
        if not out.endswith("\n"):
            sys.stdout.write("\n")
    if err:
        sys.stderr.write(err)
        if not err.endswith("\n"):
            sys.stderr.write("\n")

    raise SystemExit(code)


if __name__ == "__main__":
    main()
