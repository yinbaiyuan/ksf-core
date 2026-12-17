#!/usr/bin/env python3
"""Book extraction mechanics. Markdown artifacts; model owns semantic decisions."""
import argparse, hashlib, html, json, os, re, shutil, subprocess, sys, tempfile
from collections import Counter, defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

VERSION = '0.1.0'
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
def cells(line):
    line=line.removeprefix('|')
    if line.endswith('|') and not line.endswith(r'\|'): line=line[:-1]
    return [html.unescape(c.strip().replace(r'\|','|')) for c in re.split(r'(?<!\\)\|',line)]

def rows(p,widths=None):
    if not p.exists(): return []
    lines=[line.strip() for line in p.read_text(encoding='utf-8-sig').splitlines()]
    if not widths:
        return [cells(line) for line in lines if line.startswith('|')][2:]
    # Facts and mappings are rewritten as one table. Never omit a compact,
    # indented or malformed row by silently treating it as surrounding prose.
    pipes=[i for i,line in enumerate(lines) if '|' in line]
    if len(pipes)<2: raise ValueError('Missing table in '+str(p))
    start=pipes[0]; header=cells(lines[start]); separator=cells(lines[start+1])
    n=len(header)
    if (n not in widths or len(separator)!=n or not all(header) or
        not all(re.fullmatch(':?-+:?',s) for s in separator)):
        raise ValueError('Invalid table header in '+str(p))
    data=[]
    for i in range(start+2,len(lines)):
        if not lines[i] and i>pipes[-1]: break
        row=cells(lines[i])
        if len(row)!=n: raise ValueError(f'Invalid table row in {p} at line {i+1}')
        data.append(row)
    return data
def atomic(p, content, create=False):
    p = Path(p)
    if p.is_symlink(): raise ValueError('Refuse symlink output: ' + str(p))
    if create and p.exists(): raise ValueError('Output already exists: ' + str(p))
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.' + p.name, dir=p.parent)
    try:
        if isinstance(content,bytes):
            with os.fdopen(fd, 'wb') as f: f.write(content)
        else:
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
def local_source(w, r):
    # A portable source snapshot can move together with its sibling work tree.
    p=Path(r[1])
    if p.parent.name=='来源快照' and p.parent.parent.name==w.parent.name and not p.is_file():
        local=contained(w.parent,Path('来源快照')/p.name)
        if local.is_file() and digest(local)==r[2]: return [r[0],str(local),*r[2:]]
    return r

def report_path(w,directory,name,*,input_file=None,package=None,baseline=None):
    out=Path(directory or w).resolve()/name
    if out.is_symlink(): raise ValueError('Refuse symlink output: '+str(out))
    if package and out.is_relative_to(Path(package).resolve()):
        raise ValueError('Report directory cannot be inside the checked package')
    if baseline and out.is_relative_to(Path(baseline).resolve()):
        raise ValueError('Report directory cannot be inside the baseline directory')
    protected=[Path(local_source(w,r)[1]) for r in rows(w/'材料清单.md')]
    protected.extend(Path(r[3]) for r in rows(w/'图片识别/图片清单.md') if r[4]!='-')
    if input_file: protected.append(Path(input_file))
    exists=out.exists()
    if any(p==out or (exists and p.is_file() and p.samefile(out)) for p in protected):
        raise ValueError('Report would overwrite an input or registered source: '+str(out))
    return out

def source(w, sid):
    matches = [r for r in rows(w / '材料清单.md') if r[0] == sid]
    if len(matches) != 1: raise ValueError('Unknown source ID: ' + sid)
    return local_source(w,matches[0])
def check_source(r):
    p = Path(r[1])
    if not p.is_file() or digest(p) != r[2]: raise ValueError('Source changed or missing: ' + str(p))
    return p
def image_row(w, iid):
    hits = [r for r in rows(w / '图片识别/图片清单.md') if r[0] == iid]
    if len(hits) != 1: raise ValueError('Unknown image ID: ' + iid)
    return hits[0]
def strip_code(s): return re.sub(r'(?ms)^(`{3,}|~{3,}).*?^\1[^\n]*$', '', s)
# Some book exports leave spaces in local paths. Keep quoted titles outside
# the path, and never consume a neighbouring link or the next line as its title.
INLINE_TARGET = (r'\[[^\]\n]*\]\([ \t]*(?:<([^>\n]+)>|((?:[^()<>\n]|\([^()\n]*\))+?))'
                 r'''(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'))?[ \t]*\)''')
def links(s):
    for m in re.finditer('!?'+INLINE_TARGET, s):
        yield m.start(), (m[1] or m[2]).strip()
def image_links(s):
    for m in re.finditer('!'+INLINE_TARGET, s):
        yield m.start(), (m[1] or m[2]).strip()

def source_images(path, text):
    if path.suffix.lower() in IMAGE_EXT:
        yield '1', str(path)
    elif path.suffix.lower()=='.md':
        line=1; previous=0
        for offset,url in image_links(text):
            line+=text.count('\n',previous,offset); previous=offset
            remote=urlsplit(url).scheme and not url.startswith('/')
            yield str(line), url if remote else str((path.parent/unquote(url.split('#')[0])).resolve())

def image_warnings(path,text,count):
    if path.suffix.lower()=='.md' and len(re.findall(r'!\[[^\]\n]*\]\(',text))!=count:
        return ['Unparsed inline image references; inspect source: '+str(path)]
    return []
def heading_slugs(s):
    counts = {}; out = set()
    for h in re.findall(r'(?m)^#{1,6}\s+(.+?)\s*#*$', strip_code(s)):
        slug = re.sub(r'[^\w\-\s]', '', h.lower()).replace(' ', '-')
        n = counts.get(slug, 0); counts[slug] = n + 1
        out.add(slug + ('-' + str(n) if n else ''))
    return out

IMAGE_HEADERS=['ID','来源ID','行号','路径','SHA256','处理','上下文SHA256','记录SHA256']
def write_images(w, data):
    atomic(w/'图片识别/图片清单.md','# 图片清单\n\n> 同图逐次保留。只使用清单中当前有效记录，历史记录只供追溯。\n\n'+
           table(IMAGE_HEADERS,[r+['-']*(len(IMAGE_HEADERS)-len(r)) for r in data]))

def image_context(lines,n):
    return '\n'.join(f'{j+1}: {lines[j]}' for j in range(max(0,n-9),min(len(lines),n+8)))

def record_valid(w,r):
    f=w/'图片识别/识别记录'/(valid_id(r[0])+'.md')
    if not f.is_file(): return False
    head=f.read_text().split('\n## ',1)[0].splitlines()
    if not head or head[0]!='# '+r[0] or '图片SHA256：'+r[4] not in head or '核验声明：已核验' not in head: return False
    if len(r)<8 or r[7]=='-': return not any(t.startswith('上下文SHA256：') for t in head)
    return digest(f)==r[7] and '上下文SHA256：'+r[6] in head

