"""One process per object. Python receives only small receipts, never geometry."""
import json
from pathlib import Path
import subprocess
import sys


def main():
    directory = Path(sys.argv[1] if len(sys.argv) > 1 else "output").resolve()
    bridge = Path(__file__).with_name("object-bridge.mjs")
    if not bridge.exists():
        bridge = bridge.parent.parent / "object-bridge.mjs"
    with subprocess.Popen(["node", str(bridge), "--output-dir", str(directory)],
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          text=True, encoding="utf-8", shell=False) as proc:
        def request(op, **fields):
            message = {"version": 1, "op": op, "summary": True, **fields}
            proc.stdin.write(json.dumps(message) + "\n")
            proc.stdin.flush()
            result = json.loads(proc.stdout.readline())
            if not result["ok"]:
                raise ValueError(result["issues"])
            print(result)
            return result

        request("compile", design={"template": "locomotive"}, keep=True)
        request("edit", edits=[{"part": "chimenea", "set": {"color": "accent"}},
                               {"motion": {"seconds": 3}}], keep=True)
        request("saveDesign")
        model = request("exportGLB")
        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError("Object bridge stopped unexpectedly")
        return Path(model["files"]["glb"])


if __name__ == "__main__":
    main()
