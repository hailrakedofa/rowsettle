"""End-to-end field review through the actual offline file. See docs/verification.md."""
import csv, io, json, os, re, subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[1]
EX = ROOT/'examples'
out = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(tempfile.mkdtemp(prefix='rowsettle-fields-'))
out.mkdir(parents=True, exist_ok=True)
def reveal(p, id):
    if not p.locator('#'+id).evaluate('el=>el.open'):
        p.locator('#'+id+' > summary').click()
def export(p, id, name):
    with p.expect_download() as waiting: p.locator('#'+id).click()
    path=out/name;waiting.value.save_as(path);return path
def rows(path):
    with path.open(encoding='utf-8',newline='') as f: return list(csv.reader(f))
def cli(checkpoint,dest):
    return subprocess.run(['node',str(ROOT/'src/cli.cjs'),'merge',str(EX/'catalog.csv'),str(EX/'count-sheet.csv'),'--recipe',str(EX/'stocktake.recipe.json'),'--decisions',str(checkpoint),'--out',str(dest),'--sheet-safe'],capture_output=True,text=True)
def open_pair(p):
    p.locator('#left').set_input_files(EX/'catalog.csv');p.locator('#right').set_input_files(EX/'count-sheet.csv')
    expect(p.locator('#map')).to_have_attribute('open','');p.locator('#recipe').set_input_files(EX/'stocktake.recipe.json')
    expect(p.locator('#notice')).to_contain_text('Recipe loaded');p.locator('#run').click();reveal(p,'out')
