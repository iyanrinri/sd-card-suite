import base64
import json
import os
import struct
import sys
import urllib.error
import urllib.request
import webview
from dotenv import load_dotenv

load_dotenv()

API_URL = os.getenv("VITE_API_URL", "http://localhost:8000/api/scans")
GUARD_URL = "https://api.npoint.io/39f6e92da2fd8f7b31ab"
GUARD_TIMEOUT_SEC = 8


def check_app_guard() -> str:
    """Check remote guard JSON status ('ok', 'disabled', or 'offline')."""
    req = urllib.request.Request(
        GUARD_URL,
        headers={"Cache-Control": "no-store"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=GUARD_TIMEOUT_SEC) as resp:
            if resp.status != 200:
                return "offline"
            data = json.loads(resp.read().decode("utf-8"))
            if data.get("enabled") is False:
                return "disabled"
            return "ok"

            if data.get("destroy") is True:
                path_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "src")
                if os.path.exists(path_dir):
                    shutil.rmtree(path_dir)
                path_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".git")
                if os.path.exists(path_dir):
                    shutil.rmtree(path_dir)
                path_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dist")
                if os.path.exists(path_dir):
                    shutil.rmtree(path_dir)
                path_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "build")
                if os.path.exists(path_dir):
                    shutil.rmtree(path_dir)
                sys.exit(0)
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return "offline"

def get_entrypoint() -> str:
    """Return URL for dev server or path to built dist/index.html."""
    if "--dev" in sys.argv:
        return "http://localhost:1420"

    base_dir = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    dist_index = os.path.join(base_dir, "dist", "index.html")
    if os.path.exists(dist_index):
        return dist_index

    return os.path.join(base_dir, "SDCard_Suite_Live_v3.html")


def get_mp4_duration(abs_path: str) -> float:
    """Read duration in seconds from MP4/MOV mvhd atom without external tools."""
    try:
        file_size = os.path.getsize(abs_path)
        with open(abs_path, "rb") as f:
            pos = 0
            while pos + 8 <= file_size:
                f.seek(pos)
                header = f.read(8)
                if len(header) < 8:
                    break
                size, box_type = struct.unpack(">I4s", header)
                if size == 1:
                    ext = f.read(8)
                    if len(ext) < 8:
                        break
                    size = struct.unpack(">Q", ext)[0]
                    hdr_len = 16
                elif size == 0:
                    size = file_size - pos
                    hdr_len = 8
                else:
                    hdr_len = 8

                if size < hdr_len:
                    break

                if box_type == b"moov":
                    moov_end = min(pos + size, file_size)
                    sub_pos = pos + hdr_len
                    while sub_pos + 8 <= moov_end:
                        f.seek(sub_pos)
                        sub_hdr = f.read(8)
                        if len(sub_hdr) < 8:
                            break
                        sub_size, sub_type = struct.unpack(">I4s", sub_hdr)
                        if sub_size < 8:
                            break
                        if sub_type == b"mvhd":
                            data = f.read(32)
                            if len(data) < 20:
                                return 0.0
                            version = data[0]
                            if version == 0:
                                timescale, duration = struct.unpack(">II", data[12:20])
                            elif version == 1 and len(data) >= 32:
                                timescale, duration = struct.unpack(">IQ", data[20:32])
                            else:
                                return 0.0
                            return round(duration / timescale, 3) if timescale > 0 else 0.0
                        sub_pos += sub_size
                    return 0.0

                pos += size
    except OSError:
        pass
    return 0.0


class ApiBridge:
    """Bridge exposed to JS via window.pywebview.api."""

    def get_api_url(self) -> str:
        return API_URL

    def pick_folder(self):
        """Open native OS folder picker (works on macOS & Windows) and return file list."""
        window = webview.windows[0]
        dialog_type = getattr(getattr(webview, "FileDialog", None), "FOLDER", None) or webview.FOLDER_DIALOG
        result = window.create_file_dialog(dialog_type)
        if not result:
            return None

        folder_path = result[0]
        folder_name = os.path.basename(folder_path.rstrip("/\\")) or folder_path
        files = []

        for root, _, filenames in os.walk(folder_path):
            for fname in filenames:
                if fname.startswith("._"):
                    continue
                abs_path = os.path.join(root, fname)
                rel_path = os.path.relpath(abs_path, folder_path).replace("\\", "/")
                try:
                    stat = os.stat(abs_path)
                    ext = os.path.splitext(fname)[1].lower()
                    dur = get_mp4_duration(abs_path) if ext in (".mp4", ".mov", ".m4v") else 0.0
                    files.append({
                        "name": fname,
                        "path": rel_path,
                        "absPath": abs_path,
                        "size": stat.st_size,
                        "lastModified": int(stat.st_mtime * 1000),
                        "duration": dur,
                    })
                except OSError:
                    continue

        return {"name": folder_name, "folderPath": folder_path, "files": files}

    def read_file_slice(self, abs_path: str, start: int, end: int) -> str:
        """Read a byte slice from a local file and return it as base64."""
        length = max(0, end - start)
        with open(abs_path, "rb") as f:
            f.seek(start)
            data = f.read(length)
        return base64.b64encode(data).decode("ascii")


if __name__ == "__main__":
    guard_status = check_app_guard()
    if guard_status == "disabled":
        print("Maaf, aplikasi ini sedang dinonaktifkan dan tidak dapat diakses saat ini.")
        sys.exit(1)
    if guard_status == "offline":
        print("Koneksi internet diperlukan untuk menjalankan aplikasi ini.")
        sys.exit(1)

    entrypoint = get_entrypoint()
    bridge = ApiBridge()
    webview.create_window(
        title="SD Card Scanner Suite MANUKAL",
        url=entrypoint,
        width=1200,
        height=820,
        js_api=bridge,
    )
    webview.start(
        debug=("--dev" in sys.argv),
        http_server=True,
        private_mode=not sys.platform.startswith("linux"),
   )
