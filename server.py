# -*- coding: utf-8 -*-
"""
Servidor HTTP local sin caché (no-cache) para I Ching — El Libro de los Cambios.
Compatible con Windows / macOS / Linux (solo biblioteca estándar de Python 3).
"""
import argparse
import functools
import http.server
import os
import socket
import threading
import time
import webbrowser


class NoCacheHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".webmanifest": "application/manifest+json",
        ".svg": "image/svg+xml",
        ".js": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, format, *args):
        print(f"  [I Ching] {self.address_string()} - {format % args}")


def find_free_port(preferred=8080):
    for port in range(preferred, preferred + 30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    return 0


def main():
    parser = argparse.ArgumentParser(description="Servidor local no-cache para I Ching")
    parser.add_argument("--port", type=int, default=8080, help="Puerto preferido (default: 8080)")
    parser.add_argument("--no-browser", action="store_true", help="No abrir navegador automáticamente")
    args = parser.parse_args()

    root_dir = os.path.dirname(os.path.abspath(__file__))
    port = find_free_port(args.port)
    handler = functools.partial(NoCacheHTTPRequestHandler, directory=root_dir)

    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    actual_port = server.server_address[1]
    url = f"http://127.0.0.1:{actual_port}/?nocache={int(time.time())}"

    print("=" * 64)
    print("   I CHING · El Libro de los Cambios (Servidor Local No-Cache)")
    print("=" * 64)
    print(f"   Directorio : {root_dir}")
    print(f"   URL local  : http://127.0.0.1:{actual_port}/")
    print("   Caché HTTP : DESACTIVADA (no-store, no-cache, max-age=0)")
    print("   Pulsa Ctrl + C en esta ventana para detener el servidor.")
    print("=" * 64)

    if not args.no_browser:
        def open_browser():
            time.sleep(0.7)
            webbrowser.open(url)
        threading.Thread(target=open_browser, daemon=True).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n  Cerrando servidor local del I Ching. ¡Buen camino!")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
