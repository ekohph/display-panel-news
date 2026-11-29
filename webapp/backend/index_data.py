"""python -m backend.index_data -- parses Markdown then builds all three stores."""
import json
import subprocess
from pathlib import Path
from backend.storage import data_root, publish

if __name__ == "__main__":
    root=Path(__file__).resolve().parents[1]
    subprocess.run(["node",str(root/"scripts/build-data.mjs")],cwd=root,check=True)
    atlas=json.loads((root/"src/generated/atlas.json").read_text(encoding="utf-8"))
    print(json.dumps(publish(atlas,data_root())),flush=True)
