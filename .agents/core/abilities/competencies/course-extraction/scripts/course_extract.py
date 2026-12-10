#!/usr/bin/env python3
"""Course extraction mechanics. Markdown artifacts; model owns semantic decisions."""
import argparse, hashlib, html, json, os, re, shutil, subprocess, sys, tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

VERSION = '0.1.1'
IMAGE_EXT = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tiff'}

def now(): return datetime.now(timezone.utc).isoformat()
def digest(p):
    h = hashlib.sha256()
    with Path(p).open('rb') as f:
        for chunk in iter(lambda: f.read(1048576), b''): h.update(chunk)
    return h.hexdigest()
def esc(v): return html.escape(str(v), quote=False).replace('|', '&#124;').replace('\n', '&#10;')
def table(headers, rows):
    return '\n'.join(['| ' + ' | '.join(headers) + ' |', '| ' + ' | '.join('---' for _ in headers) + ' |'] + ['| ' + ' | '.join(esc(v) for v in r) + ' |' for r in rows]) + '\n'
def rows(p):
    if not p.exists(): return []
    lines = [l for l in p.read_text().splitlines() if l.startswith('| ')]
    return [[html.unescape(c.strip()) for c in l.strip().strip('|').split('|')] for l in lines[2:]]
def atomic(p, content, create=False):
    p = Path(p)
    if p.is_symlink(): raise ValueError('Refuse symlink output: ' + str(p))
    if create and p.exists(): raise ValueError('Output already exists: ' + str(p))
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.' + p.name, dir=p.parent)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f: f.write(content)
        os.replace(tmp, p)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
def valid_id(v):
    if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}', v): raise ValueError('Invalid ID: ' + v)
    return v
def contained(base, value):
    base = Path(base).resolve(); p = (base / value).resolve()
    if not p.is_relative_to(base): raise ValueError('Path outside allowed directory: ' + str(p))
    return p
def work(a):
    p = Path(a.work).resolve()
    if not p.is_dir(): raise ValueError('Work directory missing; run prepare')
    return p
def source(w, sid):
    matches = [r for r in rows(w / '材料清单.md') if r[0] == sid]
    if len(matches) != 1: raise ValueError('Unknown source ID: ' + sid)
    return matches[0]
def check_source(r):
    p = Path(r[1])
    if not p.is_file() or digest(p) != r[2]: raise ValueError('Source changed or missing: ' + str(p))
    return p
def image_row(w, iid):
    hits = [r for r in rows(w / '图片识别/图片清单.md') if r[0] == iid]
    if len(hits) != 1: raise ValueError('Unknown image ID: ' + iid)
    return hits[0]
def strip_code(s): return re.sub(r'(?ms)^(`{3,}|~{3,}).*?^\1[^\n]*$', '', s)
def links(s):
    # Inline Markdown links/images; reference links and HTML are reported separately.
    for m in re.finditer(r'!?\[[^\]\n]*\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+["\'][^\n]*?["\'])?\s*\)', s):
        yield m.start(), m.group(1) or m.group(2)
def image_links(s):
    for m in re.finditer(r'!\[[^\]\n]*\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+["\'][^\n]*?["\'])?\s*\)', s):
        yield m.start(), m.group(1) or m.group(2)
def heading_slugs(s):
    counts = {}; out = set()
    for h in re.findall(r'(?m)^#{1,6}\s+(.+?)\s*#*$', strip_code(s)):
        slug = re.sub(r'[^\w\-\s]', '', h.lower()).replace(' ', '-')
        n = counts.get(slug, 0); counts[slug] = n + 1
        out.add(slug + ('-' + str(n) if n else ''))
    return out

