"""Test SmartBI on the cluster through its web API, then delete the test chats.

Usage: kubectl -n smartbi exec -i deploy/smartbi -- python - < deploy/smoke_test.py
Lines starting with "##" are the result. Expected values come from the original SQLite file.
"""
import json
import threading
import time
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:7860/api/chats"


class Browser:
    cookie = None

    def call(self, path="", body=None, method=None, headers=None):
        request = urllib.request.Request(BASE + path, json.dumps(body).encode() if body else None, method=method)
        request.add_header("Content-Type", "application/json")
        for name, value in {**({"Cookie": self.cookie} if self.cookie else {}), **(headers or {})}.items():
            request.add_header(name, value)
        response = urllib.request.urlopen(request, timeout=170)
        if response.headers.get("Set-Cookie"):
            self.cookie = response.headers["Set-Cookie"].split(";")[0]
        return response.read().decode()

    def status(self, *args, **kwargs):
        try:
            self.call(*args, **kwargs)
            return 200
        except urllib.error.HTTPError as e:
            return e.code


def check(name, passed, detail=""):
    print("##", "PASS" if passed else "FAIL", "|", name, "|", detail, flush=True)


def conversation(questions):
    """questions: (question, text the answer must contain, mark of the chart or 'table' or None)"""
    browser = Browser()
    chat = json.loads(browser.call(body={"title": questions[0][0]}))["id"]
    try:
        for question, expected, form in questions:
            start = time.time()
            try:
                stream = browser.call(f"/{chat}/ask", {"question": question})
            except Exception as e:
                check(question, False, repr(e))
                continue
            events = [json.loads(line[5:]) for line in stream.splitlines() if line.startswith("data:")]
            parts = [p for e in events if not e.get("partial") for p in (e.get("content") or {}).get("parts", [])]
            answer = " ".join(p["text"] for p in parts if p.get("text") and not p.get("thought"))
            results = [(p["functionResponse"]["name"], p["functionResponse"]["response"]) for p in parts if p.get("functionResponse")]
            forms = [r.get("vega_lite", {}).get("mark", r["kind"]) for _, r in results if r.get("kind")]
            errors = [f"{n}: {r.get('message')}" for n, r in results if r.get("status") != "success"]
            errors += [str(e.get("error") or e.get("errorMessage")) for e in events if e.get("error") or e.get("errorMessage")]
            passed = all(x in answer for x in expected) and (form is None or form in forms)
            check(question, passed, f"{time.time() - start:.0f}s, shown: {forms}, tool errors: {errors}, answer: {' '.join(answer.split())[:330]}")
    finally:
        browser.call(f"/{chat}", method="DELETE")


def access():
    one, two = Browser(), Browser()
    chat = json.loads(one.call(body={"title": "private"}))["id"]
    two.call()
    check("another browser cannot open the chat", two.status(f"/{chat}") == 404)
    check("another browser does not list the chat", chat not in two.call())
    check("another browser cannot delete the chat", two.status(f"/{chat}", method="DELETE") in (200, 404) and one.status(f"/{chat}") == 200)
    check("other sites are refused", one.status(headers={"Origin": "https://example.com"}) == 403)
    root = BASE.replace("/api/chats", "")
    for path in ("/list-apps", "/run", "/apps/smartbi/users/x/sessions", "/docs", "/openapi.json"):
        try:
            code = urllib.request.urlopen(root + path, timeout=10).status
        except urllib.error.HTTPError as e:
            code = e.code
        check(f"ADK address {path} is hidden", code in (404, 405), str(code))
    one.call(f"/{chat}", method="DELETE")
    check("a deleted chat is gone", one.status(f"/{chat}") == 404)


jobs = [
    threading.Thread(target=access),
    threading.Thread(target=conversation, args=([
        ("How many orders are in the database in total?", ["99,441"], None),
        ("And how many of those were canceled?", ["625"], None)],)),
    threading.Thread(target=conversation, args=([("How did monthly revenue develop?", ["R$"], "line")],)),
    threading.Thread(target=conversation, args=([("Which product categories earn the most?", ["ealth"], "bar")],)),
]
for job in jobs:
    job.start()
for job in jobs:
    job.join()
