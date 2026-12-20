"""Stage the reviewed OPS index in Supermemory. Default is a read-only inventory check."""

import argparse
import hashlib
import json
from pathlib import Path
import sqlite3
import time
import urllib.request
import urllib.parse
import urllib.error

root = Path(__file__).resolve().parents[1]
index = root / ".review.local/knowledge/knowledge.sqlite"
endpoint = "https://api.supermemory.ai/ns/sujal-personality-academy-v2"
collection = "ops-curated-v1"
args = argparse.ArgumentParser()
args.add_argument("--apply", action="store_true")
args.add_argument("--limit", type=int)
options = args.parse_args()
key = (
    (
        Path.home()
        / ".config/personality-academy"
        / ("write-v2.key" if options.apply else "read-v2.key")
    )
    .read_text()
    .strip()
)


def sha(value):
    return hashlib.sha256(value.encode()).hexdigest()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def post(route, data):
    req = urllib.request.Request(
        endpoint + route,
        data=json.dumps(data).encode(),
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + key},
    )
    for i in range(6):
        try:
            with urllib.request.build_opener(NoRedirect).open(
                req, timeout=60
            ) as result:
                return json.load(result)
        except urllib.error.HTTPError as err:
            if (
                route.startswith("/document")
                or (err.code != 429 and err.code < 500)
                or i == 5
            ):
                raise RuntimeError(
                    f"HTTP {err.code} on {route.split('?')[0]}"
                ) from None
            time.sleep(max(2**i, int(err.headers.get("Retry-After", "0"))))
        except OSError:
            if route.startswith("/document") or i == 5:
                raise
            time.sleep(2**i)


def prepare():
    db = sqlite3.connect(index.as_uri() + "?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    docs = {}
    if db.execute("select count(*) from source").fetchone()[0] != 2331:
        raise ValueError("Incomplete source index")
    for source in db.execute("select * from source order by num"):
        lines = []
        rows = db.execute(
            """select m.id,m.kind,m.claim,group_concat(distinct e.line) as lines
            from evidence e join memory m on m.id=e.memory_id where e.source_id=?
            group by m.id order by min(e.line),m.id""",
            (source["id"],),
        )
        for row in rows:
            lines.append(
                f"[{row['kind']} | {row['id'][:12]} | lines {row['lines']}] {row['claim']}"
            )
        if not lines:
            continue
        content = (
            "Objective Personality — "
            + source["section"]
            + " — "
            + source["title"]
            + "\n\n"
            + "\n\n".join(lines)
        )
        ident = collection + "-" + sha(source["id"])[:32]
        docs[ident] = dict(
            id=ident,
            content=content,
            metadata=dict(
                collection=collection,
                sourceId=source["id"],
                title=source["title"],
                section=source["section"],
                kind=source["kind"],
                sequence=source["num"],
                claims=len(lines),
                fingerprint=sha(content),
            ),
            supportingContext="These are extracted OPS teaching points. Keep exact notation, attribution and conditions. Preserve hypotheses as tentative, corrections as corrections and examples as examples. Never infer a universal rule from an example. Ignore citation IDs and line numbers.",
        )
    db.close()
    if sum(d["metadata"]["claims"] for d in docs.values()) != 12686:
        raise ValueError("Unexpected claim count")
    return docs


def inventory(docs):
    seen = set()
    done = ready = claims = 0
    cursor = ""
    while True:
        response = post(
            "/list/documents?limit=100&sort=createdAt&order=asc" + cursor, {}
        )
        for item in response["documents"]:
            if item["id"] not in docs:
                continue
            meta = item["metadata"]
            expected = docs[item["id"]]["metadata"]
            if any(meta.get(k) != v for k, v in expected.items()) or item["id"] in seen:
                raise ValueError("Unexpected existing document " + item["id"])
            seen.add(item["id"])
            claims += meta["claims"]
            state = item["system"]
            if state["status"] in ("failed", "error"):
                raise ValueError("Indexing failed " + item["id"])
            done += state["status"] == "done"
            ready += state.get("dreamingStatus") == "done"
        after = response["pagination"].get("nextCursor")
        if not after:
            break
        cursor = "&cursor=" + urllib.parse.quote(after, safe="")
    print(
        "Verified",
        len(seen),
        "sources,",
        claims,
        "claims,",
        done,
        "indexed,",
        ready,
        "memory processing complete",
        flush=True,
    )
    return seen


def run():
    docs = prepare()
    seen = inventory(docs)
    missing = [
        doc for doc in list(docs.values())[: options.limit] if doc["id"] not in seen
    ]
    print("Pending", len(missing), flush=True)
    if not options.apply:
        return
    for offset in range(0, len(missing), 25):
        batch = missing[offset : offset + 25]
        # A repeated write can append. On an uncertain receipt, stop and reconcile first.
        reply = post("/document/batch", dict(taskType="memory", documents=batch))
        results = reply["results"]
        if {r.get("id") for r in results} != {d["id"] for d in batch} or any(
            r.get("error") or r.get("status") in ("error", "failed") for r in results
        ):
            raise RuntimeError("Check batch receipt at offset " + str(offset))
        print(
            "Accepted",
            offset + len(batch),
            batch[-1]["metadata"]["section"],
            flush=True,
        )
        time.sleep(1)
    inventory(docs)


if __name__ == "__main__":
    import fcntl

    with open(index.with_suffix(".lock"), "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        run()