def prepare(a):
    course = Path(a.course).resolve(strict=True)
    if not course.is_dir(): raise ValueError('course must be a directory')
    w = Path(a.work).resolve() if a.work else course / '萃取工作'
    files = []
    for f in a.source:
        p = contained(course, f)
        if not p.is_file(): raise ValueError('Source file missing: ' + str(p))
        if p.is_relative_to(w): raise ValueError('Do not register working outputs as sources')
        if p not in files: files.append(p)
    old = rows(w / '材料清单.md'); oldpaths = {r[1]: r for r in old}
    # Refuse changing registered source scope silently; refresh allows same IDs with updated hashes.
    if old and set(oldpaths) != set(map(str, files)): raise ValueError('Source scope changed; use a separate work directory')
    if old and not a.refresh and any(digest(p) != oldpaths[str(p)][2] for p in files):
        raise ValueError('Sources changed; inspect differences, then use --refresh')
    sr = []; images = []
    previous = rows(w / '图片识别/图片清单.md')
    keys = {(r[1], r[2], r[3]): r for r in previous}
    next_id = max([int(r[0].split('-')[-1]) for r in previous] or [0])
    for i, p in enumerate(files, 1):
        sid = oldpaths[str(p)][0] if str(p) in oldpaths else f'src-{i:04d}'
        istext = p.suffix.lower() in {'.md', '.txt', '.csv', '.json', '.jsonl'}
        text = p.read_text('utf-8') if istext else ''
        sr.append([sid, str(p), digest(p), str(len(text.splitlines())) if istext else '-', '待核验'])
        refs = list(image_links(text)) if p.suffix.lower() == '.md' else []
        if p.suffix.lower() in IMAGE_EXT: refs = [(0, str(p))]
        for offset, url in refs:
            loc = str(text.count('\n', 0, offset) + 1)
            remote = bool(urlsplit(url).scheme and not url.startswith('/'))
            ip = url if remote else str((p.parent / unquote(url.split('#')[0])).resolve())
            sha = '-' if remote or not Path(ip).is_file() else digest(ip)
            key = (sid, loc, ip); prev = keys.get(key)
            if prev: iid = prev[0]
            else: next_id += 1; iid = f'img-{next_id:04d}'
            state = prev[5] if prev and prev[4] == sha else '待识别'
            images.append([iid, sid, loc, ip, sha, state])
    atomic(w / '材料清单.md', '# 材料清单\n\n' + table(['ID','路径','SHA256','行数','核验'],sr))
    atomic(w / '图片识别/图片清单.md', '# 图片清单\n\n> 逐次出现均保留上下文；文字链接与额外附件需模型盘点核对。\n\n' + table(['ID','来源ID','行号','路径','SHA256','处理'],images))
    if not (w / '来源映射.md').exists(): atomic(w / '来源映射.md', '# 来源映射\n\n' + table(['知识ID','来源ID','起行','止行','来源SHA256','正文路径','标题','正文SHA256','说明'],[]))
    if not (w / '进度.md').exists(): atomic(w / '进度.md', '# 进度\n\n下一步：完整阅读已登记来源，核对章节与图片。\n')
    return {'version':VERSION,'work':str(w),'sources':len(sr),'images':len(images),'semanticVerified':False}

def read_source(a):
    r = source(work(a), a.source); p = check_source(r); ls = p.read_text().splitlines()
    end = a.end or min(len(ls), a.start + 159)
    if a.start < 1 or end < a.start or end > len(ls): raise ValueError('Invalid line range')
    return {'source':a.source,'sha256':r[2],'start':a.start,'end':end,'total':len(ls),'text':'\n'.join(f'{i}: {ls[i-1]}' for i in range(a.start,end+1)),'readCompletionDeclared':False}

def image_prompt(a):
    w = work(a); r = image_row(w, a.id); p = Path(r[3])
    if r[4] == '-' or not p.is_file(): raise ValueError('Local image unavailable; resolve resource first')
    if digest(p) != r[4]: raise ValueError('Image changed; inspect and refresh source inventory')
    sr = source(w,r[1]); sp = check_source(sr)
    ls = sp.read_text().splitlines() if sp.suffix.lower() in {'.md','.txt'} else []
    n=int(r[2]); context='\n'.join(f'{j+1}: {ls[j]}' for j in range(max(0,n-8),min(len(ls),n+8)))
    return {'image_id':r[0],'path':str(p),'sha256':r[4],'context':context,
            'call':'const r = await tools.view_image({path: '+json.dumps(str(p),ensure_ascii=False)+'}); image(r.image_url);',
            'instruction':'实际查看图片，区分可见事实、结构关系、上下文解释和未知；回看关键数字、单位、箭头及条件。保存真实模型结果，程序不执行视觉识别。',
            'record':str(w / '图片识别/识别记录' / (r[0]+'.md'))}

