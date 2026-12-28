"""Create the offline demo from the compiled solver and browser sources."""
import base64
from pathlib import Path

web = Path("web")
page = (web / "shell.html").read_text(encoding="utf-8")
for name, path in [("orbit", "orbit.frag"), ("bloom", "bloom.frag"), ("app", "app.js")]:
    page = page.replace("{{" + name + "}}", (web / path).read_text(encoding="utf-8"))
wasm = base64.b64encode(Path("orbit.wasm").read_bytes()).decode("ascii")
Path("index.html").write_text(page.replace("{{wasm}}", wasm), encoding="utf-8")
