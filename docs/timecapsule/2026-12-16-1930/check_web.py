"""Check a restored local server only. Python 3.10+"""
import csv,sys,re,hashlib
from http.client import HTTPConnection
from pathlib import Path
d=Path(__file__).parent
def get(path):
 c=HTTPConnection('127.0.0.1',int(sys.argv[1]),timeout=30)
 c.request("GET",path)
 r=c.getresponse()
 body=r.read()
 c.close()
 return r.status,r.getheader("location"),body
w=csv.writer(sys.stdout)
w.writerow(['round','path','status','lang','works','result'])
failed=0
for n in range(1,4):
 for path,status,lang,num in csv.reader((d/'routes.csv').open()):
  code,loc,body=get(path)
  ids=len(set(re.findall(rb'id="work-([^"]+)"',body)))
  ok=code==int(status) and (not lang or (f'lang="{lang}"'.encode() in body and ids==int(num)))
  w.writerow([n,path,code,lang,ids,'FAIL' if not ok else 'CHECK REDIRECT' if code==307 and not loc else 'PASS'])
  failed+=int(not ok)
 for row in csv.DictReader((d/'gallery.csv').open()):
  code,loc,body=get(row['path'])
  ok=code==200 and hashlib.sha256(body).hexdigest()==row['sha256']
  w.writerow([n,row['path'],code,'','','PASS' if ok else 'FAIL'])
  failed+=int(not ok)
sys.exit(bool(failed))