IMAGE_SECTIONS = ['来源与调用','图中可见事实','结构与关系','结合上下文的解释','可写入知识正文的内容','未知与复核','知识写回']
def image_save(a):
    w=work(a); r=image_row(w,a.id); p=Path(r[3])
    if r[4]=='-' or not p.is_file() or digest(p)!=r[4]: raise ValueError('Image missing or changed')
    text=Path(a.input).read_text()
    for title in IMAGE_SECTIONS:
        m=re.search(r'(?ms)^## '+re.escape(title)+r'\s*\n(.+?)(?=^## |\Z)',text)
        if not m or not re.sub(r'[-\s]', '', m.group(1)): raise ValueError('Missing/nonempty section: '+title)
    if re.search(r'<[^>]+>|待填写',text): raise ValueError('Unfilled placeholders in image record')
    if a.status=='已核验' and not a.tool: raise ValueError('--tool is required for reviewed declaration')
    target=w/'图片识别/识别记录'/(valid_id(a.id)+'.md')
    atomic(target,f'# {a.id}\n\n图片SHA256：{r[4]}\n核验声明：{a.status}\n实际工具声明：{a.tool or "未声明"}\n记录时间：{now()}\n\n'+text)
    rr=rows(w/'图片识别/图片清单.md')
    for row in rr:
        if row[0]==a.id: row[5]=a.status
    atomic(w/'图片识别/图片清单.md','# 图片清单\n\n'+table(['ID','来源ID','行号','路径','SHA256','处理'],rr))
    return {'record':str(target),'statusDeclaration':a.status,'actualVisionIndependentlyVerified':False}

def add_map(a):
    w=work(a); r=source(w,a.source); sp=check_source(r)
    lines=sp.read_text().splitlines()
    if not 1<=a.start<=a.end<=len(lines): raise ValueError('Mapping range outside source')
    target=Path(a.target).resolve(strict=True); text=target.read_text()
    if a.heading not in re.findall(r'(?m)^#{1,6}\s+(.+?)\s*#*$',text): raise ValueError('Target heading not found')
    rr=rows(w/'来源映射.md'); key=(valid_id(a.id),a.source,str(a.start),str(a.end))
    item=[a.id,a.source,str(a.start),str(a.end),r[2],str(target),a.heading,digest(target),a.note]
    rr=[r for r in rr if tuple(r[:4])!=key]+[item]
    atomic(w/'来源映射.md','# 来源映射\n\n'+table(['知识ID','来源ID','起行','止行','来源SHA256','正文路径','标题','正文SHA256','说明'],rr))
    return {'mappings':len(rr),'semanticMappingVerified':False}

def checkpoint(a):
    w=work(a); targets=[]
    for f in a.files:
        p=Path(f).resolve(strict=True)
        if not p.is_file() or p==w/'进度.md': raise ValueError('Invalid checkpoint file')
        targets.append([str(p),digest(p)])
    atomic(w/'进度.md',f'# 进度\n\n记录时间：{now()}\n\n下一步：{a.next}\n\n> 完成范围由执行者按实际填写；摘要只固定文件版本。\n\n'+table(['路径','SHA256'],targets))
    return {'snapshotFiles':len(targets),'next':a.next}

