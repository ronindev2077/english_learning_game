"""Lightweight local HTTP server with JSON unit API for the English Learning Game."""
from __future__ import annotations

import argparse
import http.server
import json
import pathlib
import re
import socketserver
import urllib.parse
import webbrowser


ROOT_DIR = pathlib.Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
UNITS_INDEX_PATH = DATA_DIR / "units.json"


def _safe_data_file(filename: str) -> pathlib.Path:
    """Resolve a filename strictly inside DATA_DIR to prevent path traversal."""
    target = (DATA_DIR / filename).resolve()
    if target.parent != DATA_DIR.resolve() or target.suffix.lower() != ".json":
        raise ValueError("Invalid data file path")
    return target


def _read_json(path: pathlib.Path, default):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def _write_json(path: pathlib.Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def load_units_manifest() -> list[dict]:
    """Load units.json and ensure every entry has id, title, file, and count."""
    units = _read_json(UNITS_INDEX_PATH, [])
    if not isinstance(units, list):
        units = []

    if not units and (DATA_DIR / "questions.json").exists():
        units = [{"id": "unit-1", "title": "單元一：預設題庫", "file": "questions.json"}]

    enriched = []
    for item in units:
        if not isinstance(item, dict) or not item.get("id") or not item.get("file"):
            continue
        try:
            q_path = _safe_data_file(item["file"])
            q_data = _read_json(q_path, [])
            count = len(q_data) if isinstance(q_data, list) else 0
        except Exception:
            count = 0
        enriched.append({
            "id": item["id"],
            "title": item.get("title", item["id"]),
            "file": item["file"],
            "count": count,
        })
    return enriched


def next_unit_identity(existing: list[dict]) -> tuple[str, str]:
    """Generate a unique unit id and filename like unit-3 / unit-3.json."""
    used_ids = {u["id"] for u in existing}
    used_files = {u["file"] for u in existing}
    idx = len(existing) + 1
    while f"unit-{idx}" in used_ids or f"unit-{idx}.json" in used_files:
        idx += 1
    return f"unit-{idx}", f"unit-{idx}.json"


class GameRequestHandler(http.server.SimpleHTTPRequestHandler):
    """Serves static game files and /api/units CRUD endpoints."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def end_headers(self) -> None:
        if self.path.startswith("/api/") or self.path.startswith("/data/"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, status: int, payload) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_body_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("JSON body must be an object")
        return data

    def _extract_unit_id(self) -> str | None:
        parsed = urllib.parse.urlparse(self.path).path
        m = re.fullmatch(r"/api/units/([a-zA-Z0-9_-]+)", parsed)
        return m.group(1) if m else None

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path).path
        if parsed == "/api/units":
            self._send_json(200, load_units_manifest())
            return
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path).path
        if parsed != "/api/units":
            self._send_json(404, {"error": "Not found"})
            return

        try:
            body = self._read_body_json()
            title = str(body.get("title", "")).strip()
            if not title:
                self._send_json(400, {"error": "Unit title is required"})
                return
            questions = body.get("questions", [])
            if not isinstance(questions, list):
                self._send_json(400, {"error": "questions must be an array"})
                return

            units = _read_json(UNITS_INDEX_PATH, [])
            if not isinstance(units, list):
                units = []
            unit_id, filename = next_unit_identity(units)
            _write_json(_safe_data_file(filename), questions)

            new_entry = {"id": unit_id, "title": title, "file": filename}
            units.append(new_entry)
            _write_json(UNITS_INDEX_PATH, units)

            self._send_json(201, {**new_entry, "count": len(questions)})
        except Exception as exc:
            self._send_json(400, {"error": str(exc)})

    def do_PUT(self) -> None:
        unit_id = self._extract_unit_id()
        if not unit_id:
            self._send_json(404, {"error": "Not found"})
            return

        try:
            body = self._read_body_json()
            units = _read_json(UNITS_INDEX_PATH, [])
            target = next((u for u in units if u.get("id") == unit_id), None)
            if not target:
                self._send_json(404, {"error": f"Unit '{unit_id}' not found"})
                return

            if "title" in body:
                new_title = str(body["title"]).strip()
                if not new_title:
                    self._send_json(400, {"error": "Unit title cannot be empty"})
                    return
                target["title"] = new_title
                _write_json(UNITS_INDEX_PATH, units)

            q_path = _safe_data_file(target["file"])
            if "questions" in body:
                questions = body["questions"]
                if not isinstance(questions, list):
                    self._send_json(400, {"error": "questions must be an array"})
                    return
                _write_json(q_path, questions)
            else:
                questions = _read_json(q_path, [])

            self._send_json(200, {**target, "count": len(questions)})
        except Exception as exc:
            self._send_json(400, {"error": str(exc)})

    def do_DELETE(self) -> None:
        unit_id = self._extract_unit_id()
        if not unit_id:
            self._send_json(404, {"error": "Not found"})
            return

        try:
            units = _read_json(UNITS_INDEX_PATH, [])
            if len(units) <= 1:
                self._send_json(400, {"error": "至少需要保留一個單元"})
                return

            target = next((u for u in units if u.get("id") == unit_id), None)
            if not target:
                self._send_json(404, {"error": f"Unit '{unit_id}' not found"})
                return

            remaining = [u for u in units if u.get("id") != unit_id]
            _write_json(UNITS_INDEX_PATH, remaining)

            q_path = _safe_data_file(target["file"])
            if q_path.exists():
                q_path.unlink()

            self._send_json(200, {"deleted": unit_id})
        except Exception as exc:
            self._send_json(400, {"error": str(exc)})


def main() -> None:
    parser = argparse.ArgumentParser(description="Run local server for English Learning Game")
    parser.add_argument("--port", type=int, default=8080, help="Port to listen on (default: 8080)")
    parser.add_argument("--no-browser", action="store_true", help="Do not auto-open the browser")
    args = parser.parse_args()

    socketserver.ThreadingTCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("127.0.0.1", args.port), GameRequestHandler) as httpd:
        url = f"http://127.0.0.1:{args.port}/index.html"
        print(f"Serving English Learning Game at {url}")
        print("Press Ctrl+C to stop.")
        if not args.no_browser:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped.")


if __name__ == "__main__":
    main()