def prepare(a):
    book = Path(a.book).resolve(strict=True)
    if not book.is_dir(): raise ValueError('book must be a directory')
    w = Path(a.work).resolve() if a.work else book / '萃取工作'
    files = []
    for f in a.source:
        p = contained(book, f)
        if p.suffix.lower() not in IMAGE_EXT | {'.md','.txt','.csv','.json','.jsonl'}:
            raise ValueError('Register a verified text rendition with original page or chapter locators, not a binary book')
        if not p.is_file(): raise ValueError('Source file missing: ' + str(p))
        if p.is_relative_to(w): raise ValueError('Do not register working outputs as sources')
        if p not in files: files.append(p)
    old = [local_source(w,r) for r in rows(w / '材料清单.md')]; oldpaths = {r[1]: r for r in old}
    # Refuse changing registered source scope silently; refresh allows same IDs with updated hashes.
    if old and set(oldpaths) != set(map(str, files)): raise ValueError('Source scope changed; use a separate work directory')
    if old and not a.refresh and any(digest(p) != oldpaths[str(p)][2] for p in files):
        raise ValueError('Sources changed; inspect differences, then use --refresh')
    sr = []; images = []; warnings = []
    previous = rows(w / '图片识别/图片清单.md')
    keys=defaultdict(deque); used=set()
    occurrences=Counter(r[0] for r in previous)
    for r in previous: keys[tuple(r[1:4])].append(r)
    reserved=[r[0] for r in previous]+[p.stem for p in (w/'图片识别/识别记录').glob('img-*.md')]
    next_id=max([int(i[4:]) for i in reserved if re.fullmatch(r'img-\d+',i)] or [0])
    for i, p in enumerate(files, 1):
        sid = oldpaths[str(p)][0] if str(p) in oldpaths else f'src-{i:04d}'
        istext = p.suffix.lower() in {'.md', '.txt', '.csv', '.json', '.jsonl'}
        text = p.read_text('utf-8') if istext else ''
        sr.append([sid, str(p), digest(p), str(len(text.splitlines())) if istext else '-', '待核验'])
        refs = list(source_images(p,text))
        warnings.extend(image_warnings(p,text,len(refs)))
        lines=text.splitlines()
        for loc, ip in refs:
            sha = digest(ip) if Path(ip).is_absolute() and Path(ip).is_file() else '-'
            queue=keys.get((sid,loc,ip),[])
            prev=queue.popleft() if queue else None
            if prev and prev[0] not in used: iid=prev[0]
            else:
                next_id+=1; iid=f'img-{next_id:04d}'; prev=None
            used.add(iid)
            ctx=row_digest(image_context(lines,int(loc)))
            state='待识别'; record_sha='-'
            if prev and sha!='-' and prev[4]==sha:
                same=(prev[6]==ctx if len(prev)>6 and prev[6]!='-' else
                      oldpaths.get(str(p),[None,None,None])[2]==sr[-1][2])
                state=prev[5] if same and occurrences[iid]==1 else '待复核'
                if state=='已核验' and not record_valid(w,prev): state='待复核'
                if same and len(prev)>7: record_sha=prev[7]
            images.append([iid,sid,loc,ip,sha,state,ctx,record_sha])
    atomic(w / '材料清单.md', '# 材料清单\n\n写前核准：必需\n\n' + table(['ID','路径','SHA256','行数','核验'],sr))
    write_images(w,images)
    if not (w / '来源映射.md').exists(): atomic(w / '来源映射.md', '# 来源映射\n\n' + table(MAP_HEADERS,[]))
    if not (w / '进度.md').exists(): atomic(w / '进度.md', '# 进度\n\n下一步：完整阅读已登记来源，核对章节与图片。\n')
    return {'version':VERSION,'work':str(w),'sources':len(sr),'images':len(images),'warnings':warnings,'semanticVerified':False}

def read_source(a):
    r = source(work(a), a.source); p = check_source(r)
    if p.suffix.lower() in IMAGE_EXT:
        raise ValueError('Standalone image: use image-prompt with the ID in 图片清单.md')
    ls = p.read_text().splitlines()
    end = a.end or min(len(ls), a.start + 159)
    if a.start < 1 or end < a.start or end > len(ls): raise ValueError('Invalid line range')
    return {'source':a.source,'sha256':r[2],'start':a.start,'end':end,'total':len(ls),'text':'\n'.join(f'{i}: {ls[i-1]}' for i in range(a.start,end+1)),'readCompletionDeclared':False}

def image_prompt(a):
    w = work(a); r = image_row(w, a.id); p = Path(r[3])
    if r[4] == '-' or not p.is_file(): raise ValueError('Local image unavailable; resolve resource first')
    if digest(p) != r[4]: raise ValueError('Image changed; inspect and refresh source inventory')
    sr = source(w,r[1]); sp = check_source(sr)
    ls = sp.read_text().splitlines() if sp.suffix.lower() in {'.md','.txt'} else []
    context=image_context(ls,int(r[2]))
    if len(r)>6 and r[6] not in ('-',row_digest(context)): raise ValueError('Image context changed; refresh inventory')
    return {'image_id':r[0],'path':str(p),'sha256':r[4],'context':context,
            'call':'const r = await tools.view_image({path: '+json.dumps(str(p),ensure_ascii=False)+'}); image(r.image_url);',
            'instruction':'缩图只供定位。回看原书图版、跨页表、局部放大图和勘误。核图号、图注、单位、图例与脚注，检查表格首尾及续表的行列关系。区分图中事实、解释和未知。知识写回首行填“关键：去向与判断”“合并：同义去向及理由”或“无新增：理由”。只筛查或未看清先标待复核。程序不代读图。',
            'record':str(w / '图片识别/识别记录' / (r[0]+'.md'))}

IMAGE_SECTIONS = ['来源与调用','图中可见事实','结构与关系','结合上下文的解释','可写入知识正文的内容','未知与复核','知识写回']
def image_save(a):
    w=work(a); r=image_row(w,a.id); p=Path(r[3])
    if r[4]=='-' or not p.is_file() or digest(p)!=r[4]: raise ValueError('Image missing or changed')
    text=Path(a.input).read_text()
    sections={}
    for title in IMAGE_SECTIONS:
        m=re.search(r'(?ms)^## '+re.escape(title)+r'[ \t]*\n(.*?)(?=^## |\Z)',text)
        if not m or not re.sub(r'[-\s]', '', m.group(1)): raise ValueError('Missing/nonempty section: '+title)
        sections[title]=m.group(1).strip()
    if re.search(r'<[^>]+>|待填写',text): raise ValueError('Unfilled placeholders in image record')
    if a.status=='已核验' and not (a.tool or '').strip(): raise ValueError('--tool is required for reviewed declaration')
    choice=''
    if a.status=='已核验':
        line=sections['知识写回'].splitlines()[0]
        match=re.fullmatch(r'(?:[-*+]\s+)?(关键|合并|无新增)[：:]\s*(\S.*)',line)
        if not match or re.match(r'^(?:[-—]+$|待复核|待定|仅筛查)',match[2]):
            raise ValueError('知识写回首行须说明“关键：去向与判断”“合并：去向与理由”或“无新增：理由”。仅筛查时用 --status 待复核')
        choice=match[1]
    target=w/'图片识别/识别记录'/(valid_id(a.id)+'.md')
    ctx=row_digest(image_prompt(a)['context'])
    history=''
    if target.exists():
        reason=(getattr(a,'reason',None) or '').strip()
        if not reason or '\n' in reason: raise ValueError('Provide a one-line --reason to supersede a record')
        old=digest(target)
        archive=w/'图片识别/历史记录'/a.id/(old+'.md')
        if not archive.exists(): atomic(archive,target.read_text(),True)
        if digest(archive)!=old: raise ValueError('Image history hash mismatch')
        history=f'替代记录SHA256：{old}\n替代理由：{reason}\n'
    atomic(target,f'# {a.id}\n\n图片SHA256：{r[4]}\n上下文SHA256：{ctx}\n核验声明：{a.status}\n图像取舍：{choice or "待复核"}\n实际工具声明：{a.tool or "未声明"}\n记录时间：{now()}\n'+history+'\n'+text)
    rr=rows(w/'图片识别/图片清单.md')
    for row in rr:
        if row[0]==a.id: row[5:]=[a.status,ctx,digest(target)]
    write_images(w,rr)
    return {'record':str(target),'statusDeclaration':a.status,'imageDecision':choice or '待复核','actualVisionIndependentlyVerified':False}

