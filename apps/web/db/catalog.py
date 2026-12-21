"""Run with the Stage 1 environment, -B, and explicit read-only source paths."""
import json
import sys
from pathlib import Path

sys.path.insert(0, sys.argv[1])
from teaching.reference import Desk

desk = Desk(path=Path(sys.argv[2]))
for sid, (kind, title) in desk.sources.items():
    lines = []
    while True:
        try:
            hit = desk.read_passage(sid, len(lines) + 1, 60)
        except ValueError as exc:
            if not lines or "integer" not in str(exc):
                raise
            break
        lines.extend(hit["lines"])
        if len(hit["lines"]) < 60:
            break
    print(json.dumps([sid, kind, title, lines]))
