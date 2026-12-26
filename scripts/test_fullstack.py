"""Start a synthetic backend and Vite pair, exercise the UI, restart and verify."""
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "frontend"
API = ROOT / "backend"


def origin():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return "http://127.0.0.1:" + str(sock.getsockname()[1])


def start(command, cwd, env, url):
    process = subprocess.Popen(command, cwd=cwd, env=env, stdout=subprocess.DEVNULL)
    try:
        for _ in range(100):
            if process.poll() is not None:
                raise RuntimeError("Test service failed to start")
            try:
                with urllib.request.urlopen(url, timeout=3) as response:
                    response.read()
                    if response.status == 200:
                        return process
            except OSError:
                time.sleep(.25)
        raise TimeoutError(url)
    except BaseException:
        stop(process)
        raise


def stop(process):
    process.terminate()
    process.wait(timeout=15)


def main():
    with tempfile.TemporaryDirectory() as tmp:
        db = Path(tmp) / "isolated.db"
        site, api = origin(), origin()
        env = dict(os.environ, DATABASE_URL=f"sqlite:///{db.as_posix()}", FRONTEND_ORIGIN=site,
                   D1_WORKER_URL="", ACCESS_TEAM="", ACCESS_USERS="{}",
                   SECRET_KEY=secrets.token_hex(32), GEMINI_ENABLED="false", GENIFFY_API_KEY="", GEMINI_API_KEY="")
        client = dict(os.environ, LABTRACE_API_PROXY=api, VITE_USE_MOCKS="false", VITE_API_BASE_URL="/api")
        subprocess.run([sys.executable, "seed.py"], env=env, cwd=API, check=True)
        command = [sys.executable, "-m", "uvicorn", "app.main:app", "--port", api.split(":")[-1]]
        vite = start(["node", "node_modules/vite/bin/vite.js", "--host", "127.0.0.1",
                      "--port", site.split(":")[-1]], UI, client, site)
        try:
            for phase in ("workflows", "restart"):
                backend = start(command, API, env, api + "/api/health")
                try:
                    subprocess.run(["node", "tests/e2e/live-workflows.mjs", phase], cwd=UI, check=True,
                                   env=dict(client, LABTRACE_SYNTHETIC_URL=site))
                finally:
                    stop(backend)
        finally:
            stop(vite)


if __name__ == "__main__":
    main()
