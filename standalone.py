"""Bundle the static editor and its icon license in one offline HTML file."""
from pathlib import Path

site = Path(__file__).parent / "site"
html = (site / "index.html").read_text(encoding="utf-8")
for name in ("icons.js", "scene.js", "app.js"):
    code = (site / name).read_text(encoding="utf-8")
    html = html.replace(f'<script src="{name}"></script>', f'<script>{code}</script>')
css = (site / "style.css").read_text(encoding="utf-8")
license_text = (site / "lucide-LICENSE.txt").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="style.css" />', f'<style>{css}</style>')
Path("image-editor.html").write_text(html + f'\n<!--\n{license_text}\n-->\n', encoding="utf-8")
