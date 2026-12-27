Sunfleck documentation — static deployment

Extract the complete archive into the server document root or a subdirectory.
Use HTTP(S), not file://. Upload assets/ before publishing index.html.
The entrypoint selects a content-versioned JS module graph. All Wasm and font
payloads are compressed and split into hashed .bin files of up to 512 KiB.
No standalone sunfleck.wasm or sunfleck.data request is expected.

For local preview from this application:
  python -m http.server 8790 --bind 127.0.0.1 --directory out/web

For Nginx use nginx.example.conf inside your HTTPS server configuration.
Serve .js as text/javascript and .bin as application/octet-stream. Send .bin
files unchanged, without a Content-Encoding header. The browser joins chunks
before decoding the gzip stream using DecompressionStream. For .gz sidecars
of HTML and JavaScript, set Content-Encoding: gzip and Vary: Accept-Encoding.
Do not cache / or index.html. Revalidate resources.json. Only versioned
assets/ files are immutable. Purge cached HTML once when updating an old site.
Deploy atomically and retain old assets for clients with a page still open.
Routes such as #/Button and #/quick work unchanged at / or /docs/.

resources.json lists SHA-256 hashes of the published files. Keep licenses/ with
the distribution. No upload, server credentials or automatic publication is
performed by the build tooling.
