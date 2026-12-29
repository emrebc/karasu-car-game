"""Fetch selected MIT-licensed Rocketbox avatars, clips and colour textures."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha1
import json
from pathlib import Path
import subprocess

from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / ".local/life/people"
REV = "0943055db6ec570bcef9f2c8b41c9e5467c808f9"
NAMES = [
    "Female_Adult_17", "Male_Adult_01", "Female_Adult_09", "Male_Adult_03",
    "Female_Adult_01", "Male_Adult_14", "Female_Adult_06", "Male_Adult_16",
    "Female_Adult_08", "Male_Adult_12", "Sports_Female_02", "Sports_Male_04",
    "Female_Child_01", "Male_Child_01", "Female_Child_02", "Male_Child_02",
]
CLIPS = [
    "walk_neutral_01", "run_slow_01", "walk_stroll_01", "walk_fast_01", "wave_01",
    "idle_neutral_01", "cell_phone_textmessage", "gestic_talk_neutral_01",
    "sit_chair_breathe_01", "umbrella_idle_01", "run_neutral_01",
]


def download(url, out):
    temporary = out.with_suffix(out.suffix + ".partial")
    subprocess.run(
        ["curl", "-fsSL", "--retry", "2", "--max-time", "80", url, "-o", str(temporary)],
        check=True,
    )
    temporary.replace(out)


def wanted(path):
    if path == "LICENSE.md":
        return True
    if path.startswith("Assets/Animations/"):
        name = path.split("/")[-1]
        if name in {"f_hold_bag_idle_01.max.fbx", "m_hold_bag_idle.max.fbx"}:
            return True
        return name[2:] in {n + ".max.fbx" for n in CLIPS}
    return any(
        path.startswith("Assets/Avatars/") and ("/" + name + "/") in path
        and path.endswith(("_color.tga", name + ".fbx"))
        for name in NAMES
    )


def fetch(entry):
    path = entry["path"]
    out = ROOT / path.split("/")[-1]
    png = out.with_suffix(".png")
    edge = 768 if "_body_" in path else 512
    if out.suffix == ".tga" and png.exists():
        with Image.open(png) as cached:
            if cached.width == edge:
                return
    if not out.exists():
        download(f"https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/{REV}/{path}", out)
    data = out.read_bytes()
    if sha1(f"blob {len(data)}\0".encode() + data).hexdigest() != entry["sha"]:
        raise ValueError("Unexpected Rocketbox asset version " + path)
    if out.suffix == ".tga":
        with Image.open(out) as src:
            src.convert("RGBA").resize((edge, edge), Image.Resampling.LANCZOS).save(png)
        out.unlink()
    print(out.name, flush=True)


def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    tree = ROOT / "tree.json"
    if not tree.exists():
        download(f"https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/{REV}?recursive=1", tree)
    repo = json.loads(tree.read_text())
    if repo["sha"] != REV or repo.get("truncated"):
        raise ValueError("Incomplete Rocketbox source catalogue")
    selected = [entry for entry in repo["tree"] if wanted(entry["path"])]
    selected.sort(key=lambda e: (not e["path"].endswith(".fbx"), "Child" not in e["path"], "Sports" not in e["path"]))
    with ThreadPoolExecutor(5) as workers:
        list(workers.map(fetch, selected))


if __name__ == "__main__":
    main()