FACT_HEADERS=['来源ID','起行','止行','图片ID或-','核对项','核准内容','限制或未知','处理']
MAP_HEADERS=['知识ID','来源ID','起行','止行','来源SHA256','正文路径','标题','正文SHA256','说明','关联事实SHA256','登记时核准记录SHA256']
BOUND_FACTS='映射按关联事实核准：1'

def image_decisions(w):
    """Only new, explicitly reviewed records carry a decision."""
    key,legacy=[],[]
    for r in rows(w/'图片识别/图片清单.md'):
        if r[5]!='已核验': continue
        f=w/'图片识别/识别记录'/(valid_id(r[0])+'.md')
        if not f.is_file(): continue  # resume reports missing records separately
        head=f.read_text().split('\n## ',1)[0].splitlines()
        if '图像取舍：关键' in head: key.append(r[0])
        elif not any(line.startswith('图像取舍：') for line in head): legacy.append(r[0])
    return key,legacy

def require_key_facts(w,basis):
    key,legacy=image_decisions(w)
    missing=set(key)-{row[3] for row,_ in basis}
    if missing: raise ValueError('关键图未列入核准表，请逐图补充实际判断依据：'+', '.join(sorted(missing)))
    return key,legacy

def fact_entries(w, facts):
    if not facts: raise ValueError('No critical facts to verify')
    basis=[]; sources={}; images={}
    for row in facts:
        if (len(row)!=len(FACT_HEADERS) or not all(row) or row[-1] not in ('核准','保留未知')
            or any(cell in ('待填','待填写','待核验','-') for cell in row[4:7])):
            raise ValueError('Incomplete fact or unresolved decision')
        sid,start,end,iid=row[:4]
        if sid not in sources:
            sr=source(w,sid); check_source(sr); sources[sid]=sr
        sr=sources[sid]
        if Path(sr[1]).suffix.lower() in IMAGE_EXT and iid=='-':
            raise ValueError('Standalone image fact requires its image ID: '+sid)
        if not 1<=int(start)<=int(end)<=max(1,int(sr[3]) if sr[3]!='-' else 1):
            raise ValueError('Fact outside source')
        evidence=[sid,sr[2]]
        if iid!='-':
            if iid not in images:
                r=image_row(w,iid)
                if r[5]!='已核验' or not record_valid(w,r):
                    raise ValueError('Fact requires reviewed image: '+iid)
                image_prompt(argparse.Namespace(work=w,id=iid))
                images[iid]=(r,digest(w/'图片识别/识别记录'/(iid+'.md')))
            r,record_sha=images[iid]
            if r[1]!=sid or not int(start)<=int(r[2])<=int(end):
                raise ValueError('Fact requires reviewed image in source range: '+iid)
            evidence.extend([iid,r[4],record_sha])
        basis.append([row,evidence])
    return basis

def noted_images(mapping):
    return set(re.findall(r'(?<![A-Za-z0-9_-])img-\d+(?![A-Za-z0-9_-])',mapping[8]))

def mapping_basis(mapping,basis):
    # Hash a projection, not the entire preflight. An empty projection is also a
    # commitment: adding the first fact in this span must invalidate the old map.
    sid,start,end=mapping[1:4]
    ids=noted_images(mapping)
    related=[]
    for fact,evidence in basis:
        if (fact[0]==sid and int(fact[1])<=int(end) and int(start)<=int(fact[2])) or fact[3] in ids:
            related.append(row_digest([fact,evidence]))
    return row_digest([mapping[:4],sorted(ids),sorted(related)])

def map_rows(w):
    data=rows(w/'来源映射.md',(9,len(MAP_HEADERS)))
    seen=set()
    for r in data:
        if len(r)==9: r.extend(['-','-'])
        key=tuple(r[:4])
        if key in seen or not all(r[:8]) or not 1<=int(r[2])<=int(r[3]):
            raise ValueError('Invalid or duplicate source mapping: '+r[0])
        seen.add(key)
    return data

def missing_history(w,maps):
    record=w/'写前核准.md'
    current=digest(record) if record.is_file() else None
    missing=set()
    for sha in {r[10] for r in maps if r[9:]!=['-','-']}:
        if sha==current: continue
        if not re.fullmatch('[0-9a-f]{64}',sha):
            missing.add(sha); continue
        archive=w/'核准历史'/(sha+'.md')
        if (archive.parent.is_symlink() or archive.is_symlink() or
            not archive.is_file() or digest(archive)!=sha):
            missing.add(sha)
    return missing

def map_review(w,maps,basis,required):
    review=[]; legacy=[]; missing=missing_history(w,maps)
    for r in maps:
        if r[9:]==['-','-']:
            if not required:
                legacy.append(r[0]); continue
            reason='旧映射缺少核准依据'
        elif r[10] in missing:
            reason='登记时核准记录缺失或受损，请先恢复原件'
        elif not basis or mapping_basis(r,basis)!=r[9]:
            reason='关联事实或图像依据已变化'
        else:
            continue
        review.append(dict(id=r[0],source=r[1],start=int(r[2]),end=int(r[3]),
                           target=r[5],heading=r[6],note=r[8],reason=reason,recordSha256=r[10]))
    return dict(mappingsRequiringReview=review,legacyUnboundMappings=legacy)

def preflight(a):
    w=work(a); out=report_path(w,a.report_dir,'写前核准.md',input_file=a.input)
    facts=rows(Path(a.input),(len(FACT_HEADERS),)); basis=fact_entries(w,facts); sha=row_digest(basis)
    require_key_facts(w,basis)
    local=w/'写前核准.md'
    required=out==local or (local.is_file() and BOUND_FACTS in local.read_text().splitlines())
    status=map_review(w,map_rows(w),basis,required)
    # Keep the exact superseded record, including evidence versions. An
    # unchanged preflight must not create history or invalidate checkpoints.
    header='事实及依据SHA256：'+sha
    prior=''
    if out.is_file():
        old=out.read_bytes(); lines=old.decode('utf-8').splitlines()
        if not lines or lines[0]!='# 关键事实核准': raise ValueError('Not a generated preflight: '+str(out))
        if BOUND_FACTS in lines and header in lines and rows(out,(len(FACT_HEADERS),))==facts:
            return dict(facts=len(facts),basisSha256=sha,record=str(out),semanticVerified=False,**status)
        previous=hashlib.sha256(old).hexdigest()
        archive=contained(out.parent,Path('核准历史')/(previous+'.md'))
        if not archive.exists(): atomic(archive,old,True)
        if digest(archive)!=previous: raise ValueError('Fact history hash mismatch')
        prior='上版核准记录SHA256：'+previous+'\n'
    versions=sorted({'- '+' '.join(evidence) for _,evidence in basis})
    atomic(out,'# 关键事实核准\n\n核准时间：'+now()+'\n'+header+'\n'+BOUND_FACTS+'\n'+prior+
           '仅固定核对声明和证据版本，语义与覆盖需另行审查。\n\n'+table(FACT_HEADERS,facts)+
           '\n## 来源版本（来源ID、来源摘要，涉及图片时追加图号、图片摘要、记录摘要）\n\n'+'\n'.join(versions)+'\n')
    return dict(facts=len(facts),basisSha256=sha,record=str(out),semanticVerified=False,**status)

def read_basis(w,record):
    basis=fact_entries(w,rows(record,(len(FACT_HEADERS),)))
    if '事实及依据SHA256：'+row_digest(basis) not in record.read_text().splitlines():
        raise ValueError('Facts or evidence changed; review before writing')
    return basis