def pick(p,field,src):
    return p.get_by_role('button',name='Use '+src+' for '+field,exact=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
    ctx=b.new_context(offline=True,accept_downloads=True,viewport={'width':1360,'height':940})
    page=ctx.new_page(); errors=[];requests=[];page.on('pageerror',lambda er:errors.append(str(er)))
    page.on('request',lambda r:requests.append(r.url) if r.url.startswith(('http:','https:')) else None)
    page.on('dialog',lambda d:d.accept())
    page.goto((ROOT/'Rowsettle.html').as_uri());page.locator('#mixedExample').focus();page.keyboard.press('Enter')
    expect(page.locator('#field-mode')).to_be_focused();expect(page.locator('#field-mode')).to_have_attribute('aria-expanded','true')
    expect(page.locator('#inspection')).to_contain_text('Keys and agreeing fields keep A')
    pick(page,'Price','baseline').focus();page.keyboard.press('Enter');expect(pick(page,'Price','baseline')).to_be_focused()
    expect(pick(page,'Price','baseline')).to_have_attribute('aria-pressed','true')
    expect(page.locator('#progress')).to_have_text('0 / 3 decisions · 1 partial')
    expect(page.locator('tr.selected')).to_contain_text('Fields 1/2');reveal(page,'out');expect(page.locator('#merge')).to_be_disabled()
    page.locator('#bulkRight').click();expect(page.locator('#progress')).to_have_text('2 / 3 decisions · 1 partial')
    reveal(page,'preview');expect(page.locator('#previewbody')).to_contain_text('1 undecided or blocked');expect(page.locator('#previewbody')).not_to_contain_text('Cable reel')
    audit=json.loads(export(page,'audit','partial-audit.json').read_text())
    decision=audit['decisions']['["r-017","Leeds"]'];assert audit['format']=='rowsettle.review.v2' and not decision['complete']
    assert [(v['name'],v['source'],v['record']) for v in decision['fields']]==[('SKU','left',2),('Depot','left',2),('Price','left',2),('Units',None,None),('Item name','left',2)]
    partial=export(page,'decisions','partial.json')
    with tempfile.TemporaryDirectory() as tmp:
        tmpout=Path(tmp)/'no.csv';proc=cli(partial,tmpout);assert proc.returncode==2 and not tmpout.exists(),proc
    print('PASS partial status, keyboard focus, bulk leaves partial intact, no partial export, readable audit')
    page.reload();open_pair(page);page.locator('#restore').set_input_files(partial)
    expect(page.locator('#progress')).to_have_text('2 / 3 decisions · 1 partial');expect(pick(page,'Price','baseline')).to_have_attribute('aria-pressed','true')
    bad=json.loads(partial.read_text());bad['fieldChoices'][0]='AC-'
    page.locator('#restore').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()})
    expect(page.locator('#notice')).to_have_attribute('data-error','true');expect(page.locator('#progress')).to_have_text('2 / 3 decisions · 1 partial')
    pick(page,'Units','incoming').focus();page.keyboard.press('Space');expect(pick(page,'Units','incoming')).to_be_focused()
    expect(page.locator('#progress')).to_have_text('3 / 3 decisions');expect(page.locator('#merge')).to_be_enabled()
    reveal(page,'preview');expect(page.locator('#previewbody')).to_contain_text('4 of 4');assert page.locator('#previewbody tbody tr').first.locator('td').all_text_contents()==['R-017','Leeds','9.90','39','Cable reel']
    cp=export(page,'decisions','complete.json');outcsv=export(page,'merge','completed.csv');assert rows(outcsv)[1]==['R-017','Leeds','9.90','39','Cable reel']
    with tempfile.TemporaryDirectory() as tmp:
        target=Path(tmp)/'ok.csv';proc=cli(cp,target);assert proc.returncode==0 and target.read_bytes()==outcsv.read_bytes(),proc
    audit=json.loads(export(page,'audit','complete-audit.json').read_text());record=audit['decisions']['["r-017","Leeds"]'];assert record['complete'] and record['fields'][3]=={'name':'Units','source':'right','record':3}
    print('PASS closed-and-reopened partial review, invalid checkpoint leaves prior work untouched, CLI=browser=preview')
    # If the whole incoming record was selected first, splitting must not change case/spelling of matching fields.
    page.locator('#row-right').click();expect(page.locator('tr.selected')).to_contain_text('Use B')
    pick(page,'Price','baseline').click();alt=export(page,'merge','incoming-spelling.csv');assert rows(alt)[1]==['r-017','Leeds','9.90','39','CABLE REEL']
    page.locator('#undo').click();expect(page.locator('tr.selected')).to_contain_text('Use B')
    page.locator('#undo').click();expect(page.locator('tr.selected')).to_contain_text('Fields 2/2')
    page.get_by_role('button',name='Clear this record').click();expect(page.locator('tr.selected')).to_contain_text('Undecided')
    page.locator('#undo').click();expect(page.locator('tr.selected')).to_contain_text('Fields 2/2')
    # Selection, search/filter and opening/closing the editor are views, not changes.
    page.locator('#search').fill('019');page.locator('#search').fill('')
    expect(pick(page,'Price','baseline')).to_have_attribute('aria-pressed','true');expect(pick(page,'Units','incoming')).to_have_attribute('aria-pressed','true')
    page.locator('#field-mode').click();expect(pick(page,'Price','baseline')).to_have_count(0);expect(page.locator('tr.selected')).to_contain_text('Fields 2/2')
    page.locator('#field-mode').click()
    print('PASS whole-row → split preserves original raw representation; undo restores exact previous mixed decision; search keeps picks')
    page.locator('#out > summary').click();pick(page,'Units','incoming').click()
    expect(page.locator('#inspection')).to_contain_text('Writes: 39')
    for width in (320,390,768,1024,1360):
        page.set_viewport_size({'width':width,'height':940})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        for field in ('Price','Units'):
            for src in ('baseline','incoming'):
                bounds=pick(page,field,src).bounding_box()
                assert bounds and bounds['x']>=0 and bounds['x']+bounds['width']<=width and bounds['width']>=24 and bounds['height']>=24,bounds
        if width==390:
            page.locator('#register button').first.click();expect(page.locator('#inspector')).to_be_focused()
            page.locator('#inspector').screenshot(path=str(out/'fields-mobile.png'))
            page.get_by_role('button',name='Back to selected record').click();expect(page.locator('tr.selected button')).to_be_focused()
        if width==1360:
            expect(page.locator('.mobileback')).to_be_hidden()
            page.evaluate('window.scrollTo(0,0)');page.screenshot(path=str(out/'fields-desktop.png'),full_page=True)
    def luminance(color):
        rgb=[int(v)/255 for v in re.findall(r'\d+',color)[:3]]
        return sum(w*(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4) for w,c in zip((.2126,.7152,.0722),rgb))
    def ratio(a,b):
        x,y=sorted((luminance(a),luminance(b)));return (y+.05)/(x+.05)
    text_ratios=[];boundary=[]
    for field in ('Price','Units'):
        for src in ('baseline','incoming'):
            control=pick(page,field,src)
            for hover in (False,True):
                if hover: control.hover()
                else: page.mouse.move(0,0)
                fg,bg,edge,around=control.evaluate("(el)=>{const x=getComputedStyle(el);return [x.color,x.backgroundColor,x.borderTopColor,getComputedStyle(el.parentElement).backgroundColor]}")
                text_ratios.append(ratio(fg,bg));boundary.append(max(ratio(bg,around),ratio(edge,around)))
    pick(page,'Price','baseline').focus();page.keyboard.press('Tab')
    focus=page.locator(':focus');assert focus.evaluate("el=>el.matches('.fieldpick:focus-visible')")
    outline,width,adj=focus.evaluate("el=>[getComputedStyle(el).outlineColor,getComputedStyle(el).outlineWidth,getComputedStyle(el.parentElement).backgroundColor]")
    assert min(text_ratios)>=4.5 and min(boundary)>=3 and int(width[:-2])>=2 and ratio(outline,adj)>=3
    print(f'PASS field-button text {min(text_ratios):.2f}:1, boundary {min(boundary):.2f}:1, keyboard focus {ratio(outline,adj):.2f}:1')
    # Finish the current identity in a live unfinished queue. Keyboard focus
    # goes to the next identity (never its field-control at the same index).
    page.reload();page.locator('#mixedExample').click();page.locator('#filter').select_option('unfinished')
    expect(page.locator('#register tr')).to_have_count(3)
    if page.locator('#field-mode').get_attribute('aria-expanded')=='false': page.locator('#field-mode').click()
    pick(page,'Price','baseline').click();expect(page.locator('#register tr')).to_have_count(3)
    pick(page,'Units','incoming').focus();page.keyboard.press('Enter')
    expect(page.locator('#register tr')).to_have_count(2);expect(page.locator('#register tr.selected button')).to_be_focused()
    page.locator('#row-left').focus();page.keyboard.press('Enter');expect(page.locator('#register tr')).to_have_count(1)
    page.locator('#row-right').focus();page.keyboard.press('Enter');expect(page.locator('#register tr')).to_have_count(0)
    expect(page.locator('#filter')).to_be_focused();reveal(page,'out');page.locator('#undo').click()
    expect(page.locator('#register tr')).to_have_count(1);print('PASS unfinished queue, next-identity keyboard focus, empty queue and undo')
    # Hiding the editor must not turn a chosen baseline value into a rejected one.
    page.reload();page.locator('#mixedExample').click();pick(page,'Price','baseline').click()
    page.locator('#field-mode').click()
    expect(page.locator('#inspection tr').filter(has_text='Price').locator('td').nth(0)).to_contain_text('Selected A')
    expect(page.locator('#inspection tr').filter(has_text='Price').locator('td').nth(1)).not_to_contain_text('Selected')
    expect(page.locator('#inspection tr').filter(has_text='Units').locator('th')).to_contain_text('No choice yet')
    decoration=page.locator('#inspection tr').filter(has_text='Price').locator('td').nth(0).evaluate('el=>getComputedStyle(el).textDecorationLine')
    assert decoration=='none',decoration
    page.locator('#field-mode').click();pick(page,'Units','incoming').click();page.locator('#field-mode').click()
    expect(page.locator('#inspection tr').filter(has_text='Units').locator('td').nth(1)).to_contain_text('Selected B')
    expect(page.locator('#inspection tr').filter(has_text='Price').locator('td').nth(0)).to_contain_text('Selected A')
    expect(page.locator('#inspection tr').filter(has_text='Units').locator('th')).to_contain_text('Writes: 39')
    page.locator('#inspector').screenshot(path=str(out/'fields-collapsed.png'))
    print('PASS collapsed field review identifies the real selected side and pending fields without striking the selected value')
    # Long column names and a literal "(empty)" must remain clearly different
    # from a genuine zero-length value, including after the real choice click.
    name='Product_Quantity_Available_After_Reserved_Warehouse_Allocations'
    for width in (320,390):
        page.reload();page.set_viewport_size({'width':width,'height':940})
        for side,value in [('left',''),('right','(empty)')]:
            data=f'id,{name}\nA,{value}\n'
            page.locator('#'+side).set_input_files({'name':side+'.csv','mimeType':'text/csv','buffer':data.encode()})
        expect(page.get_by_label('Identity key 1')).to_be_visible();page.get_by_label('Identity key 1').check()
        page.locator('#run').click();page.locator('#field-mode').click()
        a=page.locator('#inspection tbody tr').nth(1).locator('td').nth(0);bcell=page.locator('#inspection tbody tr').nth(1).locator('td').nth(1)
        expect(a.locator('.emptyvalue')).to_contain_text('Empty cell')
        expect(a.locator('.emptyvalue')).to_have_text('Empty cell (zero characters)')
        expect(bcell.locator('.rawvalue')).to_have_text('(empty)')
        expect(bcell.locator('.literal-label')).to_have_text('Literal text:')
        assert 'Empty cell (zero characters)' in a.aria_snapshot(),a.aria_snapshot()
        assert 'Literal text: (empty)' in bcell.aria_snapshot(),bcell.aria_snapshot()
        decide=pick(page,name,'baseline');decide.focus();page.keyboard.press('Enter');expect(decide).to_be_focused()
        expect(page.locator('#notice')).to_contain_text(name)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        if width==320: page.screenshot(path=str(out/'fields-long-header.png'),full_page=True)
        reveal(page,'out');actual=export(page,'merge',f'empty-{width}.csv');assert rows(actual)==[['id',name],['A','']]
        pick(page,name,'incoming').click()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        reveal(page,'preview');expect(page.locator('#previewbody .rawvalue').last).to_have_text('(empty)')
        actual=export(page,'merge',f'literal-{width}.csv');assert rows(actual)==[['id',name],['A','(empty)']]
        if width==320:
            page.locator('#inspection').screenshot(path=str(out/'fields-literal.png'))
        invalid_recipe={'version':1,'fields':[{'name':name,'left':name+'_Does_Not_Exist','right':name,'mode':'exact','key':True}]}
        reveal(page,'map');page.locator('#recipe').set_input_files({'name':'bad-recipe.json','mimeType':'application/json','buffer':json.dumps(invalid_recipe).encode()})
        expect(page.locator('#notice')).to_have_attribute('data-error','true');expect(page.locator('#notice')).to_contain_text(name+'_Does_Not_Exist')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        expect(page.locator('#progress')).to_have_text('1 / 1 decisions')
    print('PASS literal/zero-length markers and accessible text, distinct actual CSV, status wraps at 320 and 390px')
    page.set_viewport_size({'width':1360,'height':940});page.reload();open_pair(page)
    # Modified source must not accept a prior checkpoint, even with the same key, recipe and number of rows.
    changed=(EX/'count-sheet.csv').read_text().replace('0039.00','0038.00')
    page.locator('#right').set_input_files({'name':'changed.csv','mimeType':'text/csv','buffer':changed.encode()})
    page.locator('#recipe').set_input_files(EX/'stocktake.recipe.json');expect(page.locator('#notice')).to_contain_text('Recipe loaded')
    page.locator('#run').click();reveal(page,'out');page.locator('#restore').set_input_files(cp)
    expect(page.locator('#notice')).to_contain_text('does not match');expect(page.locator('#progress')).to_have_text('0 / 3 decisions')
    assert not errors and not requests,(errors,requests);print('PASS five viewports, clickable field controls, mobile keyboard return, mismatched review rejected, zero page errors or remote requests; Chromium '+b.version)
    ctx.close();b.close()
