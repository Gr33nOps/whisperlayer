# WhisperLayer

**Live app:** https://whisperlayer.gr33nops.workers.dev

Hide encrypted text and small files inside lossless images, inspect pixel bit planes, and verify SHA-256 file integrity.

Built with React, Vite, Tailwind CSS, and a dual-engine `WLYR v1` architecture:
- **Online (Cloudflare Workers):** Runs AES-256-GCM, Scrypt (`@noble/hashes`), zlib (`fflate`), lossless PNG/BMP encoding, X-Ray, and SHA-256 directly on-device in the browser — images never leave your machine and there is no serverless upload cap. PNG and BMP carriers are supported; images are limited to 40 megapixels.
- **Local (Ubuntu / Windows):** Automatically connects to the Python Flask backend (`cryptography`, `Pillow`, `NumPy`) when running locally, adding full TIFF support. Both engines read and write identical `WLYR v1` containers.

## What it does

- **Hide** — Encrypts a UTF-8 message and/or `.txt` / `.pdf` file using AES-256-GCM with a Scrypt-derived key, then writes the binary payload into bit 0 of the RGB channels (3 bits per pixel). Alpha transparency and untouched trailing pixels stay intact.
- **Reveal** — Extracts the `WLYR` container from an unedited carrier image, checks the 128-bit GCM authentication tag, and returns the original message or file. Wrong passwords, edited pixels, or lossy re-compression fail authentication cleanly.
- **X-Ray** — Separates Red, Green, and Blue channels and bit planes 0 through 7 with a split comparison slider, zoom up to 400%, a live pixel inspector (channel values, coordinates, 8-bit binary), channel bit-balance bars, Shannon entropy, and `WLYR` header detection.
- **Integrity** — Computes SHA-256 digests, verifies a file against an expected hash, or compares two images pixel-by-pixel (changed pixel count, max channel delta, PSNR, and LSB-only shift detection).

## Image format rules

- **Lossless carriers:** `PNG` (default), `BMP`, and lossless `TIFF` (Python engine only).
- **Auto-converted uploads:** `JPEG`, `WEBP`, and `GIF` are accepted and validated by binary file signature rather than filename extension. When used to hide data, WhisperLayer converts them to lossless `PNG` and warns the user so lossy compression does not wipe embedded bits.

## Container format (`WLYR` v1)

```text
Offset   Size     Field           Notes
0        4 B      MAGIC           ASCII "WLYR"
4        1 B      VERSION         0x01
5        1 B      KDF_ID          0x01 (Scrypt: N=16384, r=8, p=1)
6        1 B      FLAGS           bit 0 = message, bit 1 = file
7        1 B      RESERVED        0x00
8        16 B     SALT            os.urandom(16)
24       12 B     NONCE           os.urandom(12)
36       4 B      CIPHERTEXT_LEN  uint32 big-endian (includes 16 B GCM tag)
40       N B      CIPHERTEXT      AES-256-GCM ciphertext + auth tag
```

Bytes `0..35` are bound as Associated Authenticated Data (AAD) in AES-256-GCM. Passwords are never stored and plaintext is never written to image pixels.

## Running locally

Requires Python 3.11+ and Node.js 20+.

### Ubuntu Linux (including VirtualBox)

```bash
sudo apt update && sudo apt install -y python3 python3-venv python3-pip nodejs npm
chmod +x scripts/start_ubuntu.sh
./scripts/start_ubuntu.sh
```

Or run backend and frontend in two terminals:

```bash
# Terminal 1 — Flask API (http://127.0.0.1:5000)
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py

# Terminal 2 — Vite UI (http://localhost:5173)
cd frontend
npm install
npm run dev
```

### Windows (PowerShell)

```powershell
.\scripts\start_windows.ps1
```

## Tests

```bash
# Linux / macOS
./backend/.venv/bin/pytest -v tests/

# Windows
.\backend\.venv\Scripts\python.exe -m pytest -v tests/

# Browser image codecs (any OS)
cd frontend && npm test
```

Covers AES-256-GCM + Scrypt round-trips, tampered ciphertext/AAD, Unicode messages, `.txt`/`.pdf` attachments, RGBA alpha preservation, PNG/BMP/TIFF carriers, JPEG/WEBP/GIF auto-conversion, capacity limits, X-Ray layers, SHA-256 comparisons, and all Flask endpoints.

## Deployment (Cloudflare Workers & Vercel)

- **Cloudflare Workers Static Assets (primary live host):** Configured via `wrangler.jsonc`. Deploy updates with:
  ```bash
  cd frontend && npm run build && cd .. && npx wrangler deploy
  ```
- **Vercel:** Also includes `vercel.json`, root `requirements.txt`, and `api/index.py` if you prefer serving the Flask API alongside the Vite bundle on Vercel (subject to Vercel's 4.5 MB serverless payload limit).

## Project layout

```text
whisperlayer/
├── api/index.py           # Vercel WSGI entry point
├── backend/
│   ├── app.py             # Flask REST API
│   ├── security/          # AES-256-GCM, Scrypt, SHA-256
│   ├── steganography/     # WLYR container, capacity, NumPy LSB encoder/decoder
│   └── image_tools/       # Binary format validation, bit-planes, pixel comparison
├── frontend/              # React + Vite + Tailwind CSS (codec tests in frontend/test)
├── scripts/               # Local launchers for Ubuntu and Windows
├── tests/                 # pytest unit & API integration tests
├── DESIGN.md              # UI tokens, WCAG contrast ratios, and motion spec
└── vercel.json
```

## Credits & licenses

Libraries: Flask (BSD-3-Clause), Pillow (HPND), NumPy (BSD-3-Clause), Python Cryptography (Apache-2.0 / BSD), React, Vite, Tailwind CSS (MIT), Lucide (ISC), Sofia Sans and Sometype Mono (OFL-1.1).

Steganography and forensic concepts studied from:
- [Ge0rg3/StegOnline](https://github.com/Ge0rg3/StegOnline) (WTFPL) — bit-plane exploration
- [cedricbonhomme/stegano](https://github.com/cedricbonhomme/stegano) (GPL-3.0-or-later) — concepts studied only; clean-room implementation
- [dominicbreuker/stego-toolkit](https://github.com/dominicbreuker/stego-toolkit) (MIT) — entropy and plane analysis concepts
- [RobinDavid/LSB-Steganography](https://github.com/RobinDavid/LSB-Steganography) (MIT) — length-prefixed binary embedding concepts

Licensed under the [MIT License](LICENSE).
