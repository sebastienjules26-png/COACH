#!/usr/bin/env python3
"""Écrit des documents JSON dans le Firestore de COACH (compte de synchro).

Usage : python3 scripts/push.py chemin/doc=fichier.json [chemin/doc2=fichier2.json ...]
        python3 scripts/push.py --read chemin/collection   (affiche les documents)
Variables : COACH_SYNC_EMAIL, COACH_SYNC_PASSWORD. Aucune donnée n'est écrite dans le dépôt.
"""
import json, os, sys, urllib.request, urllib.error

API_KEY = "AIzaSyBolkiTJVYobQSnkUFEmbyAmPLWhXUFsHk"
PROJECT = "coach-15d62"
BASE = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents"


def http(url, data=None, method=None, token=None):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, method=method or ("POST" if body else "GET"))
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"Erreur {e.code} sur {url.split('?')[0]} : {e.read().decode()[:300]}")


def login():
    email, pwd = os.environ.get("COACH_SYNC_EMAIL"), os.environ.get("COACH_SYNC_PASSWORD")
    if not email or not pwd:
        sys.exit("COACH_SYNC_EMAIL / COACH_SYNC_PASSWORD manquants dans l'environnement.")
    r = http("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + API_KEY,
             {"email": email, "password": pwd, "returnSecureToken": True})
    return r["idToken"]


def enc(v):
    if v is None: return {"nullValue": None}
    if isinstance(v, bool): return {"booleanValue": v}
    if isinstance(v, int): return {"integerValue": str(v)}
    if isinstance(v, float): return {"doubleValue": v}
    if isinstance(v, str): return {"stringValue": v}
    if isinstance(v, list): return {"arrayValue": {"values": [enc(x) for x in v]}}
    if isinstance(v, dict): return {"mapValue": {"fields": {k: enc(x) for k, x in v.items()}}}
    return {"stringValue": str(v)}


def dec(v):
    (t, x), = v.items()
    if t == "integerValue": return int(x)
    if t == "arrayValue": return [dec(i) for i in x.get("values", [])]
    if t == "mapValue": return {k: dec(i) for k, i in x.get("fields", {}).items()}
    if t == "nullValue": return None
    return x


def main(args):
    tok = login()
    if args and args[0] == "--read":
        r = http(f"{BASE}/{args[1]}?pageSize=300", token=tok)
        out = [{"id": d["name"].rsplit("/", 1)[1], **{k: dec(v) for k, v in d.get("fields", {}).items()}} for d in r.get("documents", [])]
        print(json.dumps(out, ensure_ascii=False, indent=1))
        return
    for a in args:
        path, f = a.split("=", 1)
        data = json.load(open(f))
        http(f"{BASE}/{path}", {"fields": {k: enc(v) for k, v in data.items()}}, method="PATCH", token=tok)
        print("ok", path)


if __name__ == "__main__":
    main(sys.argv[1:])
