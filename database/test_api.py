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

    def add_edition(self):
        with closing(sqlite3.connect(app.DB)) as c:
            c.executescript("""CREATE TABLE edition(parent TEXT,first_new INTEGER);
                INSERT INTO edition VALUES('2026-12-18',3);
                UPDATE build SET updated='edition-2';
                INSERT INTO counts VALUES(3,2,1,2008,2019);""")
            for i,year,source in ((3,'2008',"Lumbra's Gigabase"),(4,'2019','OlimpBase')):
                c.execute("insert into games values(?,?,?,?,?,?,?,?,?,?,?,?)",
                    (i,'Alpha','Doğan','GM','Test',year+'.01.01','1','1-0','C20',3,
                     source,'1. e4 e5 1-0'))
                c.execute("insert into idx(rowid,w,b,ev,yr,eco) values(?,?,?,?,?,?)",
                    (i,'Alpha','Doğan','GM Test',year,'C20'))
            c.commit()

    def fetch(self,suffix,agent='Satranc-Okur/0.8.0'):
        async def run():
            path,_,query=suffix.partition('?')
            messages=[]
            async def send(msg):messages.append(msg)
            await app.app(dict(type="http",path="/api/v1/"+path,method="GET",
                               headers=[(b'user-agent',agent.encode())],query_string=query.encode()),None,send)
            res,body=messages
            self.assertIn((b'vary',b'User-Agent'),res['headers'])
            raw=body['body'].decode()
            return res['status'],raw if res['status']==200 and path.endswith('.pgn') else json.loads(raw)
        return asyncio.run(run())

    def test_edition_compatibility(self):
        old='Satranc-Okur'
        status,initial=self.fetch('stats',old)
        self.assertEqual((status,initial['count']),(200,2))
        self.assertEqual(self.fetch('stats'),(status,initial))
        self.assertNotIn('parent',initial)
        self.add_edition()
        self.assertEqual(self.fetch('stats',old),(status,initial))
        data=self.fetch('stats')[1]
        self.assertEqual((data['count'],data['updated'],data['parent'],data['first_new']),
                         (4,'edition-2',initial['updated'],3))
        self.assertEqual(data['sources'][-1]['years'],[2008,2019])
        self.assertEqual(self.fetch('stats','Mozilla/5.0')[1],data)
        for query,expected in [('player=alpha',[2,1]),('player=alpha&opponent=dogan&year=1993',[1,2]),
                               ('player=alpha&opponent=dogan&year=2019',[])]:
            result=self.fetch('search?'+query,old)[1]
            self.assertEqual([row['id'] for row in result['items']],expected)
        old_page=self.fetch('search?player=alpha&offset=1&limit=1',old)[1]
        self.assertFalse(old_page['more'])
        self.assertEqual(old_page['items'][0]['id'],1)
        self.assertEqual(self.fetch('games/3',old)[0],404)
        self.assertEqual(self.fetch('games/4.pgn',old)[0],404)
        self.assertEqual(self.fetch('games/2.pgn',old)[0],200)
        self.assertEqual(self.fetch('export.pgn?year=2008',old)[0],404)
        self.assertEqual(self.fetch('export.pgn?player=alpha',old)[1].count('[Event '),2)
        self.assertEqual(self.fetch('export.pgn?player=alpha')[1].count('[Event '),4)

    def test_gaby(self):
        self.add_edition()
        credit='Based on Gaby © Yosha Iglesias, gaby.tribychess.org'
        url='https://gaby.tribychess.org/'
        license_url='https://creativecommons.org/licenses/by-nc/4.0/'
        for i,year,source in ((3,'2008',"Lumbra's Gigabase"),(4,'2019','OlimpBase')):
            query='player=dogan&opponent=alpha&year='+year
            row=self.fetch('search?'+query)[1]['items'][0]
            self.assertEqual((row['id'],row['source']),(i,credit))
            detail=self.fetch('games/'+str(i))[1]
            self.assertEqual((detail['source_url'],detail['license_url'],detail['license'],detail['original_source']),
                             (url,license_url,'CC BY-NC 4.0',source))
            pgn=detail['pgn']
            self.assertEqual(self.fetch('export.pgn?'+query)[1],pgn)
            self.assertEqual(self.fetch('games/'+str(i)+'.pgn')[1],pgn)
            for tag,value in (('Source',credit),('SourceURL',url),('License',license_url),('OriginalSource',source)):
                self.assertIn(f'[{tag} "{value}"]\n',pgn)

    def test_credit_safety(self):
        self.add_edition()
        with closing(sqlite3.connect(app.DB)) as c:
            c.execute('UPDATE games SET url=? WHERE id=3',
                      ('https://lichess.org/broadcast/example"]\r\n[Site "forged"]\u2028\\',))
            c.commit()
        game=self.fetch('games/3')[1]
        self.assertEqual(game['source_url'],'https://gaby.tribychess.org/')
        self.assertEqual(game['pgn'].count('\n[Site '),1)
        self.assertEqual(len(game['original_source'].splitlines()),1)
        self.assertIn(r'[Site \"forged\"]',game['pgn'])

    def test_championship_credit(self):
        self.add_edition()
        with closing(sqlite3.connect(app.DB)) as c:
            c.executescript("""INSERT INTO counts VALUES(4,1,0,2013,2013);
                INSERT INTO games VALUES(5,'Carlsen','Anand','World Championship','Chennai',
                    '2013.11.22','10','1/2-1/2','B51',4,'Lichess','1. e4 c5 1/2-1/2');
                INSERT INTO idx(rowid,w,b,ev,yr,eco) VALUES(5,'Carlsen','Anand','World Championship Chennai','2013','B51');""")
        expected='Based on Gaby © Yosha Iglesias, gaby.tribychess.org · Lichess'
        query='player=Carlsen&opponent=Anand&year=2013'
        stats=self.fetch('stats')[1]
        self.assertEqual((stats['first_new'],stats['count'],stats['sources'][-1]['name']),(3,5,expected))
        self.assertEqual(self.fetch('search?'+query)[1]['items'][0]['source'],expected)
        game=self.fetch('games/5')[1]
        self.assertEqual((game['original_source'],game['license']),('Lichess','CC BY-SA 4.0'))
        self.assertEqual(game['source_url'],'https://gaby.tribychess.org/methods/')
        self.assertEqual(game['license_url'],'https://creativecommons.org/licenses/by-sa/4.0/')
        self.assertEqual(game['pgn'],self.fetch('export.pgn?'+query)[1])
        self.assertIn('[OriginalSource "Lichess"]',game['pgn'])
        self.assertIn(f'[Source "{expected}"]',game['pgn'])
        self.assertEqual(self.fetch('games/5','Satranc-Okur')[0],404)
        self.assertEqual(self.fetch('stats','Satranc-Okur')[1]['count'],2)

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
    def test_public_browser_assets(self):
        self.assertEqual(app.ASSETS["/"][0],app.ASSETS["/index.html"][0])
        self.assertEqual(sum(path.endswith(".png") for path in app.ASSETS),12)
        self.assertNotIn(b"source.zip",app.ASSETS["/"][0])
        self.assertIn(b"api/v1/stats",app.ASSETS["/"][0])
        self.assertFalse(any(key.endswith((".zip",".db",".py")) for key in app.ASSETS))
        async def check():
            messages=[]
            async def send(message):messages.append(message)
            await app.app(dict(type="http",path="/api/v1/stats",method="GET",query_string=b"",
                               client=("127.0.0.1",1),headers=[(b"x-forwarded-for",b"192.0.2.1")]),None,send)
            self.assertEqual(messages[0]["status"],200)
            self.assertEqual(set(app.buckets),{"127.0.0.1"})
        asyncio.run(check())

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
