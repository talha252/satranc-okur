from playwright.sync_api import sync_playwright
import os,sys,subprocess,time,secrets,tempfile,traceback
from pathlib import Path
top=Path(__file__).resolve().parents[1]
out=top/'tmp';out.mkdir(exist_ok=True)
test_owner=secrets.token_hex(16)
test_name='reviewer.'+secrets.token_hex(4)
servers=[]
def click(p,k):p.locator(f'[data-do="{k}"]:visible').first.click()
def snap(p,name):
 p.wait_for_timeout(450)
 p.screenshot(path=str(out/(name+'.png')))
 print(name, p.evaluate('document.documentElement.scrollWidth-innerWidth'),flush=True)
def send(p,title):
 p.wait_for_selector('.paint canvas')
 c=p.locator('.paint canvas').bounding_box()
 p.mouse.move(c['x']+40,c['y']+60);p.mouse.down();p.mouse.move(c['x']+120,c['y']+105,steps=12);p.mouse.up()
 p.fill('#notetext',title)
 snap(p,'mark'+str(len(title)))
 p.click('#sendnote')
 p.wait_for_selector('.annotator',state='hidden')
with tempfile.TemporaryDirectory() as data,sync_playwright() as pw:
 try:
  for port,role in [(8070,'admin'),(8071,'review')]:
   servers.append(subprocess.Popen([sys.executable,'-m','uvicorn','app:app','--port',str(port),'--no-access-log'],cwd=top/'studio',env=dict(os.environ,STUDIO_ROLE=role,STUDIO_OWNER=test_owner,STUDIO_DATA=data,STUDIO_ORIGIN=f'http://127.0.0.1:{port}', REVIEW_URL='https://example.invalid/satranc-review/')))
   from urllib.request import urlopen
   from urllib.error import HTTPError
   for _ in range(80):
    if servers[-1].poll() is not None: raise RuntimeError('Yerel test portu kullanılamıyor.')
    try:
     with urlopen(f'http://127.0.0.1:{port}/',timeout=1): break
    except HTTPError as exc:
     if role=='admin' and exc.code==403: break
     raise
    except OSError:time.sleep(.1)
   else:raise RuntimeError('Yerel test sunucusu başlatılamadı.')
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
  a=browser.new_page(viewport=dict(width=1350,height=900),extra_http_headers={'Tailscale-User-Login':test_owner})
  b=browser.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True)
  for p in [a,b]:
   p.on('pageerror',lambda e:print('ERROR',e))
   p.on('console',lambda m:print('CONSOLE',m.text[:120]) if m.type=='error' else None)
   p.set_default_timeout(8000)
  a.goto('http://127.0.0.1:8070/')
  snap(a,'desk')
  a.set_viewport_size(dict(width=390,height=844));snap(a,'mobile')
  a.set_viewport_size(dict(width=1350,height=900))
  click(a,'nav:users');click(a,'adduser');a.fill('#username',test_name);click(a,'create')
  pw1=a.input_value('#credentials').split('parola: ')[1]
  click(a,'close');click(a,'invite')
  a.fill('[name=help]','Sorumlu · Bu mesaja yanıt ver')
  a.fill('[name=alternate]','Diğer kişi · Özelden yaz')
  a.click('#invite [type=submit]')
  msg=a.input_value('#invitation textarea')
  assert 'Son hamleden önce' in msg and 'https:' not in msg and pw1 not in msg
  a.select_option('[name=person]',index=1)
  assert a.locator('[name=item] option').count()==1
  assert not a.locator('#invitation textarea').count()
  click(a,'close');click(a,'nav:home');a.locator('.tile').first.click()
  click(a,'share');a.locator('input[name=assign]').check();click(a,'assign')
  a.wait_for_selector('dialog',state='hidden')
  snap(a,'studio')
  click(a,'nav:users');click(a,'invite')
  a.select_option('[name=person]',index=1)
  assert a.locator('[name=item] option').count()==2
  a.select_option('[name=item]',index=1)
  a.fill('[name=help]','Örnek yardım kişisi')
  a.click('#invite [type=submit]')
  msg=a.input_value('#invitation textarea')
  assert 'https://example.invalid/satranc-review/' in msg and 'Sürüm' in msg and test_name in msg and pw1 not in msg
  click(a,'close')
  b.goto('http://127.0.0.1:8071/')
  snap(b,'login')
  b.click('.joinhint summary')
  assert '24 saat' in b.locator('.joinhint').inner_text()
  b.fill('[name=user]',test_name);b.fill('[name=pw]',pw1);b.locator('form button').click()
  password=secrets.token_urlsafe(24)
  b.fill('[name=again]',password);b.fill('[name=pw]',password);b.locator('form button').click()
  b.wait_for_selector('.tile');snap(b,'review')
  click(b,'guide');b.locator('.team summary').first.click()
  assert 'Gönder' in b.locator('.team details').first.inner_text()
  assert b.locator('[data-do=invite]').count()==0
  assert b.evaluate('document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth')
  click(b,'close')
  b.locator('.tile').first.click();b.wait_for_selector('#still[src]');snap(b,'view')
  click(b,'mark');send(b,'Sahneye not.')
  click(b,'nav:reader')
  embedded=b.frame_locator('.readerPage iframe')
  embedded.locator('.cover .cta').click()
  b.wait_for_timeout(850)
  click(b,'capture')
  b.locator('.ann-title').filter(has_text='Mar del Plata').wait_for()
  send(b,'Kapak yazısı hakkında not.')
  click(b,'exitreader')
  click(a,'nav:notes');a.wait_for_selector('.item');snap(a,'notes')
  assert a.locator('.item').count()==2
  a.locator('.item').first.click()
  a.get_by_text('Okur 0.9.0',exact=False).first.wait_for()
  a.fill('#reply','Düzeltildi.');a.select_option('#state','done');a.locator('[data-do^=answer]').click()
  b.wait_for_timeout(500);click(b,'nav:notes');b.locator('.item').first.click();b.get_by_text('Düzeltildi.').wait_for();snap(b,'responded')
  click(a,'nav:media');click(a,'new')
  a.fill('#title','Yeni içerik');a.fill('[data-text="0"]','Örnek');a.fill('[data-sec="0"]','2')
  a.wait_for_selector('#proof[src]');snap(a,'editor')
  click(a,'save');click(a,'phase:render')
  a.wait_for_selector('[data-do="download:video.mp4"]',timeout=55000)
  a.wait_for_function('document.querySelector("video").readyState>0')
  click(a,'mark');send(a,'Video notu')
  print('FLOW PASS')
 except Exception:
  traceback.print_exc()
  raise
 finally:
  for s in servers:s.terminate();s.wait()
