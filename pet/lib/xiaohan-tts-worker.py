"""Persistent Edge TTS worker for 小涵.

Reads one JSON request per line from stdin and writes one JSON response per line
to stdout. Keeping the Python process alive lets `edge_tts` (and its aiohttp /
certifi imports) load only once; each reply then pays only the synthesis time.
"""

import asyncio
import json
import sys

import edge_tts


def emit(payload):
    sys.stdout.write(json.dumps(payload, ensure_ascii=True) + "\n")
    sys.stdout.flush()


async def synthesize(request):
    text = str(request.get("text") or "")
    voice = str(request.get("voice") or "zh-CN-XiaoyiNeural")
    rate = str(request.get("rate") or "+4%")
    out = str(request.get("out") or "")
    communicate = edge_tts.Communicate(text, voice, rate=rate)
    await communicate.save(out)


def main():
    try:
        sys.stdin.reconfigure(encoding="utf-8", errors="replace")
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        request_id = None
        try:
            request = json.loads(raw)
            request_id = request.get("id")
            command = request.get("cmd")
            if command == "ping":
                emit({"id": request_id, "ok": True, "pong": True})
                continue
            if command == "quit":
                emit({"id": request_id, "ok": True})
                break
            asyncio.run(synthesize(request))
            emit({"id": request_id, "ok": True})
        except Exception as exc:  # noqa: BLE001 - report every failure to Node
            emit({"id": request_id, "ok": False, "error": str(exc)})


if __name__ == "__main__":
    main()
