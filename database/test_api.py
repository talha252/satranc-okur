# SPDX-License-Identifier: MIT
import asyncio
from contextlib import closing
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
import app

class IndexTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.old=app.DB
        app.DB=Path(tmp.name)/"test.sqlite"
        app.buckets.clear()
        with closing(sqlite3.connect(app.DB)) as c:
            c.executescript("""CREATE TABLE games(id INTEGER PRIMARY KEY,white,black,event,site,date,round,result,eco,source,url,moves);
             CREATE VIRTUAL TABLE idx USING fts5(w,b,ev,yr,eco,content='',detail=column,columnsize=0,tokenize='unicode61 remove_diacritics 2');
             CREATE TABLE counts(source,n,skipped,minyear,maxyear);
             CREATE TABLE build(updated);
             INSERT INTO counts VALUES(1,2,0,1993,1993);
             INSERT INTO build VALUES('2026-12-18');""")
            for i,(w,b) in enumerate([('Alpha','Doğan'),('Doğan','Alpha')],1):
                c.execute("insert into games values(?,?,?,?,?,?,?,?,?,?,?,?)",(i,w,b,'FIDE-Wch','Test','1993.??.??',str(i),'1-0','A01',1,'','1. d4 d5 1-0'))
                c.execute("insert into idx(rowid,w,b,ev,yr,eco) values(?,?,?,?,?,?)",(i,w,b,'FIDE-Wch Test','1993','A01'))
            c.commit()

    def tearDown(self):app.DB=self.old
    def test_lookup(self):
        query="player=dogan&opponent=alpha&year=1993&event=Fide+Wch&eco=a01"
        def result(q):return json.loads(app.api("/api/v1/search",q)[1])
        self.assertEqual(len(result(query)["items"]),2)
        self.assertTrue(result(query+'&limit=1')["more"])
        self.assertEqual(result(query+'&limit=1&offset=1')["items"][0]["id"],2)
        self.assertEqual(result("player=alpha&year=1998")["items"],[])
        self.assertEqual(len(result("white=alpha")["items"]),1)
        self.assertIn(b'CC BY 4.0',app.api('/api/v1/stats','')[1])
        self.assertEqual(app.api('/api/v1/export.pgn',query)[1].count(b'[Event '),2)
        self.assertIn(b'License',app.api('/api/v1/games/1.pgn','')[1])
        self.assertEqual(app.api('/api/v1/games/441','')[0],404)
        with closing(app.conn()) as c:
            with self.assertRaises(sqlite3.OperationalError):c.execute("DELETE FROM games")
    def test_limits(self):
        for q in ["", "player=*", "limit=3","q=a","player=a&player=b","eco=Z30",
                  "year=202","year=2020&offset=50001","year=2020&limit=101"]:
            with self.assertRaises(ValueError):app.filters(q)
        async def fetch(method,path,qs=b''):
            output=[]
            async def send(value):output.append(value)
            await app.app(dict(type="http",path=path,method=method,headers=[],query_string=qs),None,send)
            return output[0]["status"]
        self.assertEqual(asyncio.run(fetch('POST','/api/v1/search')),405)
        self.assertEqual(asyncio.run(fetch('GET','/api/v1/search',b'limit=400')),400)
        self.assertEqual(asyncio.run(fetch('GET','/app.py')),404)
        self.assertEqual(asyncio.run(fetch('HEAD','/')),200)
        self.assertFalse(all(app.permit('test',10) for i in range(12)))

if __name__=="__main__":unittest.main()
