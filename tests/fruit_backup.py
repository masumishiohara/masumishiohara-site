"""Fresh local profiles. Only synthetic test revisions go through the UI."""
import shutil,sys,tempfile,secrets
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
url='http://127.0.0.1:'+str(int(sys.argv[1]))+'/ja/kanri-demo/visual/multi'
key=secrets.token_hex(24)
def visit(b):
    t=b.new_page(); t.set_viewport_size({'width':1360,'height':960})
    t.on('dialog',lambda d:d.accept())
    t.goto(url)
    expect(t.locator('select').first).to_be_enabled(timeout=30000)
    t.locator('select').first.select_option('MS-CS-003')
    expect(t.locator('[data-book=fruit]').first).to_be_enabled()
    return t
def save(t):
    t.get_by_text('下書きを保存',exact=True).click()
    return t.locator('main [role=status]')
def restore(t,path,password):
    t.locator('input[type=file]').last.set_input_files(path)
    t.locator('input[type=password]').fill(password)
    t.get_by_text('照合して復元').click()
    return t.locator('main [role=status]')
def compare(t,name):
    t.get_by_text('左右で比較する').click()
    t.get_by_text('390px',exact=True).click()
    for j in range(2):
        target=t.frame_locator('iframe').nth(j).locator('[data-preview=target]')
        expect(target).to_be_visible(timeout=30000)
        target.evaluate('e=>e.scrollIntoView({block:"center"})')
    t.wait_for_timeout(500)
    t.locator('iframe').first.evaluate('e=>e.parentElement.parentElement.parentElement.parentElement.scrollIntoView({block:"center"})')
    t.wait_for_timeout(300)
    t.locator('iframe').first.locator('../../../..').screenshot(path=str(Path(sys.argv[2])/(name+'.png')))
    t.get_by_text('比較を閉じる').click()
with tempfile.TemporaryDirectory() as root,sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=shutil.which('chromium'))
    a=b.new_context()
    t=visit(a)
    peer=visit(a)
    fields=['架空果実','試験品種','表示確認用の架空キャプションです。','Example fruit','Test cultivar','Fictional caption for layout testing only.']
    compare(t,'before')
    for n,value in enumerate(fields):t.locator('textarea[data-book]').nth(n).fill(value)
    latin=t.get_by_placeholder('原本どおりに入力')
    latin.fill('<i>Unclosed')
    expect(save(t)).to_contain_text('形式')
    latin.fill('<i>Test</i> × <i>specimen</i> ‘Example’')
    expect(save(t)).to_contain_text('保存しました')
    peer.locator('textarea[data-book]').first.fill('stale')
    expect(save(peer)).to_contain_text('競合')
    compare(t,'after')
    t.locator('summary').last.click()
    t.locator('input[type=password]').fill(key)
    with t.expect_download() as d:t.get_by_text('暗号化してダウンロード').click()
    file=Path(root)/'sample.msvault'
    d.value.save_as(file)
    assert all(x.encode() not in file.read_bytes() for x in fields)
    a.close()
    t=visit(b.new_context())
    t.locator('summary').last.click()
    expect(restore(t,file,key+'x')).to_contain_text('パスワード')
    damaged=Path(root)/'broken.msvault'
    damaged.write_bytes(file.read_bytes()[:-4])
    expect(restore(t,damaged,key)).to_contain_text('破損')
    expect(restore(t,file,key)).to_contain_text('1件の履歴')
    expect(restore(t,file,key)).to_contain_text('0件の履歴')
    for n,value in enumerate(fields):expect(t.locator('textarea[data-book]').nth(n)).to_have_value(value)
    expect(t.get_by_placeholder('原本どおりに入力')).to_have_value('<i>Test</i> × <i>specimen</i> ‘Example’')
    print('Validation, conflict, encrypted roundtrip, wrong key, truncation, reimport OK')
    b.close()