def resume(a):
    w=work(a); checks=[]
    for r in rows(w/'材料清单.md'):
        p=Path(r[1]); checks.append({'kind':'source','path':str(p),'unchanged':p.is_file() and digest(p)==r[2]})
    for pth,sha in rows(w/'进度.md'):
        p=Path(pth); checks.append({'kind':'output','path':str(p),'unchanged':p.is_file() and digest(p)==sha})
    for r in rows(w/'图片识别/图片清单.md'):
        p=Path(r[3]); checks.append({'kind':'image','path':r[3],'unchanged':r[4]!='-' and p.is_file() and digest(p)==r[4]})
    return {'checks':checks,'changed':[r for r in checks if not r['unchanged']],'progress':(w/'进度.md').read_text(),'nextAction':'复核变化及其知识影响，按实际进度接续'}

def check_package(package):
    base=Path(package).resolve(strict=True); errors=[]; warnings=[]; nlinks=0
    if not (base/'datapackage.md').is_file(): errors.append('Missing datapackage.md')
    for p in sorted(base.rglob('*.md')):
        if not p.resolve().is_relative_to(base): errors.append('External symlink: '+str(p)); continue
        raw=p.read_text(); text=strip_code(raw)
        if not raw.strip(): errors.append('Empty Markdown: '+str(p))
        if re.search(r'(?m)<(?:img|a)\b|\]\[[^\]]*\]|^\[[^\]]+\]:',text): warnings.append('HTML/reference links require manual check: '+str(p))
        for _,url in links(text):
            nlinks+=1; u=urlsplit(url)
            if u.scheme or u.netloc:
                errors.append('External dependency not offline-verified: '+url); continue
            if u.path.startswith('/'):
                errors.append('Absolute dependency: '+url); continue
            target=(p.parent/unquote(u.path)).resolve() if u.path else p
            if not target.is_relative_to(base): errors.append('Out-of-package link: '+url); continue
            if not target.is_file(): errors.append('Missing link: '+str(p)+' -> '+url); continue
            if u.fragment and target.suffix.lower()=='.md' and unquote(u.fragment) not in heading_slugs(target.read_text()):
                errors.append('Anchor requires correction/manual verification: '+str(p)+' -> '+url)
    return {'errors':errors,'warnings':warnings,'linksChecked':nlinks,'scope':'inline Markdown links, approximate heading slugs and local files; HTML/reference links require manual check','semanticVerified':False}

def check(a):
    w=work(a); report=check_package(a.package); errors=report['errors']; warnings=report['warnings']
    rr=resume(a)
    errors.extend('Changed/missing '+i['kind']+': '+i['path'] for i in rr['changed'])
    for r in rows(w/'图片识别/图片清单.md'):
        if r[5]!='已核验': errors.append('Unreviewed image: '+r[0]); continue
        record=w/'图片识别/识别记录'/(r[0]+'.md')
        if not record.is_file() or r[4] not in record.read_text(): errors.append('Missing/stale image record: '+r[0])
    maps=rows(w/'来源映射.md')
    if not maps: errors.append('No source mappings')
    for r in maps:
        try:
            src=source(w,r[1]); sp=check_source(src)
            if src[2]!=r[4]: raise ValueError('mapping source SHA mismatch')
            if not 1<=int(r[2])<=int(r[3])<=len(sp.read_text().splitlines()): raise ValueError('mapping source range invalid')
            tp=Path(r[5]);
            if not tp.resolve().is_relative_to(Path(a.package).resolve()): raise ValueError('mapping target outside this package')
            if not tp.is_file() or digest(tp)!=r[7]: raise ValueError('mapping target stale')
            if r[6] not in re.findall(r'(?m)^#{1,6}\s+(.+?)\s*#*$',tp.read_text()): raise ValueError('mapping heading missing')
        except (ValueError, OSError) as e: errors.append(r[0]+': '+str(e))
    warnings.append('Coverage, actual image viewing, mapping meaning and knowledge correctness require model/source review')
    report['standardObjectVerified']=False
    report['passed']=not errors
    content='# 文件检查\n\n时间：'+now()+'\n程序检查：'+('通过' if not errors else '未通过')+'\n语义质量：另行核验\n\n## 问题\n'+('\n'.join('- '+e for e in errors) or '- 无已发现的机械错误')+'\n\n## 检查边界\n'+'\n'.join('- '+v for v in warnings)+'\n'
    atomic(w/'文件检查.md',content)
    return report

