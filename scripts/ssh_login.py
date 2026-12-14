#!/usr/bin/env python3
"""Interactive SSH session to the compile server."""

from __future__ import annotations

import os
import select
import socket
import sys
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from _common import connect_ssh, die, load_settings  # noqa: E402


def _windows_interactive(channel) -> None:
    """Windows console: poll stdin via msvcrt and channel via recv_ready."""
    import msvcrt
    import time

    channel.settimeout(0.0)
    try:
        while True:
            if channel.recv_ready():
                data = channel.recv(4096)
                if not data:
                    break
                sys.stdout.write(data.decode("utf-8", errors="replace"))
                sys.stdout.flush()
            if channel.recv_stderr_ready():
                data = channel.recv_stderr(4096)
                if data:
                    sys.stderr.write(data.decode("utf-8", errors="replace"))
                    sys.stderr.flush()
            if channel.exit_status_ready():
                # drain remaining output
                while channel.recv_ready():
                    data = channel.recv(4096)
                    if not data:
                        break
                    sys.stdout.write(data.decode("utf-8", errors="replace"))
                    sys.stdout.flush()
                break
            if msvcrt.kbhit():
                ch = msvcrt.getwch()
                if ch in ("\r", "\n"):
                    channel.send("\n")
                elif ch == "\x03":  # Ctrl+C
                    channel.send("\x03")
                elif ch == "\x1a":  # Ctrl+Z -> send EOF-ish; keep session
                    channel.send("\x1a")
                elif ch == "\x00" or ch == "\xe0":
                    # skip special key prefix
                    msvcrt.getwch()
                else:
                    channel.send(ch.encode("utf-8", errors="replace"))
            else:
                time.sleep(0.02)
    except (EOFError, OSError, socket.error):
        pass


def _posix_interactive(channel) -> None:
    import termios
    import tty

    oldtty = termios.tcgetattr(sys.stdin)
    try:
        tty.setraw(sys.stdin.fileno())
        channel.settimeout(0.0)
        while True:
            r, _, _ = select.select([channel, sys.stdin], [], [], 0.2)
            if channel in r:
                try:
                    data = channel.recv(4096)
                    if not data:
                        break
                    sys.stdout.write(data.decode("utf-8", errors="replace"))
                    sys.stdout.flush()
                except socket.timeout:
                    pass
            if sys.stdin in r:
                data = sys.stdin.read(1)
                if not data:
                    break
                channel.send(data)
    finally:
        termios.tcsetattr(sys.stdin, termios.TCSADRAIN, oldtty)


def main() -> None:
    try:
        settings = load_settings()
    except Exception as e:
        die(str(e))

    print(
        f"Connecting {settings['user']}@{settings['host']}:{settings['port']} ...",
        flush=True,
    )
    try:
        client = connect_ssh(settings)
    except Exception as e:
        die(f"SSH connect failed: {e}")

    term = os.environ.get("TERM", "xterm")
    width, height = 120, 40
    try:
        size = os.get_terminal_size()
        width, height = size.columns, size.lines
    except OSError:
        pass

    channel = client.invoke_shell(term=term, width=width, height=height)
    print("Connected. Type `exit` or Ctrl+D to leave.\n", flush=True)

    try:
        if os.name == "nt":
            _windows_interactive(channel)
        else:
            _posix_interactive(channel)
    finally:
        channel.close()
        client.close()
        print("\nSession closed.")


if __name__ == "__main__":
    main()