def verify_facts(w, report_dir=None):
    record=w/'写前核准.md'
    external=Path(report_dir or w).resolve()/'写前核准.md'
    required='写前核准：必需' in (w/'材料清单.md').read_text()
    if not required and not record.exists():
        if not external.exists(): return None,[]
        record=external
    if not record.is_file(): raise ValueError('Run preflight before mapping or checking')
    basis=read_basis(w,record)
    if external!=record and external.exists() and sorted(read_basis(w,external))!=sorted(basis):
        raise ValueError('Preflight conflict between work and report directory; reconcile the records')
    return record,basis

def validate_range(path,sid,start,end,basis):
    if path.suffix.lower() in IMAGE_EXT:
        if not any(row[0]==sid and row[3]!='-' for row,_ in basis):
            raise ValueError('Preflight the standalone image before mapping: '+sid)
        total=1
    else:
        total=len(path.read_text().splitlines())
    if not 1<=start<=end<=total: raise ValueError('Mapping range outside source')

def add_map(a):
    w=work(a); record,basis=verify_facts(w)
    if not record or BOUND_FACTS not in record.read_text().splitlines():
        raise ValueError('Run preflight before mapping')
    require_key_facts(w,basis)
    r=source(w,a.source); sp=check_source(r)
    validate_range(sp,a.source,a.start,a.end,basis)
    target=Path(a.target).resolve(strict=True); text=target.read_text()
    if a.heading not in re.findall(r'(?m)^#{1,6}\s+(.+?)\s*#*$',text): raise ValueError('Target heading not found')
    rr=map_rows(w); key=(valid_id(a.id),a.source,str(a.start),str(a.end))
    if missing_history(w,[row for row in rr if tuple(row[:4])==key]):
        raise ValueError('Restore the original bound preflight record before remapping')
    item=[a.id,a.source,str(a.start),str(a.end),r[2],str(target),a.heading,digest(target),a.note]
    missing=noted_images(item)-{row[3] for row,_ in basis}
    if missing: raise ValueError('Declare referenced images in preflight: '+', '.join(sorted(missing)))
    item.extend([mapping_basis(item,basis),digest(record)])
    rr=[r for r in rr if tuple(r[:4])!=key]+[item]
    atomic(w/'来源映射.md','# 来源映射\n\n'+table(MAP_HEADERS,rr))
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
        p=Path(local_source(w,r)[1]); checks.append({'kind':'source','path':str(p),'unchanged':p.is_file() and digest(p)==r[2]})
    for pth,sha in rows(w/'进度.md'):
        p=Path(pth); checks.append({'kind':'output','path':str(p),'unchanged':p.is_file() and digest(p)==sha})
    review=[]
    for r in rows(w/'图片识别/图片清单.md'):
        if r[5]!='已核验' or not record_valid(w,r): review.append(r[0])
        p=Path(r[3]); checks.append({'kind':'image','path':r[3],'unchanged':r[4]!='-' and p.is_file() and digest(p)==r[4]})
    result={'imagesRequiringReview':review,'checks':checks,'changed':[r for r in checks if not r['unchanged']],
            'progress':(w/'进度.md').read_text(),'nextAction':'复核变化及其知识影响，按实际进度接续'}
    try:
        record,basis=verify_facts(w,getattr(a,'report_dir',None))
        result['keyImageIds'],result['legacyImageIds']=require_key_facts(w,basis)
        required=record==w/'写前核准.md' and BOUND_FACTS in record.read_text().splitlines()
        result.update(map_review(w,map_rows(w),basis,required),verifiedFactRows=len(basis))
        if result['mappingsRequiringReview']:
            result['nextAction']='逐项复核正文、关联工具与评分判据，确认后重登受影响的来源映射'
    except (ValueError,OSError) as e:
        result.update(factError=str(e),nextAction='核实定位和证据版本，重新执行 preflight 后检查受影响的映射')
    return result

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

# Recognize only a separate footer of local Markdown links. Keep every other
# byte (including line endings) significant, even when the old digest matches.
NAV_LINK=r'\[[^\[\]!\x60<>\r\n]+\]\((?!/)[^:\s()<>\[\]\\?#]+\.md(?:#[^:\s()<>\[\]\\?#]+)?\)'
NAV_LINE=re.compile(rf'(?:延伸阅读[ 　]+)?{NAV_LINK}(?:[ 　]+·[ 　]+{NAV_LINK})*[ \t]*(?:\r?\n)?')

def body_variants(raw):
    lines=raw.decode('utf-8').splitlines(keepends=True)
    start=len(lines)
    while start and NAV_LINE.fullmatch(lines[start-1]): start-=1
    if (start<2 or start==len(lines) or lines[start-1].strip()
            or not any(re.search(r'^延伸阅读|\[(?:回到|返回)',s) for s in lines[start:])):
        return {raw}
    # Adding/removing a footer can also add/remove its single blank separator.
    return {''.join(lines[:n]).encode() for n in (start,start-1)}

def target_hint(package,baseline,target,group):
    if not target.is_file(): return '待核','当前目标文件缺失'
    if not baseline: return '待核','未提供核准旧包'
    try:
        prior=contained(baseline,target.relative_to(package))
        if not prior.is_file(): return '待核','旧包缺少同路径文件'
        old=prior.read_bytes()
        if {r[7] for r in group}!={hashlib.sha256(old).hexdigest()}:
            return '待核','旧文件与过期映射的摘要不一致'
        current=target.read_bytes()
        if old!=current and body_variants(old) & body_variants(current):
            return '复核导航','仅文末导航及分隔行有差异，核对链接文字与去向'
    except (OSError,ValueError,RuntimeError):
        return '待核','无法安全比对同路径文件'
    return '先回源','无法排除正文变化'

def stale_section(report):
    if not report['staleTargets']: return ''
    return '\n## 过期映射按目标文件分组\n\n仅提示文件差异。仍须核对来源、事实与覆盖，逐条复核后重登。\n\n'+table(
        ['目标路径','映射行数','知识ID','复核提示','依据'],
        [[r['target'],r['mappingCount'],'、'.join(r['mappingIds']),r['reviewHint'],r['reason']] for r in report['staleTargets']])

