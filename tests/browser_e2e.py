"""Offline release acceptance. Set CHROMIUM_PATH or install Playwright Chromium.
Usage: python tests/browser_e2e.py [optional-output-directory]
The app itself does not depend on Python, Playwright, Node, or a server.
"""
import csv, io, json, os, subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
EX=ROOT/'examples'
out=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(tempfile.mkdtemp(prefix='rowsettle-ui-'))
out.mkdir(parents=True,exist_ok=True)
checks=[]
def ok(name): checks.append(name);print('PASS',name,flush=True)
def pick(p,id,name,text): p.locator('#'+id).set_input_files({'name':name,'mimeType':'text/csv','buffer':text.encode()})
def download(p,id,name):
    with p.expect_download() as d:p.locator('#'+id).click()
    target=out/name;d.value.save_as(target);return target
def open_section(p,id):
    if not p.locator('#'+id).evaluate('el=>el.open'):p.locator('#'+id+' > summary').click()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
    ctx=b.new_context(offline=True,accept_downloads=True,viewport={'width':1360,'height':930})
    page=ctx.new_page(); errors=[];traffic=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:traffic.append(r.url) if r.url.startswith(('http:','https:')) else None)
    accept={'dialog':True}
    page.on('dialog',lambda d:d.accept() if accept['dialog'] else d.dismiss())
    page.goto((ROOT/'Rowsettle.html').as_uri())
    expect(page.locator('#intro')).to_be_visible();expect(page.locator('#review')).to_be_hidden()
    page.locator('#example').focus();page.keyboard.press('Enter')
    expect(page.locator('#register tr')).to_have_count(5);expect(page.locator('#totals')).to_contain_text('3 changed · 1 added · 1 removed · 3 equal · 0 exceptions')
    page.screenshot(path=str(out/'desktop.png'),full_page=True);ok('standalone file opens offline; keyboard opens realistic example')
    page.locator('#search').fill('York');expect(page.locator('#register tr')).to_have_count(2)
    open_section(page,'out');page.locator('#bulkRight').click();expect(page.locator('#progress')).to_have_text('2 / 5 decisions')
    page.locator('#undo').click();expect(page.locator('#progress')).to_have_text('0 / 5 decisions')
    page.locator('#search').fill('not present');expect(page.locator('#empty')).to_be_visible();page.locator('#search').fill('')
    expect(page.locator('#register tr')).to_have_count(5);ok('actual register filter, bulk scope, undo and clear-search restore')
    page.locator('#register button').first.click();page.get_by_role('button',name='Keep baseline',exact=True).click();expect(page.locator('#progress')).to_have_text('1 / 5 decisions')
    page.locator('#bulkRight').click();expect(page.locator('#progress')).to_have_text('5 / 5 decisions')
    open_section(page,'preview');expect(page.locator('#previewbody')).to_contain_text('7 of 7');expect(page.locator('#previewbody')).to_contain_text('A-104')
    dec=download(page,'decisions','checkpoint.json');csvout=download(page,'merge','merged.csv')
    report=download(page,'audit','report.json');assert len(json.loads(report.read_text())['entries'])==8
    with open(csvout,newline='') as f: records=list(csv.DictReader(f));assert records[0]['On hand']=='42';assert len(records)==7
    cli_out=out/'cli-merged.csv'
    # Temporary output is unique for each run; do not overwrite user files.
    with tempfile.TemporaryDirectory() as d:
        target=Path(d)/'actual.csv'
        subprocess.run(['node',str(ROOT/'src/cli.cjs'),'merge',str(EX/'stock-register.csv'),str(EX/'warehouse-count.csv'),'--recipe',str(EX/'stock.recipe.json'),'--decisions',str(dec),'--out',str(target),'--sheet-safe'],check=True,capture_output=True)
        assert csvout.read_bytes()==target.read_bytes()
    ok('genuine browser downloads re-run byte-for-byte in CLI; CSV, audit and preview agree')
    page.reload();page.locator('#left').set_input_files(EX/'stock-register.csv');page.locator('#right').set_input_files(EX/'warehouse-count.csv')
    expect(page.locator('#map')).to_have_attribute('open','')
    page.locator('#recipe').set_input_files(EX/'stock.recipe.json');expect(page.locator('#notice')).to_contain_text('Recipe loaded')
    page.locator('#run').click();open_section(page,'out');page.locator('#restore').set_input_files(dec)
    expect(page.locator('#progress')).to_have_text('5 / 5 decisions');ok('real file pickers + renamed columns + imported recipe/decisions after closing session')
    page.locator('#right').set_input_files(EX/'warehouse-duplicate.csv');expect(page.locator('#review')).to_be_hidden()
    page.locator('#recipe').set_input_files(EX/'stock.recipe.json');expect(page.locator('#notice')).to_contain_text('Recipe loaded');page.locator('#run').click()
    expect(page.locator('#totals')).to_contain_text('1 exceptions');page.locator('#filter').select_option('conflict')
    expect(page.locator('#inspection')).to_contain_text('Identity is not unique: 1 baseline, 2 incoming')
    open_section(page,'out');expect(page.locator('#merge')).to_be_disabled();page.locator('#restore').set_input_files(dec);expect(page.locator('#notice')).to_contain_text('does not match')
    ok('duplicates never silently merge; obsolete decisions rejected after source changed')
    pick(page,'left','wrong.csv','id,id\n1,2');expect(page.locator('#notice')).to_contain_text('Duplicate column name')
    expect(page.locator('#review')).to_be_hidden();expect(page.locator('#run')).to_be_disabled()
    pick(page,'left','a.csv','id,value\n 001,002.00\n002,3');pick(page,'right','b.csv','id,value\n001,2\n002,4.0')
    expect(page.get_by_label('Identity key 1')).to_be_visible();page.get_by_label('Identity key 1').check()
    page.get_by_label('Compare rule 1').select_option('trim');page.get_by_label('Compare rule 2').select_option('decimal');page.get_by_label('Output format 2').select_option('normalized')
    page.locator('#run').click();expect(page.locator('#totals')).to_contain_text('1 changed');open_section(page,'out');page.locator('#bulkRight').click()
    rows=list(csv.reader(io.StringIO(download(page,'merge','normalized.csv').read_text())));assert rows==[['id','value'],[' 001','2'],['002','4']],rows
    ok('error recovery, manual recipe editor, explicit normalized write and raw identity retention')
    pick(page,'left','semicolon-name.csv','stock;depot; note,counter\na,b');page.locator('#leftsep').select_option(',')
    expect(page.locator('#linfo')).to_contain_text('2 columns · comma')
    ok('explicit source delimiter reparses without reselecting file')
    page.locator('#example').click();page.locator('#search').fill('York')
    for width in (320,390,768,1024,1440):
        page.set_viewport_size({'width':width,'height':820})
        for state in ('review','mapping'):
            if state=='mapping':open_section(page,'map')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),(width,state)
            if state=='mapping':page.locator('#map > summary').click()
        if width==390:
            page.locator('#register button').first.click();expect(page.locator('#inspector')).to_be_focused()
            page.get_by_role('button',name='Back to selected record').click();expect(page.locator('tr.selected button')).to_be_focused()
            page.screenshot(path=str(out/'mobile.png'),full_page=True)
    ok('320 / 390 / 768 / 1024 / 1440 px reflow and mobile inspector navigation')
    # Re-open the mapping after comparison (the engine canonicalises it).
    open_section(page,'map');page.get_by_label('Identity key 2').uncheck();page.get_by_label('Compare rule 1').select_option('fold');page.get_by_label('Output format 1').select_option('normalized')
    rec=download(page,'saveRecipe','edited-recipe.json');rules=json.loads(rec.read_text())['fields']
    assert rules[1]['key']==False and rules[0]['mode']=='fold' and rules[0]['output']=='normalized',rules
    ok('editing an already-applied recipe changes the exported canonical mapping')
    # New custom data with hostile-looking markup and an extremely long identity.
    key='long-'+'X'*250
    text='id,value\n'+key+',<b>plain text</b>\n';pick(page,'left','long.csv',text);pick(page,'right','long2.csv',text.replace('plain','new'))
    expect(page.get_by_label('Identity key 1')).to_be_visible();page.get_by_label('Identity key 1').check();page.locator('#run').click()
    for width in (320,768,1360):
        page.set_viewport_size({'width':width,'height':700});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('#inspection')).to_contain_text('<b>plain text</b>');assert page.locator('#inspection b').count()==0
    ok('very long IDs wrap, values render as plain text, no data-as-HTML')
    # Check bulk action across multiple pages, no unintended changes to another filter.
    left='id,value\n'+''.join(f'item{i},1\n' for i in range(35));right=left.replace(',1\n',',2\n')
    pick(page,'left','many.csv',left);pick(page,'right','many2.csv',right);expect(page.get_by_label('Identity key 1')).to_be_visible();page.get_by_label('Identity key 1').check();page.locator('#run').click()
    expect(page.locator('#register tr')).to_have_count(12);page.locator('#next').click();expect(page.locator('#page')).to_have_text('13–24 of 35');open_section(page,'out');page.locator('#bulkLeft').click();expect(page.locator('#progress')).to_have_text('35 / 35 decisions')
    ok('pagination and bulk decision coverage over 35 identities')
    accept['dialog']=False;page.locator('#example').click()
    expect(page.locator('#progress')).to_have_text('35 / 35 decisions')
    expect(page.locator('#linfo')).to_contain_text('many.csv')
    accept['dialog']=True
    ok('cancelled source replacement preserves all decisions')
    # Force read completion out of order, exercising the real file change handlers.
    page.evaluate("""() => { const read = File.prototype.arrayBuffer;
        File.prototype.arrayBuffer = async function(){ if(this.name==='slow.csv')await new Promise(r=>setTimeout(r,350));return read.call(this); }; }""")
    pick(page,'left','slow.csv','id,value\na,1');pick(page,'left','fast.csv','id,value\nb,4')
    expect(page.locator('#linfo')).to_contain_text('fast.csv');page.wait_for_timeout(500);expect(page.locator('#linfo')).to_contain_text('fast.csv')
    ok('late file read cannot replace the newer source')
    # Imported recipes may contain NUL or isolated UTF-16 surrogate escapes.
    # Keep the valid field map intact; display a precise diagnostic instead.
    page.locator('#example').click();open_section(page,'map')
    good=download(page,'saveRecipe','valid-before-name-error.json')
    for name,reason in [('bad\x00name','NUL'),('bad\ud800name','Unicode')]:
        bad=json.loads(good.read_text());bad['fields'][0]['name']=name
        page.locator('#recipe').set_input_files({'name':'invalid.recipe.json','mimeType':'application/json','buffer':json.dumps(bad).encode('utf-8')})
        expect(page.locator('#notice')).to_contain_text(reason)
        expect(page.locator('#notice')).to_have_attribute('data-error','true')
        expect(page.get_by_label('Output name 1')).to_have_value('SKU')
    ok('invalid output names are reported at recipe import without changing the active map')
    # Valid distinct headers starting with literal BOM, plus ambiguous delimiter text.
    s='"\ufeffid",id,"zone;level;count;batch"\r\na,\ufeffvalue,7\r\n'
    pick(page,'left','literal-bom.csv',s);pick(page,'right','literal-bom.csv',s)
    expect(page.locator('#linfo')).to_contain_text('3 columns');expect(page.get_by_label('Identity key 1')).to_be_visible()
    page.get_by_label('Identity key 1').check();page.locator('#run').click();open_section(page,'out');page.locator('#guard').uncheck()
    exported=download(page,'merge','literal-bom-export.csv')
    with exported.open(encoding='utf-8',newline='') as f:
        assert list(csv.reader(f))==[['\ufeffid','id','zone;level;count;batch'],['a','\ufeffvalue','7']]
    page.locator('#left').set_input_files(exported);page.locator('#right').set_input_files(exported)
    expect(page.locator('#linfo')).to_contain_text('3 columns')
    page.get_by_label('Identity key 1').check();page.locator('#run').click();expect(page.locator('#totals')).to_contain_text('1 equal · 0 exceptions')
    ok('BOM-leading headers remain distinct and real CSV downloads reimport without loss')
    # Guard escape may collapse two different names; error leaves exact export available.
    s='id,=expr,\'=expr\r\na,3,4\r\n'
    pick(page,'left','guard.csv',s);pick(page,'right','guard.csv',s)
    expect(page.get_by_label('Identity key 1')).to_be_visible();page.get_by_label('Identity key 1').check();page.locator('#run').click();open_section(page,'out')
    page.locator('#guard').check();page.locator('#merge').click();expect(page.locator('#notice')).to_contain_text('duplicate')
    expect(page.locator('#notice')).to_have_attribute('data-error','true');expect(page.locator('#exportError')).to_be_visible();expect(page.locator('#exportError')).to_contain_text('duplicate')
    page.locator('#guard').uncheck();expect(page.locator('#exportError')).to_be_hidden();path=download(page,'merge','exact-guard-collision.csv')
    with path.open(encoding='utf-8',newline='') as f:assert list(csv.reader(f))==[['id','=expr',"'=expr"],['a','3','4']]
    ok('spreadsheet-safe header collision blocks export and exact mode recovers')
    assert not errors,errors;assert not traffic,traffic;ok('no JS errors or remote HTTP requests for full offline run')
    print('Chromium',b.version,'|',len(checks),'acceptance groups');b.close()

