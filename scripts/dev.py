"""Run both local servers with the existing database. Ctrl+C stops the pair."""
import os
from pathlib import Path
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
API = ROOT / "backend"
UI = ROOT / "frontend"


def main():
    vite = UI / "node_modules/vite/bin/vite.js"
    if not vite.is_file():
        raise SystemExit("Run npm ci from frontend/ first.")
    subprocess.run([sys.executable, "migrate.py"], cwd=API, check=True)
    services = []
    client = {k: v for k, v in os.environ.items() if k.upper() not in {
        "GENIFFY_API_KEY", "GEMINI_API_KEY", "SECRET_KEY", "DATABASE_URL",
        "D1_SECRET", "ACCESS_USERS", "CLOUDFLARE_API_TOKEN"
    }}
    try:
        services.append(subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
            cwd=API))
        services.append(subprocess.Popen(["node", str(vite)], cwd=UI, env=client))
        while all(p.poll() is None for p in services):
            time.sleep(.5)
        raise SystemExit(next(p.returncode for p in services if p.returncode is not None))
    except KeyboardInterrupt:
        pass
    finally:
        for process in services:
            if process.poll() is None:
                process.terminate()
            process.wait(timeout=15)


if __name__ == "__main__":
    main()
