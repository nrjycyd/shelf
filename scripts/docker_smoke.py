"""Exercise the real Docker image with only Python's standard library.

Creates disposable containers and a named volume; never uses an existing volume.
"""

import argparse
import hashlib
import http.cookiejar
import json
from pathlib import Path
import secrets
import sqlite3
import struct
import subprocess
import tempfile
import time
import urllib.request
import uuid
import zlib


def docker(*args, stdin=None, check=True):
    return subprocess.run(
        ["docker", *args], input=stdin, capture_output=True, text=True,
        encoding="utf-8", errors="replace", timeout=60, check=check,
    )


def png_fixture():
    def chunk(kind, data):
        checksum = zlib.crc32(kind + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", checksum)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(b"\x00\x30\x60\xc0\xff"))
        + chunk(b"IEND", b"")
    )


def check(condition, message):
    if not condition:
        raise RuntimeError(message)


def run(image, platform):
    suffix = uuid.uuid4().hex[:12]
    container, volume = "shelf-smoke-" + suffix, "shelf-smoke-data-" + suffix
    password = secrets.token_urlsafe(24)
    created_volume = False
    created_container = False

    def start():
        nonlocal created_container
        args = ["run", "--detach", "--pull=never", "--name", container,
                "--read-only", "--cap-drop=ALL", "--cap-add=DAC_OVERRIDE", "--cap-add=CHOWN", "--security-opt=no-new-privileges:true",
                "--tmpfs", "/tmp:rw,size=16m,mode=1777", "--mount", f"source={volume},target=/data",
                "--env", "USERNAME=smoke", "--env", "PASSWORD=" + password,
                "--publish", "127.0.0.1::8080", "--health-interval=2s", "--health-timeout=3s",
                "--health-start-period=2s", "--health-retries=20"]
        if platform:
            args += ["--platform", platform]
        # Mark before run so a failed start still cleans up the created container.
        created_container = True
        docker(*args, image)
        deadline = time.monotonic() + 90
        while time.monotonic() < deadline:
            status = json.loads(docker("inspect", container).stdout)[0]["State"]
            check(status["Running"], "Container exited during startup")
            if status.get("Health", {}).get("Status") == "healthy":
                break
            time.sleep(1)
        else:
            raise RuntimeError("Container did not become healthy within 90 seconds")
        port = docker("port", container, "8080/tcp").stdout.strip().split(":")[-1]
        return "http://127.0.0.1:" + port

    try:
        docker("volume", "create", volume)
        created_volume = True
        setup = ["run", "--rm", "--pull=never", "--mount", f"source={volume},target=/data",
                 "--user", "0:0", "--entrypoint", "sh"]
        if platform:
            setup += ["--platform", platform]
        docker(*setup, image, "-c", "chown 99:100 /data && chmod 755 /data")
        origin = start()
        check(docker("exec", container, "stat", "-c", "%u:%g", "/data").stdout.strip() == "0:0",
              "Startup did not repair Unraid data directory ownership")
        status = docker("exec", container, "cat", "/proc/1/status").stdout
        uid = next(line for line in status.splitlines() if line.startswith("Uid:")).split()[1:]
        check(uid == ["0"] * 4, "Shelf PID 1 must run as root")
        client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        csrf = ""

        def request(path, value=None):
            body = None if value is None else json.dumps(value).encode()
            headers = {"Content-Type": "application/json", "X-CSRF-Token": csrf}
            with client.open(urllib.request.Request(origin + path, data=body, headers=headers), timeout=15) as response:
                return json.load(response)

        with client.open(origin + "/", timeout=15) as response:
            check(b'id="root"' in response.read(), "Frontend build was not served")
        with client.open(origin + "/admin/sites", timeout=15) as response:
            check(b'id="root"' in response.read(), "Admin SPA route did not resolve")
        initial = request("/api/v1/catalog")
        check(initial["sites"] and initial["categories"], "Seed catalog is missing")
        csrf = request("/api/v1/auth/login", {"username": "smoke", "password": password})["csrf"]
        picture = png_fixture()
        boundary = "shelf-" + suffix
        body = (
            f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="icon.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
            + picture + f"\r\n--{boundary}--\r\n".encode()
        )
        upload = urllib.request.Request(origin + "/api/v1/admin/icons", data=body, headers={
            "Content-Type": "multipart/form-data; boundary=" + boundary, "X-CSRF-Token": csrf,
        })
        with client.open(upload, timeout=15) as response:
            icon_url = json.load(response)["url"]
        site = request("/api/v1/admin/sites", {
            "name": "Docker smoke test", "description": "Disposable runtime verification",
            "url": f"https://{suffix}.example/", "categoryId": initial["categories"][0]["id"],
            "color": "#3060c0", "symbol": "D", "iconType": "image", "iconValue": icon_url,
            "status": "published",
        })
        docker("stop", "--time", "10", container)
        docker("rm", container)
        created_container = False
        docker(*setup, image, "-c",
               "chown 10001:10001 /data /data/shelf.db && chmod 750 /data && chmod 600 /data/shelf.db")
        origin = start()
        check(docker("exec", container, "stat", "-c", "%u:%g", "/data/shelf.db").stdout.strip() == "0:0",
              "Startup did not repair legacy database ownership")
        csrf = request("/api/v1/auth/login", {"username": "smoke", "password": password})["csrf"]
        catalog = request("/api/v1/catalog")
        check(len(catalog["sites"]) == len(initial["sites"]) + 1, "Catalog lost data or seed duplicated after recreation")
        check(any(value["id"] == site["id"] and value["iconValue"] == icon_url for value in catalog["sites"]), "Website or icon reference did not persist")
        with client.open(origin + icon_url, timeout=15) as response:
            check(response.read() == picture, "Uploaded icon bytes did not persist")
        docker("exec", container, "shelf", "backup", "--output", "/data/smoke-backup.db")
        with tempfile.TemporaryDirectory(prefix="shelf-smoke-") as temporary:
            backup = Path(temporary) / "backup.db"
            docker("cp", container + ":/data/smoke-backup.db", str(backup))
            with sqlite3.connect(backup) as database:
                check(database.execute("PRAGMA integrity_check").fetchone()[0] == "ok", "Backup integrity check failed")
                check(database.execute("SELECT COUNT(*) FROM sites WHERE id=?", (site["id"],)).fetchone()[0] == 1, "Backup lost website")
                stored = database.execute("SELECT content FROM icon_assets WHERE id=?", (hashlib.sha256(picture).hexdigest(),)).fetchone()
                check(stored is not None and stored[0] == picture, "Backup lost uploaded icon")
        print("PASS: root startup, legacy UID 10001 data permissions, frontend/admin routes, login, upload, container recreation, persistence and backup")
    except Exception:
        if created_container:
            logs = docker("logs", "--tail", "100", container, check=False)
            print(logs.stdout + logs.stderr)
        raise
    finally:
        if created_container:
            docker("rm", "--force", container, check=False)
        if created_volume:
            docker("volume", "rm", volume, check=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", default="shelf:ci")
    parser.add_argument("--platform", default="")
    options = parser.parse_args()
    run(options.image, options.platform)