def check(a):
    w=work(a); package=Path(a.package).resolve(); baseline=getattr(a,'baseline_dir',None)
    out=report_path(w,getattr(a,'report_dir',None),'文件检查.md',package=package,baseline=baseline)
    report=check_package(a.package); errors=report['errors']; warnings=report['warnings']
    rr=resume(a)
    errors.extend('Changed/missing '+i['kind']+': '+i['path'] for i in rr['changed'])
    if 'factError' in rr:
        errors.append(rr['factError'])
    else:
        for key in ('verifiedFactRows','mappingsRequiringReview','legacyUnboundMappings','keyImageIds','legacyImageIds'):
            report[key]=rr[key]
        if report['legacyImageIds']:
            warnings.append(f"旧图记录未声明取舍 {len(report['legacyImageIds'])} 处，复用前回看高风险原图。")
        if not report['verifiedFactRows']: warnings.append('Legacy work without preflight; no prior fact review inferred')
        if report['legacyUnboundMappings']:
            warnings.append('Legacy mappings without fact bindings; re-run preflight and map before reuse')
        for item in report['mappingsRequiringReview']:
            errors.append('{id} {source}:{start}-{end} → {target} / {heading}：{reason}，复核正文、关联工具与评分判据后重登映射'.format(**item))
    # Recount even if an old inventory is empty. Repeated references matter.
    images=rows(w/'图片识别/图片清单.md')
    expected=Counter()
    for src in rows(w/'材料清单.md'):
        p=Path(local_source(w,src)[1])
        if not p.is_file(): continue  # resume reported the missing source
        raw=p.read_text() if p.suffix.lower()=='.md' else ''
        refs=list(source_images(p,raw))
        warnings.extend(image_warnings(p,raw,len(refs)))
        expected.update((src[0],line,path) for line,path in refs)
    actual=Counter(tuple(r[1:4]) for r in images)
    if expected!=actual:
        errors.append(f'Image inventory mismatch: {sum((expected-actual).values())} missing, '
                      f'{sum((actual-expected).values())} unexpected. Re-run prepare and review images.')
    seen=set()
    for r in images:
        if r[0] in seen: errors.append('Duplicate image ID: '+r[0])
        seen.add(r[0])
        if r[5]!='已核验': errors.append('Unreviewed image: '+r[0]); continue
        if r[0] in rr['imagesRequiringReview']: errors.append('Missing/stale image record: '+r[0])
    try: maps=map_rows(w)
    except ValueError as e:
        if str(e) not in errors: errors.append(str(e))
        maps=[]
    if not maps: errors.append('No source mappings')
    # A key image must be covered by a mapping span or an explicit note.
    unlinked=set(rr.get('keyImageIds',()))-{iid for row in maps for iid in noted_images(row)}
    for iid,sid,line,*_ in images:
        if iid in unlinked and not any(
                row[1]==sid and int(row[2])<=int(line)<=int(row[3]) for row in maps):
            errors.append('关键图缺少来源映射：'+iid)
    image_basis=None; stale=defaultdict(list)
    for r in maps:
        try:
            src=source(w,r[1]); sp=check_source(src)
            if src[2]!=r[4]: raise ValueError('mapping source SHA mismatch')
            if sp.suffix.lower() in IMAGE_EXT and image_basis is None:
                _,image_basis=verify_facts(w,getattr(a,'report_dir',None))
            validate_range(sp,r[1],int(r[2]),int(r[3]),image_basis)
        except (ValueError, OSError) as e: errors.append(r[0]+': '+str(e))
        try:
            tp=Path(r[5]).resolve()
            if not tp.is_relative_to(package): raise ValueError('mapping target outside this package')
            if not tp.is_file() or digest(tp)!=r[7]:
                stale[tp].append(r)
                raise ValueError('mapping target stale')
            if r[6] not in re.findall(r'(?m)^#{1,6}\s+(.+?)\s*#*$',tp.read_text()): raise ValueError('mapping heading missing')
        except (ValueError, OSError) as e: errors.append(r[0]+': '+str(e))
    # Book records have their own gate. A file pass is never a full-book verdict.
    if (w/'书目范围.md').exists() or (w/'篇章核对.md').exists():
        try:
            meta=json.loads((w/'书目范围.md').read_text(encoding='utf-8').split('\n\n',1)[-1])
            report['bookScope']=scope_check(argparse.Namespace(work=w,edition=meta['edition'],scope=meta['scope']))
            if not report['bookScope']['passed']: errors.append('Incomplete chapter ledger: run scope-check')
        except (ValueError,OSError,KeyError,TypeError,AttributeError) as e:
            errors.append('Invalid chapter ledger: '+str(e))
    else:
        report['bookScope']=None
        warnings.append('No book scope declared. Only file checks available.')
    report['staleTargets']=[]
    for target,group in sorted(stale.items()):
        hint,reason=target_hint(package,baseline,target,group)
        report['staleTargets'].append(dict(target=str(target),mappingCount=len(group),mappingIds=sorted({r[0] for r in group}),
                                           reviewHint=hint,reason=reason))
    warnings.append('Coverage, actual image viewing, mapping meaning and knowledge correctness require model/source review')
    report['standardObjectVerified']=False
    report['passed']=not errors
    content='# 文件检查\n\n时间：'+now()+'\n程序检查：'+('通过' if not errors else '未通过')+'\n语义质量：另行核验\n\n## 问题\n'+('\n'.join('- '+e for e in errors) or '- 无已发现的机械错误')+'\n\n## 检查边界\n'+'\n'.join('- '+v for v in warnings)+'\n'
    atomic(out,content+stale_section(report))
    return report

def native_package(ksf_root, reference, source='user', source_root=None, candidate=False):
    root=Path(ksf_root).resolve(strict=True); launcher=root/'.agents/ksf'
    if not launcher.is_file(): raise ValueError('KSF launcher not found')
    if not re.fullmatch(r'data-package\.[^.@/\\\s]+\.[^.@/\\\s]+@[0-9]+\.[0-9]+\.[0-9]+',reference):
        raise ValueError('Exact data-package ID@version required')
    if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_.-]*',source) or source in ('effective','all'):
        raise ValueError('Explicit source ID required')
    if source_root and source=='user': raise ValueError('Shared source ID required for --source-root')
    def call(*args):
        r=subprocess.run([str(launcher),*args,'--json'],cwd=root,capture_output=True,text=True)
        try: result=json.loads(r.stdout)
        except ValueError: raise ValueError('Native object command returned invalid JSON: '+r.stderr[:300])
        if r.returncode or not result.get('ok') or result.get('errors'):
            raise ValueError('Native check failed: '+json.dumps(result.get('errors'),ensure_ascii=False))
        return result['data']
    def verify(obj,base,meta):
        if obj.get('source')!=source or meta['id']+'@'+meta['version']!=reference:
            raise ValueError('Native object identity mismatch')
        actual=(root/obj['path']).resolve(strict=True)
        directory=contained(base,'能力/数据包')
        if source=='user':
            if actual!=(directory/meta['id']/'datapackage.md').resolve(): raise ValueError('Native user datapackage path mismatch')
        elif (Path(obj['source_root']).resolve()!=base or Path(obj['directory']).resolve()!=actual.parent or
              actual.parent.parent!=directory or actual.name!='datapackage.md'):
            raise ValueError('Native shared datapackage path mismatch')
        if not actual.is_file(): raise ValueError('Missing native object')
        return dict(root=str(root),directory=str(actual.parent),id=meta['id'],version=meta['version'],
                    status=meta['status'],source=source,nativeValid=True)
    repo=None
    if source_root:
        base=Path(source_root).resolve(strict=True)
        data=call('source','check','--path',str(base))
        if data.get('valid') is not True or data['id']!=source or Path(data['path']).resolve()!=base:
            raise ValueError('Shared repository identity mismatch')
        matches=[o for o in data['objects'] if o['id']+'@'+o['version']==reference]
        if len(matches)!=1: raise ValueError('Expected one exact source member')
        repo=verify(matches[0],base,matches[0])
        if candidate: return dict(repo,installedVerified=False)
    params=[reference,'--source',source]
    if call('data-package','check',*params).get('valid') is not True: raise ValueError('Native object invalid')
    obj=call('data-package','read',*params,'--part','metadata')['object']
    base=root if source=='user' else contained(root/'.agents/user-data/ability-store/packages'/source,obj['source_root'])
    installed=verify(obj,base,obj['metadata'])
    if not repo: return dict(installed,installedVerified=source!='user')
    manifest=delivery_files(repo['directory'])
    if repo['status']!=installed['status'] or manifest!=delivery_files(installed['directory']):
        raise ValueError('Repository and installed package differ')
    return dict(repo,installedDirectory=installed['directory'],installedVerified=True,
                ignoredNames=['.DS_Store'],identicalFiles=len(manifest),snapshotSha256=row_digest(manifest))

def delivery_files(directory):
    # Finder adds local metadata outside the distributed package. Keep historical snapshots exact.
    return [r for r in snapshot(directory) if Path(r[0]).name!='.DS_Store']