def native_package(ksf_root, reference):
    root=Path(ksf_root).resolve(strict=True); launcher=root/'.agents/ksf'
    if not launcher.is_file(): raise ValueError('KSF launcher not found')
    if not re.fullmatch(r'data-package\.[^.@/\\\s]+\.[^.@/\\\s]+@[0-9]+\.[0-9]+\.[0-9]+',reference):
        raise ValueError('Exact data-package ID@version required')
    def call(operation):
        args=[str(launcher),'data-package',operation,reference,'--source','user','--json']
        if operation=='read': args.extend(['--part','metadata'])
        r=subprocess.run(args,cwd=root,capture_output=True,text=True)
        try: result=json.loads(r.stdout)
        except ValueError: raise ValueError('Native object command returned invalid JSON: '+r.stderr[:300])
        if r.returncode or not result.get('ok') or result.get('errors'):
            raise ValueError('Native data-package '+operation+' failed: '+json.dumps(result.get('errors'),ensure_ascii=False))
        return result['data']
    checked=call('check')
    if checked.get('valid') is not True: raise ValueError('Native object invalid')
    obj=call('read')['object']; meta=obj['metadata']
    if obj.get('source')!='user' or meta['id']+'@'+meta['version']!=reference: raise ValueError('Native object identity mismatch')
    expected=root/'能力/数据包'/meta['id']/'datapackage.md'
    actual=(root/obj['path']).resolve()
    if actual!=expected.resolve() or not actual.is_file(): raise ValueError('Native user datapackage path mismatch')
    return {'root':str(root),'directory':str(actual.parent),'id':meta['id'],'version':meta['version'],'status':meta['status'],'source':'user','nativeValid':True}

def package_check(a):
    w=work(a); obj=native_package(a.ksf_root,a.ref)
    report=check(argparse.Namespace(work=str(w),package=obj['directory']))
    report['standardObjectVerified']=True;report['object']=obj
    if obj['status']!='active' and not a.allow_draft: report['errors'].append('Final delivery requires active standard object; current status: '+obj['status'])
    if obj['status'] not in ['draft','active']:report['errors'].append('Archived object cannot be delivered')
    report['passed']=not report['errors'];report['deliveryReady']=False
    report['deliveryNote']='Mechanical/identity checks only; source coverage, semantic review and actual progressive reading are required separately.'
    report['mode']='candidate' if a.allow_draft else 'final-object'
    text='# 标准数据包检查\n\n时间：'+now()+'\n身份：'+obj['id']+'@'+obj['version']+'\n来源：user\n状态：'+obj['status']+'\n实际目录：'+obj['directory']+'\n原生对象检查：通过\n机械检查：'+('通过' if report['passed'] else '未通过')+'\n最终语义交付：另行验收\n\n## 问题\n'+('\n'.join('- '+e for e in report['errors']) or '- 无已发现的机械错误')+'\n\n## 验收边界\n'+report['deliveryNote']+'\n'
    atomic(w/'标准数据包检查.md',text)
    return report

def snapshot(package):
    p=Path(package).resolve(strict=True); out=[]
    for f in sorted(p.rglob('*')):
        if f.is_file():
            if not f.resolve().is_relative_to(p): raise ValueError('External symlink in package')
            out.append([str(f.relative_to(p)),digest(f)])
    if not out: raise ValueError('Empty package')
    return out

