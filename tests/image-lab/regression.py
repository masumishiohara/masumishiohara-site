"""Run selected PR34 tests on generated JPEGs in a disposable copy only."""
import hashlib, json, os, shutil, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image
here = Path(__file__).resolve().parent
src = Path(sys.argv[1]).resolve() / 'tests/isolated'
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    work = root/'tests/isolated'
    work.mkdir(parents=True)
    for name,digest in json.loads((here/'pins.json').read_text()).items():
        raw = (src/name).read_text().rstrip('\n')
        if hashlib.sha256(raw.encode()).hexdigest()!=digest:
            raise SystemExit('Unexpected source: '+name)
        (work/name).write_text(raw+'\n')
    photos = root/'public/gallery/black-ground-botanical-works'
    photos.mkdir(parents=True)
    for f,color in [('001.jpg','ivory'),('009.jpg','navy')]:
        Image.new('RGB',(320,240),color).save(photos/f)
    def cut(file, end, omit):
        path=work/file
        data=path.read_text().split(end)[0]
        path.write_text('\n'.join(line for line in data.splitlines() if line not in omit)+'\n')
    cut('test_blob.py','class BlobEditor(',['import test_editor','from test_restart import worker'])
    tests=['test_blob.Storage']
    if '--storage-only' in sys.argv:
        cut('private_blob.py','class BlobGate(',['from editor_contract import EditorGate'])
        p=work/'test_blob.py'
        p.write_text(p.read_text().replace('import BlobGate, BlobVault','import BlobVault'))
    else:
        tests+=['test_lab','test_restart']
    env=dict(PATH=os.environ['PATH'],HOME=tmp,VISUAL_LAB='isolated-test',PYTHONDONTWRITEBYTECODE='1')
    if os.getenv('LAB_DEPS'): env['PYTHONPATH']=os.environ['LAB_DEPS']
    subprocess.run([sys.executable,'-m','unittest','-v',*tests],cwd=work,env=env,check=True)
