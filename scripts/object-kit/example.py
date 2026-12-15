"""Ejemplo de uso desde Python o desde la consola de Blender. Solo usa la biblioteca estándar."""
import json
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent


def main():
    with subprocess.Popen(
        ["node", str(HERE / "object-bridge.mjs")],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE,
        text=True, encoding="utf-8", shell=False,
    ) as bridge:
        def request(op, **params):
            bridge.stdin.write(json.dumps({"version": 1, "op": op, **params}) + "\n")
            bridge.stdin.flush()
            result = json.loads(bridge.stdout.readline())
            if result.get("ok") is False:
                raise ValueError(result["issues"])
            return result

        source = json.loads((HERE / "examples" / "mount-gap.json").read_text(encoding="utf-8"))
        report = request("compile", design=source, keep=True, compact=True)
        print("Piezas", report["pieceCount"])
        detail = request("inspect", compact=True, options={"parts": ["tire"]})
        print("Avisos", detail["issues"])
        fixed = request("repair", keep=True, options={"gapTolerance": 0.05})
        print("Cambios", [change["piece"] for change in fixed["changes"]])
        request("revise", keep=True, compact=True, patch=[
            {"op": "add", "path": "/parts/0/color", "value": "#416987"}
        ])
        close = request("renderViews", options={
            "views": ["profile"], "width": 128, "focus": ["tire__hub"], "isolate": True,
            "image": False, "picks": [[0.5, 0.5]],
        })
        print("Pieza bajo el cursor", close["views"][0]["picks"][0]["piece"])
        result = request("compile")
        print(result["name"], result["triangles"], result["bounds"], result["joints"])
        for piece in result["pieces"]:
            vertices = piece["mesh"]["vertices"]
            faces = piece["mesh"]["triangles"]
            matrix = piece["transform"]["matrix"]
            print(piece["id"], len(vertices), len(faces), "XYZ", matrix[12:15])
        # In a controller the visual model provides these boxes, in pixels.
        radio = json.loads((HERE / "examples" / "radio.json").read_text(encoding="utf-8"))
        boxes = json.loads((HERE / "radio-reference.json").read_text(encoding="utf-8"))
        request("compile", design=radio, keep=True, compact=True)
        measured = request("matchReference", options=boxes)
        if "proposal" in measured:
            request("revise", patch=measured["proposal"]["patch"], keep=True, compact=True)
            after = request("matchReference", options=boxes)
            print("Solapamiento medio de la radio", measured["score"], "->", after["score"])
        bridge.stdin.close()


if __name__ == "__main__":
    main()