def eval_init(a):
    w=work(a); valid_id(a.run); run=w/'测试'/a.run
    if run.exists(): raise ValueError('Run already exists; use a new run ID')
    q=Path(a.questions).resolve(strict=True); text=q.read_text()
    cases=re.findall(r'(?m)^## (Q[0-9A-Za-z_-]+)\b',text)
    if not cases or len(cases)!=len(set(cases)): raise ValueError('Questions require unique ## Q... headings')
    original=Path(a.package).resolve(strict=True)
    if run.resolve().is_relative_to(original): raise ValueError('Evaluation work must be outside package')
    snap=snapshot(original); run.mkdir(parents=True)
    frozen=run/'数据包'
    shutil.copytree(original,frozen)
    if snapshot(frozen)!=snap: raise ValueError('Snapshot differs from original; inspect source changes')
    atomic(run/'题目与判据.md',text,True)
    atomic(run/'版本快照.md','# 版本快照\n\n包位置：'+str(frozen)+'\n原包位置：'+str(original)+'\n时间：'+now()+'\n题目SHA256：'+digest(q)+'\n\n'+table(['包内路径','SHA256'],snap),True)
    atomic(run/'结果清单.md','# 结果清单\n\n'+table(['题目','判断','答案SHA256','评语','证据','评判者','时间'],[]),True)
    atomic(run/'受试指令.md','# 受试指令\n\n仅从指定数据包入口开始按需读取。记录实际读取路径，回答指定题目，并区分包内知识、推断和无答案。\n\n包位置：'+str(frozen)+'\n\n仅把测试问题交给受试者；题目与判据中的答案、源材料和其他轮答案不交给受试者。使用新上下文或已授权的隔离Agent，不用熟悉原课的同一上下文声称独立测试。\n',True)
    return {'run':str(run),'cases':cases,'snapshotFiles':len(snap),'status':'待实际答题，非已通过'}

def eval_record(a):
    w=work(a); run=w/'测试'/valid_id(a.run); case=valid_id(a.case)
    if case not in re.findall(r'(?m)^## (Q[0-9A-Za-z_-]+)\b',(run/'题目与判据.md').read_text()): raise ValueError('Unknown question')
    answer=Path(a.answer).read_text()
    if not answer.strip() or not a.reason.strip() or not a.evidence.strip() or not a.reviewer.strip(): raise ValueError('Answer, rationale, evidence and reviewer required')
    target=run/'答案'/(case+'.md')
    if target.exists(): raise ValueError('Answer already recorded; new run required for repeats')
    atomic(target,answer,True)
    rr=rows(run/'结果清单.md');rr.append([case,a.verdict,digest(target),a.reason,a.evidence,a.reviewer,now()])
    atomic(run/'结果清单.md','# 结果清单\n\n'+table(['题目','判断','答案SHA256','评语','证据','评判者','时间'],rr))
    return {'case':case,'verdictDeclaration':a.verdict,'graderIsHumanOrModel':True}