def package_check(a):
    w=work(a); obj=native_package(a.ksf_root,a.ref,getattr(a,'source','user'),getattr(a,'source_root',None),a.allow_draft)
    if obj.get('installedVerified') and not getattr(a,'source_root',None):
        # Manufacturing records point into a source checkout. Only accept it via KSF source
        # identity and an exact match to the installed tree, never via a basename heuristic.
        try: mappings=map_rows(w)
        except ValueError: mappings=[]  # check reports the malformed table
        if mappings:
            target=Path(mappings[0][5]).resolve()
            if not target.is_relative_to(Path(obj['directory'])):
                base=next((p.parent.parent for p in target.parents if p.name=='数据包' and p.parent.name=='能力'),None)
                if base: obj=native_package(a.ksf_root,a.ref,a.source,base,False)
    directory=getattr(a,'report_dir',None); baseline=getattr(a,'baseline_dir',None)
    out=report_path(w,directory,'标准数据包检查.md',package=obj['directory'],baseline=baseline)
    report=check(argparse.Namespace(work=str(w),package=obj['directory'],report_dir=directory,baseline_dir=baseline))
    report['standardObjectVerified']=True;report['object']=obj
    if obj['status']!='active' and not a.allow_draft: report['errors'].append('Final delivery requires active standard object; current status: '+obj['status'])
    if obj['status'] not in ['draft','active']:report['errors'].append('Archived object cannot be delivered')
    report['passed']=not report['errors'];report['deliveryReady']=False
    report['deliveryNote']='Mechanical/identity checks only; source coverage, semantic review and actual progressive reading are required separately.'
    report['mode']='candidate' if a.allow_draft else 'final-object'
    receipt=''
    if 'identicalFiles' in obj:
        receipt=f"\n安装目录：{obj['installedDirectory']}\n一致文件数：{obj['identicalFiles']}（忽略 .DS_Store）\n文件清单SHA256：{obj['snapshotSha256']}"
    elif obj.get('source','user')!='user':
        receipt='\n安装对象：'+('已核对' if obj.get('installedVerified') else '候选未验安装')
    text='# 标准数据包检查\n\n时间：'+now()+'\n身份：'+obj['id']+'@'+obj['version']+'\n来源：'+obj.get('source','user')+'\n状态：'+obj['status']+'\n实际目录：'+obj['directory']+receipt+'\n原生对象检查：通过\n机械检查：'+('通过' if report['passed'] else '未通过')+'\n最终语义交付：另行验收\n\n## 问题\n'+('\n'.join('- '+e for e in report['errors']) or '- 无已发现的机械错误')+'\n\n## 验收边界\n'+report['deliveryNote']+'\n'
    if report.get('legacyUnboundMappings'):
        text+='\n旧映射未绑定事实版本，沿用前须重新核准、复核并登记。\n'
    if report.get('legacyImageIds'):
        text+=f"\n旧图记录未声明取舍 {len(report['legacyImageIds'])} 处，复用前回看高风险原图。\n"
    atomic(out,text+stale_section(report))
    return report

def snapshot(package):
    p=Path(package).resolve(strict=True); out=[]
    for f in sorted(p.rglob('*')):
        if f.is_file():
            if not f.resolve().is_relative_to(p): raise ValueError('External symlink in package')
            out.append([str(f.relative_to(p)),digest(f)])
    if not out: raise ValueError('Empty package')
    return out

def typed_questions(text):
    parts=re.split(r'(?m)^## (Q[0-9A-Za-z_-]+)\b',text)
    if not re.search(r'(?m)^## Q[\w-]+ +\[(理解|应用|迁移)\]',text): return {}
    out={}
    for case,body in zip(parts[1::2],parts[2::2]):
        kind=re.match(r' +\[(理解|应用|迁移)\]',body)
        prompt=re.findall(r'(?m)^题目：(.+)$',body)
        if not kind or len(prompt)!=1 or not prompt[0].strip() or not re.search(r'(?m)^判据：\S',body):
            raise ValueError('Each typed question requires a dimension, one prompt and a rubric')
        if kind[1]=='迁移' and not re.search(r'(?m)^差异：\S',body):
            raise ValueError('Describe how transfer differs from the package example')
        out[case]=(kind[1],prompt[0])
    return out

GRADE_HEADERS=['题目','判断','答案SHA256','评语','证据','评判者','时间','证据SHA256']

def eval_init(a):
    w=work(a); valid_id(a.run); run=w/'测试'/a.run
    if run.exists(): raise ValueError('Run already exists; use a new run ID')
    q=Path(a.questions).resolve(strict=True); text=q.read_text()
    cases=re.findall(r'(?m)^## (Q[0-9A-Za-z_-]+)\b',text)
    if not cases or len(cases)!=len(set(cases)): raise ValueError('Questions require unique ## Q... headings')
    typed=typed_questions(text)
    original=Path(a.package).resolve(strict=True)
    if run.resolve().is_relative_to(original): raise ValueError('Evaluation work must be outside package')
    snap=snapshot(original); run.mkdir(parents=True)
    frozen=run/'数据包'
    shutil.copytree(original,frozen)
    if snapshot(frozen)!=snap: raise ValueError('Snapshot differs from original; inspect source changes')
    atomic(run/'题目与判据.md',text,True)
    for case,(kind,prompt) in typed.items():
        atomic(run/'受试题'/(case+'.md'),prompt+'\n',True)
    atomic(run/'版本快照.md','# 版本快照\n\n包位置：'+str(frozen)+'\n原包位置：'+str(original)+'\n时间：'+now()+'\n题目SHA256：'+digest(q)+'\n题号：'+','.join(cases)+'\n\n'+table(['包内路径','SHA256'],snap),True)
    atomic(run/'结果清单.md','# 结果清单\n\n'+table(GRADE_HEADERS,[]),True)
    atomic(run/'受试指令.md','# 受试指令\n\n仅从指定数据包入口开始按需读取。记录实际读取路径，回答指定题目，并区分包内知识、推断和无答案。\n\n包位置：'+str(frozen)+'\n\n仅把测试问题交给受试者；题目与判据中的答案、源材料和其他轮答案不交给受试者。使用新上下文或已授权的隔离Agent，不用熟悉原书的同一上下文声称独立测试。\n',True)
    return {'run':str(run),'cases':cases,'snapshotFiles':len(snap),'status':'待实际答题，非已通过'}

def eval_record(a):
    w=work(a); run=w/'测试'/valid_id(a.run); case=valid_id(a.case)
    if case not in re.findall(r'(?m)^## (Q[0-9A-Za-z_-]+)\b',(run/'题目与判据.md').read_text()): raise ValueError('Unknown question')
    if eval_report(a)['integrityErrors']: raise ValueError('Resolve test integrity errors before recording')
    answer=Path(a.answer).read_text()
    explicit=getattr(a,'evidence_file',None)
    evidence=str(explicit if explicit is not None else a.evidence or '')
    if not answer.strip() or not a.reason.strip() or not evidence.strip() or not a.reviewer.strip(): raise ValueError('Answer, rationale, evidence and reviewer required')
    path=Path(evidence); sha='-'
    try: is_file=path.is_file()
    except OSError: is_file=False  # A free-form description may exceed the filename limit.
    if explicit is not None or is_file:
        if not is_file or not path.stat().st_size: raise ValueError('Nonempty initial evidence file required')
        path=path.resolve()
        if path in (run/'结果清单.md',run/'评分勘误.md'): raise ValueError('Use a separate evidence file')
        evidence,sha=str(path),digest(path)
    target=run/'答案'/(case+'.md')
    if target.exists(): raise ValueError('Answer already recorded; new run required for repeats')
    atomic(target,answer,True)
    rr=[r+['-'] if len(r)==7 else r for r in rows(run/'结果清单.md')]
    rr.append([case,a.verdict,digest(target),a.reason,evidence,a.reviewer,now(),sha])
    atomic(run/'结果清单.md','# 结果清单\n\n'+table(GRADE_HEADERS,rr))
    return {'case':case,'verdictDeclaration':a.verdict,'graderIsHumanOrModel':True}

