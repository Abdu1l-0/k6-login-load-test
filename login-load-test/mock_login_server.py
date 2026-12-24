import json
import os
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = os.environ.get("MOCK_HOST", "127.0.0.1")
PORT = int(os.environ.get("MOCK_PORT", "8080"))
ARTIFICIAL_DELAY_MS = int(os.environ.get("MOCK_DELAY_MS", "0"))


class AuthMockHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_POST(self):
        if self.path != "/api/v1/auth/login":
            self._send_json(404, {"error": "Not found", "path": self.path})
            return

        content_length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(content_length) if content_length > 0 else b"{}"

        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        username = str(payload.get("username", "")).strip()
        password = str(payload.get("password", "")).strip()

        if not username or not password:
            self._send_json(400, {"error": "username and password are required"})
            return

        if ARTIFICIAL_DELAY_MS > 0:
            time.sleep(ARTIFICIAL_DELAY_MS / 1000.0)

        token = f"mock-jwt-{username}-{int(time.time() * 1000)}"
        self._send_json(
            200,
            {
                "status": "success",
                "data": {
                    "accessToken": token,
                    "tokenType": "Bearer",
                    "expiresIn": 3600,
                    "user": username,
                },
            },
        )

    def _send_json(self, status_code, body_obj):
        body = json.dumps(body_obj).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        return


def main():
    server = ThreadingHTTPServer((HOST, PORT), AuthMockHandler)
    print(f"Mock login server listening on http://{HOST}:{PORT}/api/v1/auth/login")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down mock server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
