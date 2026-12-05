import io

import pytest

from engine.audio_engine.transcode import ffmpeg_path

needs_ffmpeg = pytest.mark.skipif(not ffmpeg_path(), reason="FFmpeg not installed")


def make_png(color=(200, 30, 60), size=(64, 48)) -> bytes:
    from PIL import Image, ImageDraw

    im = Image.new("RGB", size, (10, 10, 12))
    ImageDraw.Draw(im).rectangle([8, 8, size[0] - 8, size[1] - 8], fill=color)
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


def test_track_upload_process_and_stream(client, wav_bytes):
    r = client.post(
        "/api/v1/tracks",
        files={"file": ("demo.wav", wav_bytes, "audio/wav")},
        data={"title": "Demo 1", "kind": "demo"},
    )
    assert r.status_code == 201, r.text
    tid = r.json()["id"]
    t = client.get(f"/api/v1/tracks/{tid}").json()  # background task already ran in TestClient
    assert t["status"] == "ready", t
    assert t["duration_seconds"] == pytest.approx(4.0, abs=0.05)
    assert t["analysis"]["key"]["label"] == "A major"
    peaks = client.get(f"/api/v1/tracks/{tid}/peaks?level=1000").json()
    assert peaks["points"] == 1024 and len(peaks["max"]) == 1024

    s = client.get(f"/api/v1/tracks/{tid}/stream", headers={"Range": "bytes=0-99"})
    assert s.status_code == 206
    assert s.headers["content-range"].startswith("bytes 0-99/")
    assert "etag" in s.headers
    assert any(t["id"] == tid for t in client.get("/api/v1/tracks").json())

    r = client.patch(f"/api/v1/tracks/{tid}", json={"title": "Demo renamed"})
    assert r.json()["title"] == "Demo renamed"
    assert client.delete(f"/api/v1/tracks/{tid}").status_code == 204
    assert client.get(f"/api/v1/tracks/{tid}").status_code == 404


@needs_ffmpeg
def test_transcodes_and_hls(client, wav_bytes):
    tid = client.post(
        "/api/v1/tracks", files={"file": ("d.wav", wav_bytes, "audio/wav")}, data={"hls": "true"}
    ).json()["id"]
    t = client.get(f"/api/v1/tracks/{tid}").json()
    assert t["formats"] == {"opus": True, "aac": True}
    assert t["hls_status"] == "ready"
    ogg = client.get(f"/api/v1/tracks/{tid}/stream?format=opus")
    assert ogg.headers["content-type"] == "audio/ogg" and ogg.content[:4] == b"OggS"
    safari = client.get(
        f"/api/v1/tracks/{tid}/stream",
        headers={"User-Agent": "Mozilla/5.0 (Macintosh) Version/18.0 Safari/605.1.15"},
    )
    assert safari.headers["content-type"] == "audio/mp4"
    master = client.get(f"/api/v1/tracks/{tid}/hls/master.m3u8")
    assert master.status_code == 200 and "#EXTM3U" in master.text and "v2/index.m3u8" in master.text
    assert master.headers["cache-control"] == "no-cache"
    seg = client.get(f"/api/v1/tracks/{tid}/hls/v0/seg_000.m4s")
    assert seg.status_code == 200 and "immutable" in seg.headers["cache-control"]
    assert client.get(f"/api/v1/tracks/{tid}/hls/../../secret").status_code in (400, 404)
    assert client.get(f"/api/v1/tracks/{tid}/hls/v0/evil.sh").status_code == 400


def test_track_rejects_bad_input(client):
    assert (
        client.post("/api/v1/tracks", files={"file": ("x.txt", b"hi", "text/plain")}).status_code
        == 415
    )
    tid = client.post(
        "/api/v1/tracks", files={"file": ("x.wav", b"not audio at all", "audio/wav")}
    ).json()["id"]
    t = client.get(f"/api/v1/tracks/{tid}").json()
    assert t["status"] == "error" and t["error"]
    assert client.get("/api/v1/tracks/not-an-id").status_code == 400


def test_image_upload_palette_and_license(client):
    png = make_png()
    assert (
        client.post("/api/v1/images", files={"file": ("a.png", png, "image/png")}).status_code
        == 422
    )  # credit+license required
    r = client.post(
        "/api/v1/images",
        files={"file": ("cover.png", png, "image/png")},
        data={"credit": "Deathstroke", "license": "own-work", "kind": "cover"},
    )
    assert r.status_code == 201, r.text
    img = r.json()
    assert img["width"] == 64 and img["license"] == "own-work"
    pal = img["palette"]
    assert pal["dominant"].startswith("#") and len(pal["swatches"]) >= 1
    # the vivid red should be picked as accent
    rr, gg, bb = (int(pal["accent"][i : i + 2], 16) for i in (1, 3, 5))
    assert rr > 150 and gg < 80
    f = client.get(f"/api/v1/images/{img['id']}/md.webp")
    assert (
        f.status_code == 200
        and f.headers["content-type"] == "image/webp"
        and f.content[8:12] == b"WEBP"
    )
    assert client.get(f"/api/v1/images/{img['id']}/xl.webp").status_code == 400
    r = client.patch(
        f"/api/v1/images/{img['id']}", json={"license": "cc-by", "credit": "Photographer X"}
    )
    assert r.json()["license"] == "cc-by"
    assert client.delete(f"/api/v1/images/{img['id']}").status_code == 204


def test_image_rejects_non_images(client):
    r = client.post(
        "/api/v1/images",
        files={"file": ("a.png", b"not a png", "image/png")},
        data={"credit": "me", "license": "own-work"},
    )
    assert r.status_code == 422
    r = client.post(
        "/api/v1/images",
        files={"file": ("a.svg", b"<svg/>", "image/svg+xml")},
        data={"credit": "me", "license": "own-work"},
    )
    assert r.status_code == 415
