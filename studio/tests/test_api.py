"""Offline, two-process-role simulation with one temporary Studio database."""
import base64
import importlib.util
import io
import os
from pathlib import Path
import secrets
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image


ROOT = Path(__file__).resolve().parents[1] / "studio"
OWNER = "editor@example.test"


def load_role(role, directory):
    origin = f"https://{role}.example.test"
    spec = importlib.util.spec_from_file_location(f"studio_{role}", ROOT / "app.py")
    module = importlib.util.module_from_spec(spec)
    with patch.dict(os.environ, STUDIO_DATA=directory, STUDIO_ROLE=role, STUDIO_OWNER=OWNER,
                    STUDIO_ORIGIN=origin, REVIEW_URL="https://review.example.test/"), \
         patch.object(sys, "path", [str(ROOT), *sys.path]):
        spec.loader.exec_module(module)
    return module, origin


def jpeg():
    buf = io.BytesIO()
    Image.new("RGB", (85, 110), "green").save(buf, format="JPEG")
    return buf.getvalue()


class StudioTests(unittest.TestCase):
    def setUp(self):
        data = self.enterContext(TemporaryDirectory())
        self.server, base = load_role("admin", data)
        self.review, self.origin = load_role("review", data)
        self.admin = self.enterContext(TestClient(self.server.app, base_url=base,
            headers={"origin": base, "x-studio": "1", "tailscale-user-login": OWNER}))
        self.guest = self.client()
        self.project = self.admin.get("/api/home").json()["projects"][0]

    def client(self):
        return self.enterContext(TestClient(self.review.app, base_url=self.origin,
            headers={"origin": self.origin, "x-studio": "1"}))

    def test_review_link_on_prefixed_https_route(self):
        # The proxy strips the path prefix for both spellings of the link.
        self.review.REVIEW_URL = self.origin + "/satranc-review/"
        entry = self.guest.get("/")
        self.assertIn('src="/satranc-review/static/studio.js"', entry.text)
        self.assertIn('href="/satranc-review/static/studio.css"', entry.text)
        self.assertIn('src="static/studio.js"', self.admin.get("/").text)
        self.assertEqual(self.guest.get("/api/home").status_code, 401)

    def action(self, name, action="create"):
        result = self.admin.post("/api/users", json=dict(name=name, action=action))
        self.assertEqual(result.status_code, 200)
        return result.json()

    def login(self, client, credential):
        result = client.post("/api/login", json=credential)
        self.assertEqual(result.status_code, 200)
        client.headers.update({"authorization": "Bearer " + result.json()["token"]})
        return result.json()["change"]

    def account(self, name):
        client = self.client()
        self.assertTrue(self.login(client, self.action(name)))
        self.assertEqual(client.get("/api/home").status_code, 403)
        password = secrets.token_urlsafe(24)
        self.assertEqual(client.post("/api/password", json={"password": password}).status_code, 200)
        self.assertEqual(client.get("/api/home").status_code, 200)
        return client, dict(name=name, password=password)

    def note(self, project="reader", version=1):
        return dict(project=project, version=version, route="#/test", title="Test", frame=1.5,
                    text="Bu noktaya bakabilir miyiz?", photo="data:image/jpeg;base64," +
                    base64.b64encode(jpeg()).decode(), marks="[]", dims="85×110")

    def test_admin_identity_and_guards(self):
        for value in ["", "someone@example.test"]:
            response = self.admin.get("/api/home", headers={"tailscale-user-login": value})
            self.assertEqual(response.status_code, 403)
        for headers in ({"origin": self.origin}, {"x-studio": ""}):
            self.assertEqual(self.admin.post("/api/users", json=dict(name="user", action="create"),
                                              headers=headers).status_code, 403)
        for path in ("home", "reader", "notes/missing", "image/club.jpg"):
            self.assertEqual(self.guest.get("/api/" + path, headers={"tailscale-user-login": OWNER}).status_code, 401)
        self.assertEqual(self.guest.post("/api/login", json={"name":"nobody", "password":secrets.token_urlsafe(20)}).status_code, 401)
        self.assertIn("no-store", self.admin.get("/api/home").headers["cache-control"])

    def test_temp_password_expiry_session_reset_and_logout(self):
        first = self.action("elif")
        self.assertTrue(self.login(self.guest, first))
        self.assertEqual(self.guest.post("/api/password", json={"password":secrets.token_hex(2)}).status_code, 400)
        with patch.object(self.review, "now", return_value=self.review.now()+86401):
            self.assertEqual(self.guest.get("/api/home").status_code, 401)
            self.assertEqual(self.guest.post("/api/login", json=first).status_code, 401)
        other = self.client()
        self.login(other, first)
        credential = dict(name="elif", password=secrets.token_urlsafe(18))
        self.assertEqual(self.guest.post("/api/password", json=credential).status_code, 200)
        self.assertEqual(other.get("/api/home").status_code, 401)
        self.assertFalse(self.login(other, credential))
        self.assertEqual(other.post("/api/logout", json={}).status_code, 200)
        self.assertEqual(other.get("/api/home").status_code, 401)
        reset = self.action("elif","reset")
        self.assertEqual(self.guest.get("/api/home").status_code, 401)
        self.assertEqual(other.post("/api/login", json=credential).status_code, 401)
        self.assertTrue(self.login(other, reset))
        self.action("elif","disable")
        self.assertEqual(other.get("/api/home").status_code, 401)
        self.assertEqual(other.post("/api/login", json=reset).status_code, 401)

    def test_assignment_and_private_feedback(self):
        alice, _ = self.account("alice")
        bob, _ = self.account("bob")
        for k in ["users", "projects", "images", "notes"]:
            self.assertFalse(alice.get("/api/home").json()[k])
        self.assertEqual(alice.get("/api/reader").status_code, 200)
        pid, ver = self.project["id"], self.project["version"]
        frame = f"/api/frame/{pid}/{ver}/0"
        self.assertEqual(alice.get(frame).status_code, 404)
        payload = self.note(pid, ver)
        self.assertEqual(alice.post("/api/notes",json=payload).status_code, 404)
        users = self.admin.get("/api/home").json()["users"]
        share = dict(id=pid,version=ver,action="review",assigned=[users[0]["id"]])
        self.assertEqual(alice.post("/api/action",json=share).status_code,403)
        self.assertEqual(alice.post("/api/users",json=dict(action="disable",name="bob")).status_code,403)
        self.assertEqual(alice.post("/api/save",json=self.project).status_code,403)
        self.assertEqual(alice.get("/api/image/club.jpg").status_code,403)
        self.assertEqual(self.admin.post("/api/action",json=share).status_code,200)
        self.assertEqual(len(alice.get("/api/home").json()["projects"]),1)
        self.assertEqual(alice.get(frame).headers["content-type"],"image/jpeg")
        self.assertEqual(bob.get(frame).status_code,404)
        self.assertEqual(alice.post("/api/notes",json=dict(payload,version=ver+1)).status_code,409)
        for item in [payload,self.note()]:
            note = alice.post("/api/notes",json=item)
            self.assertEqual(note.status_code,200)
            path = "/api/notes/" + note.json()["id"]
            self.assertEqual(alice.get(path).content,self.admin.get(path).content)
            self.assertEqual(bob.get(path).status_code,404)
            reply = dict(state="done",reply="Düzeltildi.")
            self.assertEqual(alice.post(path,json=reply).status_code,403)
            self.assertEqual(self.admin.post(path,json=reply).status_code,200)
        self.assertFalse(bob.get("/api/home").json()["notes"])
        notes = alice.get("/api/home").json()["notes"]
        self.assertEqual(len(notes),2)
        self.assertTrue(all(n["reply"]=="Düzeltildi." and n["author"]=="alice" for n in notes))
        revised = self.admin.post("/api/save",json=self.project)
        self.assertEqual(revised.json()["version"],ver+1)
        self.assertFalse(alice.get("/api/home").json()["projects"])
        self.assertEqual(alice.get(frame).status_code,404)
        self.assertEqual(self.admin.post("/api/save",json=self.project).status_code,409)
        self.assertEqual(self.admin.post("/api/action",json=share).status_code,409)

    def test_upload_and_validation(self):
        self.assertEqual(self.admin.post("/api/upload",content=b"broken").status_code,400)
        name = self.admin.post("/api/upload",content=jpeg()).json()["name"]
        self.assertEqual(self.admin.get("/api/image/"+name).status_code,200)
        project = dict(self.project,format="x",caption="Merhaba",scenes=[dict(text="Örnek",duration=3,image=name)])
        self.assertEqual(self.admin.post("/api/preview",json=project).status_code,200)
        for bad in (dict(project,caption="x"*281),dict(project,title=" "),dict(project,scenes=[]),
                    dict(project,scenes=project["scenes"]*2)):
            self.assertIn(self.admin.post("/api/save",json=bad).status_code,(400,422))
        for change in [dict(text=" "),dict(photo="bad"),dict(frame=-1)]:
            self.assertIn(self.admin.post("/api/notes",json=dict(self.note(),**change)).status_code,(400,422))

if __name__=="__main__":
    unittest.main()