AMEND_HEADERS = ['勘误ID','题目','替代项','前项摘要','答案SHA256','原判断','当前判断','理由','依据路径','依据SHA256','裁定者','时间']
VERDICTS = ['通过','未通过','待判定']
def row_digest(row):
    return hashlib.sha256(json.dumps(row,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()

def eval_report(a):
    run=work(a)/'测试'/valid_id(a.run); text=(run/'版本快照.md').read_text()
    p=Path(re.search(r'(?m)^包位置：(.+)$',text).group(1))
    expected=rows(run/'版本快照.md'); actual=snapshot(p)
    q=(run/'题目与判据.md').read_text();cases=re.findall(r'(?m)^## (Q[0-9A-Za-z_-]+)\b',q)
    recorded=rows(run/'结果清单.md'); errors=[]; states={}; invalid=set()
    if expected!=actual: errors.append('Package version changed during test')
    qsha=re.search(r'(?m)^题目SHA256：(.+)$',text).group(1)
    if digest(run/'题目与判据.md')!=qsha: errors.append('Questions/basis changed during test')
    for r in recorded:
        if len(r)!=7 or r[0] not in cases or r[1] not in VERDICTS or r[0] in states:
            errors.append('Invalid/duplicate original grade'); invalid.update(cases); continue
        case=r[0];pth=run/'答案'/(case+'.md')
        if not pth.is_file() or digest(pth)!=r[2]:
            errors.append('Answer changed: '+case); invalid.add(case)
        states[case]={'case':case,'verdict':r[1],'originalVerdict':r[1],'answerSha256':r[2],
                      'amendmentId':'initial','reason':r[3],'evidence':r[4],'reviewer':r[5],'time':r[6],
                      'gradeDigest':row_digest(r)}
    amendments=rows(run/'评分勘误.md');seen=set();basis_issues=[];history_warnings=[];basis_errors={}
    for r in amendments:
        if len(r)!=12 or r[0] in seen or r[1] not in states:
            errors.append('Invalid/duplicate amendment');invalid.update(states);continue
        aid,case,previous,prevsha,answer,old,new,reason,basis,bsha,reviewer,time=r;seen.add(aid);state=states[case]
        if (previous!=state['amendmentId'] or prevsha!=state['gradeDigest'] or
            answer!=state['answerSha256'] or old!=state['verdict'] or new not in VERDICTS or
            not reason.strip() or not reviewer.strip() or not time.strip()):
            errors.append('Amendment chain invalid: '+aid);invalid.add(case);continue
        bp=Path(basis)
        if not bp.is_file() or digest(bp)!=bsha:
            basis_issues.append((case,aid,'Amendment basis changed/missing: '+aid))
        state.update(verdict=new,amendmentId=aid,reason=reason,evidence=basis,basisSha256=bsha,
                     reviewer=reviewer,time=time,gradeDigest=row_digest(r))
    for case,aid,error in basis_issues:
        if states[case]['amendmentId']==aid:
            errors.append(error);invalid.add(case);basis_errors.setdefault(case,[]).append(error)
        else:history_warnings.append(error+' (superseded)')
    for state in states.values():state['declaredVerdict']=state['verdict']
    for case in invalid:
        if case in states:states[case]['verdict']='待判定'
    original={v:sum(len(r)==7 and r[1]==v for r in recorded) for v in VERDICTS}
    return {'cases':len(cases),'recorded':len(recorded),'pending':[q for q in cases if q not in states],
            'counts':{v:sum(s['verdict']==v for s in states.values()) for v in VERDICTS},
            'originalCounts':original,'effectiveResults':[states[q] for q in cases if q in states],
            'amendments':len(amendments),'integrityErrors':errors,'basisErrors':basis_errors,
            'historyWarnings':history_warnings,'semanticGradesAutomaticallyVerified':False}

def eval_amend(a):
    w=work(a);run=w/'测试'/valid_id(a.run);case=valid_id(a.case);aid=valid_id(a.id)
    if aid=='initial':raise ValueError('initial is reserved for the original grade')
    if any(r[0]==aid for r in rows(run/'评分勘误.md')):raise ValueError('Amendment ID already exists')
    report=eval_report(a)
    if any(e not in report['basisErrors'].get(case,[]) for e in report['integrityErrors']):
        raise ValueError('Resolve input/chain integrity errors before amending grades')
    current=next((s for s in report['effectiveResults'] if s['case']==case),None)
    if current is None:raise ValueError('Cannot amend an unrecorded/unknown case')
    if a.supersedes!=current['amendmentId']:raise ValueError('Stale amendment predecessor')
    if a.verdict not in VERDICTS or not a.reason.strip() or not a.reviewer.strip():raise ValueError('Valid verdict, reason and reviewer required')
    basis=Path(a.basis).resolve(strict=True)
    if not basis.is_file() or not basis.read_text().strip():raise ValueError('Nonempty adjudication basis file required')
    if report['basisErrors'].get(case) and str(basis)==current['evidence']:
        raise ValueError('Use a new adjudication file for changed/missing basis')
    # Keep adjudication evidence separate from immutable test input, original grades and amendments.
    fixed=[run/'题目与判据.md',run/'版本快照.md',run/'结果清单.md',run/'评分勘误.md']
    if basis.is_relative_to(run/'数据包') or basis.is_relative_to(run/'答案') or basis in fixed:
        raise ValueError('Use a separate adjudication basis file')
    rr=rows(run/'评分勘误.md');rr.append([aid,case,a.supersedes,current['gradeDigest'],current['answerSha256'],
        current['declaredVerdict'],a.verdict,a.reason,str(basis),digest(basis),a.reviewer,now()])
    atomic(run/'评分勘误.md','# 评分勘误\n\n'+table(AMEND_HEADERS,rr))
    return {'case':case,'amendmentId':aid,'supersedes':a.supersedes,'verdictDeclaration':a.verdict,
            'originalAnswerUnchanged':True,'semanticGradesAutomaticallyVerified':False}

def parser():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--version',action='version',version=VERSION)
    sub=p.add_subparsers(dest='command',required=True)
    def cmd(n,fn):
        s=sub.add_parser(n);s.set_defaults(fn=fn);return s
    def workspace(s):s.add_argument('--work',required=True)
    s=cmd('prepare',prepare);s.add_argument('--course',required=True);s.add_argument('--source',action='append',required=True);s.add_argument('--work');s.add_argument('--refresh',action='store_true')
    s=cmd('read',read_source);workspace(s);s.add_argument('--source',required=True);s.add_argument('--start',type=int,default=1);s.add_argument('--end',type=int)
    s=cmd('image-prompt',image_prompt);workspace(s);s.add_argument('--id',required=True)
    s=cmd('image-save',image_save);workspace(s);s.add_argument('--id',required=True);s.add_argument('--from',dest='input',required=True);s.add_argument('--status',choices=['待复核','已核验'],default='待复核');s.add_argument('--tool')
    s=cmd('map',add_map);workspace(s);s.add_argument('--id',required=True);s.add_argument('--source',required=True);s.add_argument('--start',type=int,required=True);s.add_argument('--end',type=int,required=True);s.add_argument('--target',required=True);s.add_argument('--heading',required=True);s.add_argument('--note',required=True)
    s=cmd('checkpoint',checkpoint);workspace(s);s.add_argument('--file',dest='files',action='append',required=True);s.add_argument('--next',required=True)
    s=cmd('resume',resume);workspace(s)
    s=cmd('check',check);workspace(s);s.add_argument('--package',required=True)
    s=cmd('package-check',package_check);workspace(s);s.add_argument('--ksf-root',required=True);s.add_argument('--ref',required=True);s.add_argument('--allow-draft',action='store_true')
    s=cmd('eval-init',eval_init);workspace(s);s.add_argument('--run',required=True);s.add_argument('--package',required=True);s.add_argument('--questions',required=True)
    s=cmd('eval-record',eval_record);workspace(s);s.add_argument('--run',required=True);s.add_argument('--case',required=True);s.add_argument('--answer',required=True);s.add_argument('--verdict',choices=['通过','未通过','待判定'],required=True);s.add_argument('--reason',required=True);s.add_argument('--evidence',required=True);s.add_argument('--reviewer',required=True)
    s=cmd('eval-amend',eval_amend);workspace(s);s.add_argument('--run',required=True);s.add_argument('--case',required=True);s.add_argument('--id',required=True);s.add_argument('--supersedes',required=True);s.add_argument('--verdict',choices=VERDICTS,required=True);s.add_argument('--reason',required=True);s.add_argument('--basis',required=True);s.add_argument('--reviewer',required=True)
    s=cmd('eval-report',eval_report);workspace(s);s.add_argument('--run',required=True)
    return p

def main():
    a=parser().parse_args()
    try:
        out=a.fn(a);print(json.dumps(out,ensure_ascii=False,indent=2))
        if a.command in ['check','package-check'] and not out['passed']: return 1
        if a.command=='eval-report' and out['integrityErrors']: return 1
        return 0
    except (ValueError,OSError,UnicodeError) as e:
        print(json.dumps({'error':str(e)},ensure_ascii=False),file=sys.stderr);return 2
if __name__=='__main__':sys.exit(main())
