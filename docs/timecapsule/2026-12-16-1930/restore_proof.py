"""Verify the reviewed proof from a Sites checkout or tar. Never overwrite."""
import sys, hashlib, gzip, getpass, tarfile, os
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
def require(ok,label):
 if not ok: raise ValueError(label)
def restore(src,out,key):
 hashes=Path(__file__).with_name('proof.sha256').read_text().splitlines()
 expected={name:digest for digest,name in (line.split() for line in hashes)}
 require(len(expected)==10,'manifest')
 if src.is_dir():
  parts={name:(src/name).read_bytes() for name in expected}
 else:
  with tarfile.open(src) as tf:
   entries=[e for e in tf if not e.isdir()]
   require(len(entries)==10 and all(e.isfile() and e.name in expected and e.size<10000000 for e in entries),'archive')
   parts={e.name:tf.extractfile(e).read() for e in entries}
 for name,h in expected.items():require(hashlib.sha256(parts[name]).hexdigest()==h,name)
 aes=AESGCM(hashlib.sha256(key.encode()).digest())
 data=[]
 for i in range(8):
  b=parts[f'dist/part{i}.bin']
  data.append(aes.decrypt(b[:12],b[12:],bytes([i])))
 raw=gzip.decompress(b''.join(data))
 require(hashlib.sha256(raw).hexdigest()=='5f77a59d749ee7b611d0fd5ba8fbf0e11248a767f7ca73aed572e1e21f2f5e87','HTML')
 with out.open('xb') as f:f.write(raw)
 print('PASS',len(raw))
if __name__=='__main__':
 os.umask(0o077)
 restore(Path(sys.argv[1]),Path(sys.argv[2]),getpass.getpass('確認コード > ').strip())