AMEND_HEADERS = ['勘误ID','题目','替代项','前项摘要','答案SHA256','原判断','当前判断','理由','依据路径','依据SHA256','裁定者','时间']
VERDICTS = ['通过','未通过','待判定']
def row_digest(row):
    return hashlib.sha256(json.dumps(row,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()

def eval_report(a):
    run=work(a)/'测试'/valid_id(a.run); text=(run/'版本快照.md').read_text()
    original=Path(re.search(r'(?m)^包位置：(.+)$',text)[1])
    expected=rows(run/'版本快照.md'); errors=[]; states={}; invalid=set()
    try: actual=snapshot(contained(run,'数据包'))
    except (ValueError,OSError): actual=[]
    if not expected or expected!=actual: errors.append('Package version changed during test')
    qp=run/'题目与判据.md'
    qsha=re.search(r'(?m)^题目SHA256：(.+)$',text)
    recorded=rows(run/'结果清单.md')
    if not qp.is_file() or not qsha or digest(qp)!=qsha[1]:
        errors.append('Questions/basis changed during test')
        ids=re.search(r'(?m)^题号：(.+)$',text)
        cases=ids[1].split(',') if ids else list(dict.fromkeys(r[0] for r in recorded if r))
        typed={}
    else:
        q=qp.read_text(); cases=re.findall(r'(?m)^## (Q[0-9A-Za-z_-]+)\b',q); typed=typed_questions(q)
        for case,(_,prompt) in typed.items():
            handout=run/'受试题'/(case+'.md')
            if not handout.is_file() or handout.read_bytes()!=(prompt+'\n').encode(): errors.append('Test prompt changed: '+case)
    inputs_valid=not errors
    basis_issues=[];history_warnings=[];basis_errors={}
    def check_basis(case,aid,basis,bsha):
        bp=Path(basis)
        # Remap the old delivery only. Newly recorded evidence can already be under a nested destination.
        if original!=run/'数据包' and len(original.parents)>=4:
            old,here=original.parents[3],run.parents[2]
            if bp.is_relative_to(old) and not (here.is_relative_to(old) and bp.is_relative_to(here)):
                bp=contained(here,bp.relative_to(old))
        if not bp.is_file() or digest(bp)!=bsha:
            error='Initial basis changed/missing: '+case if aid=='initial' else 'Amendment basis changed/missing: '+aid
            basis_issues.append((case,aid,error))
        return str(bp)
    for r in recorded:
        if len(r) not in (7,8) or r[0] not in cases or r[1] not in VERDICTS or r[0] in states:
            errors.append('Invalid/duplicate original grade'); invalid.update(cases); continue
        case=r[0];pth=run/'答案'/(case+'.md')
        if not pth.is_file() or digest(pth)!=r[2]:
            errors.append('Answer changed: '+case); invalid.add(case)
        bound=len(r)==8 and r[7]!='-'
        states[case]={'case':case,'verdict':r[1],'originalVerdict':r[1],'answerSha256':r[2],
                      'amendmentId':'initial','reason':r[3],'evidence':r[4],'reviewer':r[5],'time':r[6],
                      'gradeDigest':row_digest(r if bound else r[:7])}  # Keep legacy amendment links intact.
        if bound:
            states[case].update(evidence=check_basis(case,'initial',r[4],r[7]),basisSha256=r[7])
    amendments=rows(run/'评分勘误.md');seen=set()
    for r in amendments:
        if len(r)!=12 or r[0] in seen or r[1] not in states:
            errors.append('Invalid/duplicate amendment');invalid.update(states);continue
        aid,case,previous,prevsha,answer,old,new,reason,basis,bsha,reviewer,time=r;seen.add(aid);state=states[case]
        if (previous!=state['amendmentId'] or prevsha!=state['gradeDigest'] or
            answer!=state['answerSha256'] or old!=state['verdict'] or new not in VERDICTS or
            not reason.strip() or not reviewer.strip() or not time.strip()):
            errors.append('Amendment chain invalid: '+aid);invalid.add(case);continue
        state.update(verdict=new,amendmentId=aid,reason=reason,evidence=check_basis(case,aid,basis,bsha),basisSha256=bsha,
                     reviewer=reviewer,time=time,gradeDigest=row_digest(r))
    for case,aid,error in basis_issues:
        if states[case]['amendmentId']==aid:
            errors.append(error);invalid.add(case);basis_errors.setdefault(case,[]).append(error)
        else:history_warnings.append(error+' (superseded)')
    for state in states.values():state['declaredVerdict']=state['verdict']
    if not inputs_valid: invalid.update(states)
    for case in invalid:
        if case in states:states[case]['verdict']='待判定'
    original={v:sum(len(r) in (7,8) and r[1]==v for r in recorded) for v in VERDICTS}
    dimensions={}
    for case,(kind,_) in typed.items():
        counts=dimensions.setdefault(kind,{v:0 for v in [*VERDICTS,'未作答']})
        counts[states[case]['verdict'] if case in states else '未作答']+=1
    return {'dimensions':dimensions,'inputsValid':inputs_valid,'cases':len(cases),'recorded':len(recorded),'pending':[q for q in cases if q not in states],
            'counts':{v:sum(s['verdict']==v for s in states.values()) for v in VERDICTS},
            'originalCounts':original,'effectiveResults':[states[q] for q in cases if q in states],
            'amendments':len(amendments),'integrityErrors':errors,'basisErrors':basis_errors,
            'historyWarnings':history_warnings,'semanticGradesAutomaticallyVerified':False}

def eval_amend(a):
    w=work(a);run=w/'测试'/valid_id(a.run);case=valid_id(a.case);aid=valid_id(a.id)
    if aid=='initial':raise ValueError('initial is reserved for the original grade')
    if any(r[0]==aid for r in rows(run/'评分勘误.md')):raise ValueError('Amendment ID already exists')
    report=eval_report(a)
    recoverable={e for issues in report['basisErrors'].values() for e in issues}
    if report['integrityErrors'] and (case not in report['basisErrors'] or set(report['integrityErrors'])-recoverable):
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

SCOPE_FIELDS=['范围编号','原书定位','来源ID','起行','止行','来源SHA256','处理','映射ID','理由或待核']

def scope_init(a):
    """Freeze the declared reading scope separately from the extracted units."""
    w=work(a)
    edition=a.edition.strip()
    if not edition or '\n' in edition: raise ValueError('Provide one edition identifier')
    outline=[x.strip() for x in Path(a.outline).read_text('utf-8-sig').splitlines() if x.strip()]
    if not outline or len(set(outline))!=len(outline):
        raise ValueError('Use a nonempty list of unique locators, including chapter numbers')
    for line in outline:
        if '|' in line: raise ValueError('Use plain locator lines without pipes')
    anchor=w/'书目范围.md'
    progress=w/'篇章核对.md'
    if anchor.exists() or progress.exists(): raise ValueError('Scope already exists. Separate edition or scope requires a new workspace.')
    meta={'edition':edition,'scope':a.scope,'sections':outline}
    binding=json.dumps(meta,ensure_ascii=False,sort_keys=True)
    atomic(anchor,'# 书目范围\n\n'+binding+'\n',True)
    data=[[f'sec-{i:04d}',name,'-','-','-','-','待核','-','-'] for i,name in enumerate(outline,1)]
    atomic(progress,'# 篇章核对\n\n范围摘要：'+digest(anchor)+'\n\n'+table(SCOPE_FIELDS,data),True)
    return {'edition':edition,'scope':a.scope,'sections':len(data),'ledger':str(progress),'semanticVerified':False}

def scope_check(a):
    w=work(a)
    anchor=w/'书目范围.md'
    ledger=w/'篇章核对.md'
    meta=json.loads(anchor.read_text(encoding='utf-8').split('\n\n',1)[-1])
    if not isinstance(meta,dict) or not isinstance(meta.get('sections'),list) or not meta['sections']:
        raise ValueError('Missing declared chapter scope')
    expected={f'sec-{i:04d}':n for i,n in enumerate(meta['sections'],1)}
    if ('范围摘要：'+digest(anchor)) not in ledger.read_text(encoding='utf-8').splitlines():
        raise ValueError('Changed scope declaration')
    if meta.get('edition')!=a.edition.strip() or meta.get('scope')!=a.scope:
        raise ValueError('Edition or requested scope differs from the frozen declaration')
    registered={r[0]:local_source(w,r) for r in rows(w/'材料清单.md',{5})}
    spans=defaultdict(list)
    by_unit=defaultdict(list)
    for row in map_rows(w): by_unit[(row[0],row[1])].append(row)
    found=set(); pending=[]; errors=[]; verified=set(); retained=0
    for key,title,sid,lo,hi,sha,state,unit,note in rows(ledger,{len(SCOPE_FIELDS)}):
        if key not in expected or title!=expected[key] or key in found:
            errors.append(key+': duplicate, unknown or renamed locator')
            continue
        found.add(key)
        if state in ('待核','缺失'):
            pending.append({'id':key,'locator':title,'reason':note})
            continue
        if state not in ('保留','合并','精简') or not note or note=='-':
            errors.append(key+': invalid disposition or missing reason')
            continue
        r=registered.get(sid)
        if not r or r[2]!=sha or r[3]=='-':
            errors.append(key+': text source missing or revision changed')
            continue
        if sid not in verified:
            check_source(r)
            verified.add(sid)
        if not lo.isdecimal() or not hi.isdecimal() or not 1<=int(lo)<=int(hi)<=int(r[3]):
            errors.append(key+': invalid source interval')
            continue
        spans[sid].append((int(lo),int(hi),key))
        if state=='精简':
            if unit!='-': errors.append(key+': omitted text must use - for its mapping')
            continue
        candidates=by_unit.get((unit,sid),[])
        if unit=='-' or not any(row[4]==sha and int(lo)<=int(row[2])<=int(row[3])<=int(hi)
                                and Path(row[5]).is_file() and digest(row[5])==row[7] for row in candidates):
            errors.append(key+': no current mapping inside locator interval')
        else: retained+=1
    for intervals in spans.values():
        intervals.sort()
        for first,second in zip(intervals,intervals[1:]):
            if second[0]<=first[1]:
                errors.append(first[2]+' / '+second[2]+': chapter ranges overlap; split at the actual boundary')
    missing=sorted(set(expected)-found)
    if not retained: errors.append('No retained knowledge mapped')
    return {'edition':meta['edition'],'scope':meta['scope'],'declared':len(expected),'mappedSections':retained,
            'missing':missing,'pending':pending,'errors':errors,'passed':not (errors or pending or missing),
            'semanticVerified':False,'next':pending[0]['locator'] if pending else (expected[missing[0]] if missing else None)}

def parser():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--version',action='version',version=VERSION)
    sub=p.add_subparsers(dest='command',required=True)
    def cmd(n,fn):
        s=sub.add_parser(n);s.set_defaults(fn=fn);return s
    def workspace(s):s.add_argument('--work',required=True)
    for name, handler in [('scope-init',scope_init),('scope-check',scope_check)]:
        s=cmd(name,handler);workspace(s)
        s.add_argument('--edition',required=True);s.add_argument('--scope',choices=['whole','chapters','topic'],required=True)
        if name=='scope-init': s.add_argument('--outline',required=True)
    s=cmd('prepare',prepare);s.add_argument('--book',required=True);s.add_argument('--source',action='append',required=True);s.add_argument('--work');s.add_argument('--refresh',action='store_true')
    s=cmd('read',read_source);workspace(s);s.add_argument('--source',required=True);s.add_argument('--start',type=int,default=1);s.add_argument('--end',type=int)
    s=cmd('image-prompt',image_prompt);workspace(s);s.add_argument('--id',required=True)
    s=cmd('image-save',image_save);workspace(s);s.add_argument('--id',required=True);s.add_argument('--from',dest='input',required=True);s.add_argument('--status',choices=['待复核','已核验'],default='待复核');s.add_argument('--tool');s.add_argument('--reason')
    s=cmd('preflight',preflight);workspace(s);s.add_argument('--from',dest='input',required=True);s.add_argument('--report-dir')
    s=cmd('map',add_map);workspace(s);s.add_argument('--id',required=True);s.add_argument('--source',required=True);s.add_argument('--start',type=int,required=True);s.add_argument('--end',type=int,required=True);s.add_argument('--target',required=True);s.add_argument('--heading',required=True);s.add_argument('--note',required=True)
    s=cmd('checkpoint',checkpoint);workspace(s);s.add_argument('--file',dest='files',action='append',required=True);s.add_argument('--next',required=True)
    s=cmd('resume',resume);workspace(s)
    s=cmd('check',check);workspace(s);s.add_argument('--package',required=True);s.add_argument('--report-dir');s.add_argument('--baseline-dir')
    s=cmd('package-check',package_check);workspace(s);s.add_argument('--ksf-root',required=True);s.add_argument('--ref',required=True);s.add_argument('--allow-draft',action='store_true')
    s.add_argument('--source',default='user');s.add_argument('--source-root');s.add_argument('--report-dir');s.add_argument('--baseline-dir')
    s=cmd('eval-init',eval_init);workspace(s);s.add_argument('--run',required=True);s.add_argument('--package',required=True);s.add_argument('--questions',required=True)
    s=cmd('eval-record',eval_record);workspace(s);s.add_argument('--run',required=True);s.add_argument('--case',required=True);s.add_argument('--answer',required=True);s.add_argument('--verdict',choices=VERDICTS,required=True);s.add_argument('--reason',required=True);s.add_argument('--reviewer',required=True)
    evidence=s.add_mutually_exclusive_group(required=True);evidence.add_argument('--evidence');evidence.add_argument('--evidence-file')
    s=cmd('eval-amend',eval_amend);workspace(s);s.add_argument('--run',required=True);s.add_argument('--case',required=True);s.add_argument('--id',required=True);s.add_argument('--supersedes',required=True);s.add_argument('--verdict',choices=VERDICTS,required=True);s.add_argument('--reason',required=True);s.add_argument('--basis',required=True);s.add_argument('--reviewer',required=True)
    s=cmd('eval-report',eval_report);workspace(s);s.add_argument('--run',required=True)
    return p

def main():
    a=parser().parse_args()
    try:
        out=a.fn(a);print(json.dumps(out,ensure_ascii=False,indent=2))
        if a.command in ['check','package-check','scope-check'] and not out['passed']: return 1
        if a.command=='eval-report' and out['integrityErrors']: return 1
        return 0
    except (ValueError,OSError,UnicodeError) as e:
        print(json.dumps({'error':str(e)},ensure_ascii=False),file=sys.stderr);return 2
if __name__=='__main__':sys.exit(main())
