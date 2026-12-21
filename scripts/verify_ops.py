"""Check the sealed exam and private source files without reading prompts into the app."""

import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def worktree(branch):
    output = subprocess.check_output(
        ["git", "worktree", "list", "--porcelain"], text=True
    )
    for block in output.split("\n\n"):
        if f"branch refs/heads/{branch}" in block.splitlines():
            return Path(block.splitlines()[0].removeprefix("worktree "))
    raise SystemExit(
        f"Missing worktree for {branch}. Set OPS_RAW and OPS_EVAL_DIR instead."
    )


def roots():
    raw = (
        Path(os.environ["OPS_RAW"])
        if "OPS_RAW" in os.environ
        else worktree("ops-library-ingestion") / "data/raw"
    )
    exam = (
        Path(os.environ["OPS_EVAL_DIR"])
        if "OPS_EVAL_DIR" in os.environ
        else worktree("ops-stage1-eval-suite") / "data/processed/stage1_eval_600"
    )
    return raw, exam


def sources(raw, exam):
    paper = exam / "eval.jsonl"
    data = paper.read_bytes()
    if (
        len(data.splitlines()) != 600
        or hashlib.sha256(data).hexdigest()
        != "0814bfd47d5b247ba54f707d23cf2d2e62cede76197dc24fa75fef02125acebc"
    ):
        raise SystemExit("The frozen Stage 1 v3 file changed.")
    yield paper
    audit = sorted((exam / "v3work").glob("*"))
    if not audit:
        raise SystemExit("Missing v3 audit files.")
    yield from audit
    resources = raw / "ops_resources"
    for name, count in [("terms_list.json", 737), ("chapters.json", 21)]:
        if len(json.loads((resources / name).read_text())) != count:
            raise SystemExit(f"Unexpected inventory in {name}")
    for name in (
        "terms_list.json",
        "chapters.json",
        "terms.txt",
        "terms-list.txt",
        "ebook.txt",
    ):
        yield resources / name
    library = raw / "ops_library"
    yield library / "catalog.json"
    yield library / "manifest.json"
    catalog = json.loads((library / "catalog.json").read_text())
    manifest = json.loads((library / "manifest.json").read_text())["videos"]
    if len(catalog) != 1977 or set(manifest) != {item["bunny_id"] for item in catalog}:
        raise SystemExit("Catalog IDs differ from the ingestion manifest.")
    missing = [key for key, item in manifest.items() if item["status"] == "failed"]
    if len(missing) != 1:
        raise SystemExit("Changed transcript coverage. Review the ingestion manifest.")
    for key in sorted(set(manifest) - set(missing)):
        for name in ("turns.txt", "turns_normalized.txt"):
            yield library / key / name
    print(
        "600 frozen questions, 737 glossary terms, 21 ebook sections, 1976/1977 transcripts."
    )


def main():
    files = {}
    digest = hashlib.sha256()
    raw, exam = roots()
    for path in sources(raw, exam):
        if not path.is_file() or path.is_symlink() or not path.stat().st_size:
            raise SystemExit(f"Missing or empty file: {path}")
        if path.is_relative_to(exam):
            name = (Path("stage1_eval_600") / path.relative_to(exam)).as_posix()
        else:
            name = path.relative_to(raw).as_posix()
        files[name] = path
        digest.update(
            name.encode() + b"\0" + hashlib.sha256(path.read_bytes()).digest()
        )
    fingerprint = digest.hexdigest()
    print("Source fingerprint", fingerprint)
    if (
        fingerprint
        != "f077ec681f9a868fda67b34b011140c8623036cc92775735adb311d704da05d9"
    ):
        raise SystemExit("Source bytes changed. Check against the preserved copy.")
    if len(sys.argv) == 1:
        return
    if len(sys.argv) != 2:
        raise SystemExit(
            "Optional argument: new private zip path outside the web project"
        )
    dest = Path(sys.argv[1]).resolve()
    if (
        dest.is_relative_to(Path(__file__).resolve().parents[1])
        or dest.suffix != ".zip"
    ):
        raise SystemExit("Choose a new .zip outside the web root.")
    with dest.open("xb") as out:
        os.fchmod(out.fileno(), 0o600)
        with ZipFile(out, "w", compression=ZIP_DEFLATED) as archive:
            for name, path in files.items():
                archive.write(path, name)
    with ZipFile(dest) as archive:
        if set(archive.namelist()) != set(files) or any(
            archive.read(n) != p.read_bytes() for n, p in files.items()
        ):
            raise SystemExit("Backup verification failed.")
    print("Verified", len(files), "files in", dest)


if __name__ == "__main__":
    main()
