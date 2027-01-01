"""Run before publishing. Gives every code file a new address, so a phone never mixes old and new files."""
import hashlib
import re
from pathlib import Path

here = Path(__file__).parent
files = [here / "index.html", *sorted(here.glob("*.js")), here / "style.css"]
clean = {f: re.sub(r"\?v=[0-9a-f]{8}", "", f.read_text(encoding="utf-8")) for f in files}
version = hashlib.sha256("".join(clean.values()).encode()).hexdigest()[:8]
for f, text in clean.items():
    if f.suffix == ".js":
        text = re.sub(r"(from '\./\w+\.js)'", rf"\1?v={version}'", text)
    elif f.suffix == ".html":
        text = re.sub(r'((?:src|href)="(?:app\.js|style\.css))"', rf'\1?v={version}"', text)
    f.write_text(text, encoding="utf-8", newline="\n")
print(version)
