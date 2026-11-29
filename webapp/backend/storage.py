"""Versioned SQLite source, DuckDB analytics and Chroma retrieval snapshots."""
import json
import os
import sqlite3
import uuid
from contextlib import contextmanager
from functools import lru_cache
from pathlib import Path

import chromadb
import duckdb
from chromadb.config import Settings
from chromadb.utils.embedding_functions import DefaultEmbeddingFunction

DEFAULT_ROOT = Path(__file__).resolve().parents[1] / "data"
MODEL = "all-MiniLM-L6-v2"


def data_root():
    return Path(os.environ.get("NEWS_DATA_DIR", DEFAULT_ROOT)).resolve()


def active(root):
    manifest = json.loads((Path(root) / "current.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    if len(version) != 32 or any(c not in "0123456789abcdef" for c in version):
        raise ValueError("Invalid data version")
    return Path(root) / version, manifest


@contextmanager
def sqlite_read(directory):
    db=sqlite3.connect((directory / "articles.sqlite3").as_uri() + "?mode=ro", uri=True)
    try:yield db
    finally:db.close()


def read_atlas(root):
    directory, manifest = active(root)
    with sqlite_read(directory) as db:
        metadata = json.loads(db.execute("SELECT value FROM metadata WHERE key='atlas'").fetchone()[0])
        metadata["articles"] = [json.loads(row[0]) for row in db.execute("SELECT payload FROM articles ORDER BY date DESC, id")]
    return metadata, manifest


def analytics(root):
    directory, manifest = active(root)
    with duckdb.connect(str(directory / "analytics.duckdb"), read_only=True) as db:
        monthly = db.execute("SELECT substr(date,1,7) AS month,count(*) AS articles FROM articles GROUP BY month ORDER BY month DESC").fetchall()
        categories = db.execute("SELECT category,count(DISTINCT article_id) FROM article_tags GROUP BY category ORDER BY 2 DESC").fetchall()
        organizations = db.execute("SELECT name,count(DISTINCT article_id) FROM article_entities GROUP BY name ORDER BY 2 DESC,name").fetchall()
    return {"version":manifest["version"], "monthly":[{"month":m,"articles":n} for m,n in monthly], "categories":[{"category":c,"articles":n} for c,n in categories], "organizations":[{"name":c,"articles":n} for c,n in organizations]}


@lru_cache(maxsize=2)
def collection(directory):
    client = chromadb.PersistentClient(path=str(Path(directory) / "chroma"), settings=Settings(anonymized_telemetry=False))
    return client.get_collection("articles", embedding_function=DefaultEmbeddingFunction())


def search(root, query, months=None, limit=10):
    directory, manifest = active(root)
    store = collection(str(directory))
    if store.count() == 0:
        return {"version":manifest["version"],"results":[]}
    options = {"where":{"month":{"$in":months}}} if months else {}
    matches = store.query(query_texts=[query], n_results=min(limit,store.count()), include=["distances"], **options)
    with sqlite_read(directory) as db:
        results=[]
        for article_id, distance in zip(matches["ids"][0], matches["distances"][0]):
            row=db.execute("SELECT payload FROM articles WHERE id=?",(article_id,)).fetchone()
            if row: results.append({"article":json.loads(row[0]),"distance":distance})
    return {"version":manifest["version"],"model":MODEL,"results":results}


def publish(atlas, root, embedding_function=None):
    root=Path(root).resolve();root.mkdir(parents=True,exist_ok=True)
    lock=root/'index.lock'
    handle=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY)
    try:
        os.write(handle,str(os.getpid()).encode())
        return _publish(atlas,root,embedding_function)
    finally:
        os.close(handle);lock.unlink()


def _publish(atlas, root, embedding_function=None):
    """Build isolated snapshots; only publish the pointer after all stores succeed.

    A single indexing process should own this operation. Old versions are retained
    so requests holding the previous version can complete without file replacement.
    """
    root=Path(root).resolve(); root.mkdir(parents=True,exist_ok=True)
    version=uuid.uuid4().hex; directory=root/version; directory.mkdir()
    articles=atlas["articles"]
    if len({a["id"] for a in articles}) != len(articles):
        raise ValueError("Duplicate article IDs")
    metadata={key:atlas[key] for key in ("month","files","taxonomy")}
    with sqlite3.connect(directory/"articles.sqlite3") as db:
        db.executescript("""
        CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
        CREATE TABLE articles(id TEXT PRIMARY KEY,date TEXT NOT NULL,title TEXT NOT NULL,payload TEXT NOT NULL);
        CREATE INDEX articles_date ON articles(date);
        CREATE TABLE article_tags(article_id TEXT,category TEXT,subgroup TEXT,PRIMARY KEY(article_id,category,subgroup));
        CREATE TABLE entities(id TEXT PRIMARY KEY,name TEXT,kind TEXT);
        CREATE TABLE article_entities(article_id TEXT,entity_id TEXT,evidence TEXT,PRIMARY KEY(article_id,entity_id));
        """)
        db.execute("INSERT INTO metadata VALUES('atlas',?)",(json.dumps(metadata,ensure_ascii=False),))
        for a in articles:
            db.execute("INSERT INTO articles VALUES(?,?,?,?)",(a["id"],a["date"],a["title"],json.dumps(a,ensure_ascii=False)))
            db.executemany("INSERT OR IGNORE INTO article_tags VALUES(?,?,?)",[(a["id"],t["cat"],t["group"]) for t in a["tags"]])
            for e in a.get("organizations",[]):
                db.execute("INSERT OR IGNORE INTO entities VALUES(?,?,?)",(e["id"],e["title"],e["kind"]))
                db.execute("INSERT OR IGNORE INTO article_entities VALUES(?,?,?)",(a["id"],e["id"],e.get("evidence","")))
        db.commit()
        with duckdb.connect(str(directory/"analytics.duckdb")) as analytics_db:
            for table, schema, query in [
                ("articles","id VARCHAR,date VARCHAR,title VARCHAR","SELECT id,date,title FROM articles"),
                ("article_tags","article_id VARCHAR,category VARCHAR,subgroup VARCHAR","SELECT * FROM article_tags"),
                ("article_entities","article_id VARCHAR,name VARCHAR,kind VARCHAR","SELECT a.article_id,e.name,e.kind FROM article_entities a JOIN entities e ON a.entity_id=e.id")]:
                analytics_db.execute(f"CREATE TABLE {table}({schema})")
                rows=db.execute(query).fetchall()
                if rows:analytics_db.executemany(f"INSERT INTO {table} VALUES(?,?,?)",rows)
    print(f"SQLite and DuckDB saved: {len(articles)} articles",flush=True)
    client=chromadb.PersistentClient(path=str(directory/"chroma"),settings=Settings(anonymized_telemetry=False))
    ef=embedding_function or DefaultEmbeddingFunction()
    store=client.create_collection("articles",embedding_function=ef,metadata={"model":MODEL,"version":version})
    for start in range(0,len(articles),32):
        batch=articles[start:start+32]
        store.add(ids=[a["id"] for a in batch],documents=[a["title"]+"\n"+a["text"] for a in batch],metadatas=[{"month":a["date"][:7],"date":a["date"],"article_id":a["id"]} for a in batch])
        print(f"Chroma indexed {min(start+32,len(articles))}/{len(articles)}",flush=True)
    if store.count()!=len(articles):raise RuntimeError("Incomplete Chroma index")
    manifest={"version":version,"articles":len(articles),"embedding_model":MODEL}
    temp=root/f"current-{version}.tmp"
    temp.write_text(json.dumps(manifest),encoding="utf-8")
    os.replace(temp,root/"current.json")
    return manifest
