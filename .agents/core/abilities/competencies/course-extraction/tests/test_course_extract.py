import importlib.util, tempfile, unittest, argparse, pathlib
from unittest.mock import patch
S=pathlib.Path(__file__).resolve().parents[1]/'scripts/course_extract.py'
spec=importlib.util.spec_from_file_location('course_extract',S);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def A(**kwargs):return argparse.Namespace(**kwargs)

class ExtractionTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=pathlib.Path(self.tmp.name);self.c=self.root/'课程';self.c.mkdir();self.w=self.root/'工作';self.p=self.root/'包';self.p.mkdir()
        self.src=self.c/'课 程.md';self.src.write_text('# 方法\n定义与条件\n![图](<图 表.png>)\n案例过程与未知\n');(self.c/'图 表.png').write_bytes(b'fake fixture image, not visually reviewed')
        (self.p/'datapackage.md').write_text('# 入口\n[方法](<方法.md#条件>)\n');self.target=self.p/'方法.md';self.target.write_text('# 方法\n## 条件\n可用条件\n')
        self.prep()
        self.facts=self.root/'核对.md'
        self.facts.write_text(m.table(m.FACT_HEADERS,[['src-0001','1','2','-','条件','定义与条件','无额外说明','核准']]))
        self.preflight()
    def preflight(self):return m.preflight(A(work=self.w,input=self.facts,report_dir=None))
    def tearDown(self):self.tmp.cleanup()
    def prep(self,refresh=False):return m.prepare(A(course=str(self.c),source=[self.src.name],work=str(self.w),refresh=refresh))
    def mapped(self):return m.add_map(A(work=str(self.w),id='method',source='src-0001',start=1,end=4,target=str(self.target),heading='条件',note='fixture对应，仅机械验证'))
    def reviewed(self,choice='合并：条件已见原文第2行',status='已核验',reason=None):
        f=self.root/'识别.md'
        f.write_text('\n'.join('## '+h+'\n'+(choice if h=='知识写回' else '实际记录或不适用')+'\n' for h in m.IMAGE_SECTIONS))
        return m.image_save(A(work=str(self.w),id='img-0001',input=str(f),status=status,
            reason=reason,tool='fixture declaration; no actual vision'))
    def test_image_screening_cannot_be_a_review(self):
        for line in ('仅筛查','关键：','无新增：待复核','待复核：只有缩图','无新增：仅筛查。','无新增：待复核，须重读','关键：\n第二行'):
            with self.subTest(line=line), self.assertRaisesRegex(ValueError,'知识写回'): self.reviewed(line)
        pending=self.reviewed('仅筛查','待复核')
        self.assertEqual(pending['imageDecision'],'待复核')
        self.assertEqual(m.resume(A(work=self.w))['imagesRequiringReview'],['img-0001'])
        self.reviewed('无新增：装饰线',reason='核对清晰原图')
        self.mapped()
        self.assertTrue(m.check(A(work=self.w,package=self.p))['passed'])
    def test_key_image_requires_bound_fact_then_a_map(self):
        old=(self.w/'写前核准.md').read_bytes()
        self.reviewed('关键：在条件段说明两档动作')
        with self.assertRaisesRegex(ValueError,'img-0001'): self.preflight()
        self.assertEqual((self.w/'写前核准.md').read_bytes(),old)
        args=A(work=self.w,package=self.p)
        self.assertIn('img-0001',m.resume(args)['factError'])
        self.facts.write_text(m.table(m.FACT_HEADERS,[m.rows(self.facts)[0],['src-0001',3,3,'img-0001','分档','两档动作','例题','核准']]))
        self.preflight()
        a=A(work=self.w,id='method',source='src-0001',start=1,end=2,target=self.target,heading='条件',note='only text')
        m.add_map(a)
        self.assertIn('关键图缺少来源映射：img-0001',m.check(args)['errors'])
        a.note='依据 img-0001'; m.add_map(a)
        self.assertTrue(m.check(args)['passed'])
        a.note='仅文字'; m.add_map(a)
        self.assertFalse(m.check(args)['passed'])
        a.note='正文含图'; a.end=3; m.add_map(a)
        self.assertTrue(m.check(args)['passed'])
    def test_new_key_after_preflight_does_not_replace_the_old_map(self):
        self.mapped()
        f=self.w/'来源映射.md'; old=f.read_bytes()
        self.reviewed('* 关键：补上两档标准')
        self.target.write_text('# 方法\n## 条件\n修订\n')
        with self.assertRaisesRegex(ValueError,'img-0001'):self.mapped()
        self.assertEqual(f.read_bytes(),old)
    def test_legacy_record_without_decision_still_reads(self):
        self.mapped()
        p=pathlib.Path(self.reviewed()['record'])
        p.write_text(p.read_text().replace('图像取舍：合并\n','').replace('合并：条件已见原文第2行','原有主题说明'))
        rows=m.rows(self.w/'图片识别/图片清单.md'); rows[0][7]=m.digest(p)
        m.write_images(self.w,rows)
        report=m.check(A(work=self.w,package=self.p))
        self.assertTrue(report['passed'])
        self.assertEqual(report['legacyImageIds'],['img-0001'])
        self.assertEqual(report['keyImageIds'],[])
    def test_prepare_stable_ids_and_context(self):
        self.assertEqual(self.prep()['images'],1);r=m.rows(self.w/'图片识别/图片清单.md')[0];self.assertEqual(r[0],'img-0001');self.assertEqual(r[2],'3')
    def test_local_course_images_spaces_titles_and_adjacent_links(self):
        self.src.write_text('![](图 表.png "示例")![二](<图 表.png>)\n![三](图%20表.png)\n')
        report=self.prep(True)
        self.assertEqual((report['images'],report['warnings']),(3,[]))
        images=m.rows(self.w/'图片识别/图片清单.md')
        self.assertEqual([r[2] for r in images],['1','1','2'])
        self.assertEqual({r[3] for r in images},{str((self.c/'图 表.png').resolve())})
        self.assertEqual(list(m.links('![](秋马 AI (1)/图.png)')),[(0,'秋马 AI (1)/图.png')])
        self.assertEqual(list(m.image_links("![](AI 课程/图.png '标题')")),[(0,'AI 课程/图.png')])
        self.src.write_text('![](未闭合的图片\n')
        self.assertIn('Unparsed inline image',self.prep(True)['warnings'][0])

    def test_missing_inventory_cannot_silently_pass(self):
        self.src.write_text(self.src.read_text().replace('<图 表.png>','图 表.png'))
        self.prep(True); self.preflight(); self.mapped()
        m.write_images(self.w,[])  # old preparation silently skipped this image
        report=m.check(A(work=self.w,package=self.p))
        self.assertFalse(report['passed'])
        self.assertIn('Image inventory mismatch: 1 missing',' '.join(report['errors']))
        self.prep(); self.reviewed()
        self.assertTrue(m.check(A(work=self.w,package=self.p))['passed'])

    def test_standalone_image_preflight_map_and_check(self):
        (self.c/'图 表.png').write_bytes(b'\x89PNG\r\n\x1a\n')
        self.w=self.root/'单图'
        m.prepare(A(course=self.c,source=['图 表.png'],work=self.w,refresh=False))
        self.reviewed()
        with self.assertRaisesRegex(ValueError,'image ID'):
            self.facts.write_text(m.table(m.FACT_HEADERS,[['src-0001','1','1','-','图意','方法','仅测结构','核准']]))
            self.preflight()
        self.facts.write_text(m.table(m.FACT_HEADERS,[['src-0001','1','1','img-0001','图意','方法','仅测结构','核准']]))
        self.preflight()
        a=A(work=self.w,id='diagram',source='src-0001',start=1,end=1,target=self.target,heading='条件',note='图一')
        m.add_map(a)
        self.assertTrue(m.check(A(work=self.w,package=self.p))['passed'])
        a.end=2
        with self.assertRaisesRegex(ValueError,'range'):m.add_map(a)

    def test_read_coordinates_and_invalid_range(self):
        r=m.read_source(A(work=str(self.w),source='src-0001',start=2,end=3));self.assertIn('2: 定义',r['text'])
        with self.assertRaises(ValueError):m.read_source(A(work=str(self.w),source='src-0001',start=1,end=99))
    def test_source_change_blocks_read_and_refresh_preserves_id(self):
        self.src.write_text('# changed\n');
        with self.assertRaises(ValueError):self.prep()
        with self.assertRaises(ValueError):m.read_source(A(work=str(self.w),source='src-0001',start=1,end=1))
        self.prep(True);self.assertEqual(m.rows(self.w/'材料清单.md')[0][0],'src-0001')
    def test_scope_change_refused(self):
        p=self.c/'other.md';p.write_text('hello')
        with self.assertRaises(ValueError):m.prepare(A(course=str(self.c),source=[p.name],work=str(self.w),refresh=True))
    def test_outside_source_refused(self):
        with self.assertRaises(ValueError):m.prepare(A(course=str(self.c),source=['../outside.md'],work=str(self.w),refresh=False))
    def test_image_prompt_returns_actual_path_and_context(self):
        r=m.image_prompt(A(work=str(self.w),id='img-0001'));self.assertEqual(r['path'],str((self.c/'图 表.png').resolve()));self.assertIn('定义',r['context']);self.assertIn('image(r.image_url)',r['call'])
    def test_image_change_invalidates_result(self):
        self.reviewed();(self.c/'图 表.png').write_bytes(b'changed')
        with self.assertRaises(ValueError):m.image_prompt(A(work=str(self.w),id='img-0001'))
        self.prep();self.assertEqual(m.rows(self.w/'图片识别/图片清单.md')[0][5],'待识别')
    def test_empty_placeholder_image_result_rejected(self):
        p=self.root/'bad.md';p.write_text('## 来源与调用\n<placeholder>')
        with self.assertRaises(ValueError):m.image_save(A(work=str(self.w),id='img-0001',input=str(p),status='已核验',tool='view_image'))
    def test_image_review_does_not_claim_actual_vision(self):
        self.assertFalse(self.reviewed()['actualVisionIndependentlyVerified'])
    def test_mapping_roundtrip_pipe_and_chinese(self):
        self.mapped();rr=m.rows(self.w/'来源映射.md');self.assertEqual(len(rr),1);self.mapped();self.assertEqual(len(m.rows(self.w/'来源映射.md')),1)
        p=self.root/'表.md';m.atomic(p,m.table(['a','b'],[['竖|线','换\n行']]));self.assertEqual(m.rows(p),[['竖|线','换\n行']])
    def test_mapping_invalid_heading_and_range(self):
        with self.assertRaises(ValueError):m.add_map(A(work=str(self.w),id='method',source='src-0001',start=1,end=99,target=str(self.target),heading='条件',note='x'))
        with self.assertRaises(ValueError):m.add_map(A(work=str(self.w),id='method',source='src-0001',start=1,end=2,target=str(self.target),heading='不存在',note='x'))
    def test_resume_detects_output_change(self):
        m.checkpoint(A(work=str(self.w),files=[str(self.target)],next='读下一章'));self.target.write_text('changed');r=m.resume(A(work=str(self.w)));self.assertTrue(any(x['kind']=='output' for x in r['changed']))
    def test_package_links_missing_anchor_and_escape(self):
        self.assertFalse(m.check_package(self.p)['errors']);(self.p/'datapackage.md').write_text('[坏](missing.md)\n[锚](方法.md#不存在)\n[越界](../outside.md)\n')
        r=m.check_package(self.p);self.assertEqual(len(r['errors']),3)
    def test_html_and_reference_not_false_pass(self):
        (self.p/'datapackage.md').write_text('<img src="x.png">\n[foo][bar]\n[bar]: missing.md\n')
        self.assertTrue(m.check_package(self.p)['warnings'])
    def test_full_mechanical_check_and_stale_mapping(self):
        self.mapped();self.reviewed();r=m.check(A(work=str(self.w),package=str(self.p)));self.assertTrue(r['passed'],r);self.assertFalse(r['semanticVerified'])
        self.target.write_text('# changed\n');r=m.check(A(work=str(self.w),package=str(self.p)));self.assertFalse(r['passed'])
    def test_check_missing_mapping_and_vision(self):
        r=m.check(A(work=str(self.w),package=str(self.p)));self.assertFalse(r['passed']);self.assertTrue(any('Unreviewed image' in s for s in r['errors']))
    def eval_setup(self,run='r1'):
        q=self.root/'问题.md';q.write_text('# 测试\n## Q1 条件\n问题与来源依据\n## Q2 边界\n未知条件\n');m.eval_init(A(work=str(self.w),run=run,questions=str(q),package=str(self.p)))
    def test_evaluation_pending_not_passed(self):
        self.eval_setup();r=m.eval_report(A(work=str(self.w),run='r1'));self.assertEqual(len(r['pending']),2);self.assertEqual(r['counts']['通过'],0)
    def test_evaluation_result_evidence_and_no_duplicate(self):
        self.eval_setup();f=self.root/'答案.md';f.write_text('actual fixture answer\n实际读取：方法.md\n');a=A(work=str(self.w),run='r1',case='Q1',answer=str(f),verdict='未通过',reason='漏条件',evidence='方法.md 条件节',reviewer='fixture')
        m.eval_record(a);self.assertEqual(m.eval_report(A(work=str(self.w),run='r1'))['counts']['未通过'],1)
        with self.assertRaises(ValueError):m.eval_record(a)
    def test_evaluation_version_change_and_answer_tamper(self):
        self.eval_setup();self.target.write_text('changed');r=m.eval_report(A(work=str(self.w),run='r1'));self.assertFalse(r['integrityErrors']);(self.w/'测试/r1/数据包/方法.md').write_text('tampered');self.assertTrue(m.eval_report(A(work=str(self.w),run='r1'))['integrityErrors'])
    def test_saved_answer_tamper_detected(self):
        self.eval_setup();f=self.root/'answer.md';f.write_text('real answer')
        m.eval_record(A(work=str(self.w),run='r1',case='Q1',answer=str(f),verdict='通过',reason='matches fixture',evidence='fixture source',reviewer='fixture'))
        (self.w/'测试/r1/答案/Q1.md').write_text('tampered')
        self.assertTrue(m.eval_report(A(work=str(self.w),run='r1'))['integrityErrors'])
    def test_eval_work_inside_package_rejected(self):
        q=self.root/'q.md';q.write_text('## Q1 test')
        with self.assertRaises(ValueError):m.eval_init(A(work=str(self.p),run='bad',questions=str(q),package=str(self.p)))
    def test_unchanged_template_rejected(self):
        p=S.parents[1]/'templates/image-record.md'
        with self.assertRaises(ValueError):m.image_save(A(work=str(self.w),id='img-0001',input=str(p),status='已核验',tool='view_image'))
    def test_standard_package_active_and_native_check(self):
        self.mapped();self.reviewed()
        obj={'directory':str(self.p),'id':'data-package.fixture.course','version':'0.1.0','status':'active','source':'user','nativeValid':True}
        with patch.object(m,'native_package',return_value=obj):
            r=m.package_check(A(work=str(self.w),ksf_root=str(self.root),ref='data-package.fixture.course@0.1.0',allow_draft=False))
        self.assertTrue(r['passed']);self.assertTrue(r['standardObjectVerified']);self.assertFalse(r['deliveryReady'])
    def test_standard_draft_is_candidate_only(self):
        self.mapped();self.reviewed();obj={'directory':str(self.p),'id':'data-package.fixture.course','version':'0.1.0','status':'draft'}
        with patch.object(m,'native_package',return_value=obj):
            a=A(work=str(self.w),ksf_root=str(self.root),ref='data-package.fixture.course@0.1.0',allow_draft=False)
            self.assertFalse(m.package_check(a)['passed']);a.allow_draft=True;self.assertTrue(m.package_check(a)['passed'])
    def test_mapping_to_other_package_is_rejected(self):
        self.mapped();self.reviewed();other=self.root/'other';other.mkdir();(other/'datapackage.md').write_text('# Other')
        r=m.check(A(work=str(self.w),package=str(other)));self.assertTrue(any('outside this package' in e for e in r['errors']))
    def test_plain_markdown_is_not_native_standard_package(self):
        (self.root/'.agents').mkdir();(self.root/'.agents/ksf').write_text('fixture')
        with self.assertRaises(ValueError):m.native_package(self.root,'plain-folder')
    def test_native_failure_cannot_be_bypassed(self):
        with patch.object(m,'native_package',side_effect=ValueError('native rejected')):
            with self.assertRaises(ValueError):m.package_check(A(work=str(self.w),ksf_root=str(self.root),ref='data-package.fixture.course@0.1.0',allow_draft=True))
    def amendment_setup(self):
        self.eval_setup();answer=self.root/'answer.md';answer.write_text('actual fixture answer')
        m.eval_record(A(work=str(self.w),run='r1',case='Q1',answer=str(answer),verdict='通过',reason='initial fixture',evidence='fixture',reviewer='fixture'))
        basis=self.root/'裁定.md';basis.write_text('构造裁定：初评遗漏必要条件；不代表模型语义验证。')
        return A(work=str(self.w),run='r1',case='Q1',id='fix-1',supersedes='initial',verdict='未通过',reason='fixture correction',basis=str(basis),reviewer='fixture')
    def test_amendment_keeps_original_and_counts_effective_grade(self):
        a=self.amendment_setup();run=self.w/'测试/r1'
        paths=[run/'结果清单.md',run/'答案/Q1.md',run/'版本快照.md',run/'题目与判据.md'];before=[p.read_bytes() for p in paths]
        m.eval_amend(a);r=m.eval_report(a)
        self.assertEqual(before,[p.read_bytes() for p in paths]);self.assertEqual(r['originalCounts']['通过'],1);self.assertEqual(r['counts']['未通过'],1)
        self.assertEqual(r['effectiveResults'][0]['amendmentId'],'fix-1');self.assertFalse(r['integrityErrors']);self.assertFalse(r['semanticGradesAutomaticallyVerified'])
    def test_amendment_rejects_duplicate_and_stale_predecessor(self):
        a=self.amendment_setup();m.eval_amend(a)
        with self.assertRaises(ValueError):m.eval_amend(a)
        a.id='fix-2'
        with self.assertRaises(ValueError):m.eval_amend(a)
        a.supersedes='fix-1';a.verdict='待判定';m.eval_amend(a);self.assertEqual(m.eval_report(a)['counts']['待判定'],1)
    def test_amendment_rejects_unknown_unanswered_and_tampered_input(self):
        a=self.amendment_setup();a.case='Q2'
        with self.assertRaises(ValueError):m.eval_amend(a)
        a.case='Q9'
        with self.assertRaises(ValueError):m.eval_amend(a)
        a.case='Q1';(self.w/'测试/r1/数据包/方法.md').write_text('changed')
        with self.assertRaises(ValueError):m.eval_amend(a)
    def test_changed_amendment_basis_invalidates_passing_grade(self):
        a=self.amendment_setup();a.verdict='通过';m.eval_amend(a);pathlib.Path(a.basis).write_text('new basis')
        r=m.eval_report(a);self.assertTrue(r['integrityErrors']);self.assertEqual(r['counts']['通过'],0);self.assertEqual(r['counts']['待判定'],1)
        a.id='fix-2';a.supersedes='fix-1'
        with self.assertRaises(ValueError):m.eval_amend(a)
        newbasis=self.root/'新裁定.md';newbasis.write_text('fixture reviewed new evidence');a.basis=str(newbasis);a.verdict='未通过';m.eval_amend(a)
        r=m.eval_report(a);self.assertFalse(r['integrityErrors']);self.assertEqual(r['counts']['未通过'],1);self.assertTrue(r['historyWarnings'])
    def test_amendment_detects_chain_and_answer_tampering(self):
        a=self.amendment_setup();m.eval_amend(a);p=self.w/'测试/r1/评分勘误.md';s=p.read_text();p.write_text(s.replace('initial','unknown',1))
        self.assertTrue(m.eval_report(a)['integrityErrors']);self.assertEqual(m.eval_report(a)['counts']['待判定'],1)
        p.write_text(s);(self.w/'测试/r1/答案/Q1.md').write_text('changed');self.assertTrue(m.eval_report(a)['integrityErrors'])
    def test_amendment_requires_separate_nonempty_basis(self):
        a=self.amendment_setup();pathlib.Path(a.basis).write_text('')
        with self.assertRaises(ValueError):m.eval_amend(a)
        a.basis=str(self.w/'测试/r1/结果清单.md')
        with self.assertRaises(ValueError):m.eval_amend(a)
    def test_run_ids_reject_traversal(self):
        with self.assertRaises(ValueError):m.valid_id('../escape')
    def test_empty_package_and_overwrite_protected(self):
        p=self.root/'empty';p.mkdir()
        with self.assertRaises(ValueError):m.snapshot(p)
        with self.assertRaises(ValueError):m.atomic(self.src,'overwrite',create=True)

    def test_same_line_same_image_occurrences_keep_independent_ids(self):
        self.src.write_text('文\n文\n![图](<图 表.png>) ![图](<图 表.png>)\n')
        for i in range(3):
            self.prep(True)
            self.assertEqual([r[0] for r in m.rows(self.w/'图片识别/图片清单.md')],['img-0001','img-0002'])
        self.reviewed();self.prep()
        self.assertEqual([r[5] for r in m.rows(self.w/'图片识别/图片清单.md')],['已核验','待识别'])

    def test_legacy_duplicate_invalidates_both_occurrences(self):
        self.src.write_text('行\n行\n![图](<图 表.png>) ![图](<图 表.png>)\n')
        self.prep(True);self.reviewed()
        row=m.image_row(self.w,'img-0001')
        m.write_images(self.w,[row,row])
        self.prep()
        self.assertEqual(m.resume(A(work=self.w))['imagesRequiringReview'],['img-0001','img-0002'])

    def test_new_context_cannot_reuse_image(self):
        self.reviewed();self.src.write_text(self.src.read_text().replace('定义','新解释'))
        with self.assertRaises(ValueError):self.reviewed()
        self.prep(True);self.prep()
        self.assertEqual(m.image_row(self.w,'img-0001')[5],'待复核')

    def test_removed_image_id_with_evidence_is_not_recycled(self):
        self.reviewed();before=self.src.read_text()
        self.src.write_text('文字');self.prep(True)
        self.src.write_text(before);self.prep(True)
        self.assertEqual(m.image_row(self.w,'img-0002')[5],'待识别')

    def test_supersession_keeps_evidence_and_detects_rollback(self):
        f=pathlib.Path(self.reviewed()['record']);prior=f.read_bytes();sha=m.digest(f)
        with self.assertRaises(ValueError):self.reviewed()
        m.image_save(A(work=self.w,id='img-0001',input=self.root/'识别.md',status='已核验',tool='fixture',reason='校正字段'))
        self.assertEqual((self.w/'图片识别/历史记录/img-0001'/(sha+'.md')).read_bytes(),prior)
        self.assertIn(sha,f.read_text());self.assertIn('校正字段',f.read_text())
        f.write_bytes(prior);self.prep()
        self.assertEqual(m.image_row(self.w,'img-0001')[5],'待复核')

    def test_preflight_required_before_mapping_and_guarded_afterwards(self):
        f=self.w/'写前核准.md';f.unlink()
        with self.assertRaises(ValueError):self.mapped()
        self.preflight();self.mapped();self.reviewed()
        f.write_text(f.read_text().replace('定义与条件','改写'))
        self.assertFalse(m.check(A(work=self.w,package=self.p))['passed'])

    def test_preflight_incomplete_or_out_of_range_rejected(self):
        original=self.facts.read_text()
        for body in ('# 空',original.replace('核准 |','待查 |'),original.replace('| 2 |','| 88 |')):
            self.facts.write_text(body)
            with self.assertRaises(ValueError):self.preflight()

    def test_preflight_invalidated_by_corrected_image(self):
        self.facts.write_text(m.table(m.FACT_HEADERS,[['src-0001',3,3,'img-0001','方向','甲至乙','仅本图','核准']]))
        with self.assertRaises(ValueError):self.preflight()
        self.reviewed();self.preflight();self.mapped()
        m.image_save(A(work=self.w,id='img-0001',input=self.root/'识别.md',status='已核验',tool='fixture',reason='改方向'))
        with self.assertRaises(ValueError):self.mapped()

    def register(self,*facts):
        self.facts.write_text(m.table(m.FACT_HEADERS,facts))
        return self.preflight()

    def bind(self,key,start,end,note='说明',sid='src-0001'):
        m.add_map(A(work=self.w,id=key,source=sid,start=start,end=end,
                    target=self.target,heading='条件',note=note))

    def pending_maps(self,report):
        return {(r['id'],r['source'],r['start'],r['end']) for r in report['mappingsRequiringReview']}

    def test_correction_expires_only_intersecting_rows_and_survives_resume(self):
        self.reviewed()
        self.bind('conditional',2,3,'正文及工具 | 复查 Q1')
        self.bind('conditional',4,4)
        self.bind('also',1,1)
        current=self.w/'写前核准.md'
        prior=current.read_bytes(); sha=m.digest(current)
        paths=[self.src,self.target,self.w/'来源映射.md']
        unchanged=[p.read_bytes() for p in paths]
        args=A(work=self.w,package=self.p)
        self.assertTrue(m.check(args)['passed'])
        self.facts.write_text(self.facts.read_text().replace('定义与条件','更正事实'))
        expected={('conditional','src-0001',2,3),('also','src-0001',1,1)}
        result=self.preflight()
        self.assertEqual(self.pending_maps(result),expected)
        self.assertEqual(unchanged,[p.read_bytes() for p in paths])
        self.assertEqual(prior,(self.w/'核准历史'/(sha+'.md')).read_bytes())
        self.assertIn(sha,current.read_text())
        self.assertEqual(self.pending_maps(m.resume(args)),expected)
        report=m.check(args)
        self.assertFalse(report['passed'])
        self.assertEqual(self.pending_maps(report),expected)
        self.assertEqual(report['mappingsRequiringReview'][0]['note'],'正文及工具 | 复查 Q1')
        self.assertEqual(report['mappingsRequiringReview'][0]['recordSha256'],sha)
        self.assertIn('判据',(self.w/'文件检查.md').read_text())
        self.bind('also',1,1)
        self.assertEqual(self.pending_maps(m.check(args)),{('conditional','src-0001',2,3)})
        self.bind('conditional',2,3,'复核正文、工具和 Q1')
        self.assertTrue(m.check(args)['passed'])
        self.assertFalse(m.check(args)['semanticVerified'])

    def test_added_moved_removed_facts_invalidate_previous_empty_span(self):
        self.reviewed()
        first=m.rows(self.facts)[0]
        second=['src-0001',4,4,'-','结果','保留反例','限本案例','核准']
        self.bind('intro',1,2);self.bind('end',4,4);self.bind('mid',3,3)
        self.assertEqual(self.pending_maps(self.register(first,second)),{('end','src-0001',4,4)})
        self.bind('end',4,4)
        self.assertFalse(self.pending_maps(self.register(second,first)))
        second[1:3]=[3,3]
        self.assertEqual(self.pending_maps(self.register(first,second)),
                         {('mid','src-0001',3,3),('end','src-0001',4,4)})
        self.bind('end',4,4);self.bind('mid',3,3)
        self.assertEqual(self.pending_maps(self.register(first)),{('mid','src-0001',3,3)})

    def test_same_lines_in_other_source_unaffected(self):
        self.w=self.root/'多源'
        extra=self.c/'另一课.md';extra.write_text('第一行\n第二行\n')
        m.prepare(A(course=self.c,source=[self.src,extra],work=self.w,refresh=False))
        self.reviewed()
        one=m.rows(self.facts)[0]; two=['src-0002',*one[1:]]
        self.register(one,two)
        for sid in ('src-0001','src-0002'): self.bind('same',1,2,sid=sid)
        two[-2]='限制变化'
        self.assertEqual(self.pending_maps(self.register(one,two)),{('same','src-0002',1,2)})
        self.bind('same',1,2,sid='src-0002')
        self.assertTrue(m.check(A(work=self.w,package=self.p))['passed'])

    def test_image_correction_affects_overlap_and_explicit_reference_only(self):
        record=pathlib.Path(self.reviewed()['record'])
        with self.assertRaisesRegex(ValueError,'Declare referenced images'):
            self.bind('tool',4,4,'依据 img-0001')
        self.register(m.rows(self.facts)[0],['src-0001',3,3,'img-0001','方向','甲至乙','仅本图','核准'])
        self.bind('text',1,1,'非图号标识 other-img-0001-ref')
        self.bind('diagram',3,3)
        self.bind('tool',4,4,'表单依据图img-0001，关联 Q1')
        expected={('tool','src-0001',4,4),('diagram','src-0001',3,3)}
        args=A(work=self.w,package=self.p)
        for change_file in (False,True):
            old_record=m.digest(record)
            if change_file:
                (self.c/'图 表.png').write_bytes(b'new fixture image');self.prep(True)
            m.image_save(A(work=self.w,id='img-0001',input=self.root/'识别.md',
                           status='已核验',tool='fixture',reason='校正方向'))
            self.assertIn('factError',m.resume(args))
            self.assertFalse(m.check(args)['passed'])
            self.assertEqual(self.pending_maps(self.preflight()),expected)
            self.assertTrue(any(old_record in p.read_text() for p in (self.w/'核准历史').glob('*.md')))
            self.assertEqual(self.pending_maps(m.check(args)),expected)
            self.bind('diagram',3,3);self.bind('tool',4,4,'依据 img-0001')
            self.assertTrue(m.check(args)['passed'])

    def test_preflight_refresh_idempotent_and_history_corruption_stops_write(self):
        record=self.w/'写前核准.md'
        saved=record.read_bytes()
        self.preflight()
        self.assertEqual(saved,record.read_bytes())
        self.assertFalse((self.w/'核准历史').exists())
        archive=self.w/'核准历史'/(m.digest(record)+'.md')
        archive.parent.mkdir();archive.write_text('invalid')
        self.facts.write_text(self.facts.read_text().replace('核准 |','保留未知 |'))
        with self.assertRaisesRegex(ValueError,'history hash mismatch'):self.preflight()
        self.assertEqual(saved,record.read_bytes())

    def test_legacy_maps_warn_for_historical_checks_and_require_explicit_rebinding(self):
        self.reviewed();self.bind('a',1,2);self.bind('b',3,4)
        inventory=self.w/'材料清单.md';inventory.write_text(inventory.read_text().replace('写前核准：必需',''))
        (self.w/'写前核准.md').unlink()
        maps=self.w/'来源映射.md'
        maps.write_text(m.table(m.MAP_HEADERS[:9],[r[:9] for r in m.rows(maps)]))
        before=maps.read_bytes()
        args=A(work=self.w,package=self.p,report_dir=self.root/'历史检查',input=self.facts)
        self.assertEqual(m.check(args)['legacyUnboundMappings'],['a','b'])
        m.preflight(args)
        replay=m.check(args)
        self.assertTrue(replay['passed']);self.assertEqual(replay['legacyUnboundMappings'],['a','b'])
        self.assertFalse((self.w/'写前核准.md').exists())
        self.assertEqual(before,maps.read_bytes())
        self.assertEqual(len(self.pending_maps(self.preflight())),2)
        self.bind('a',1,2)
        self.assertEqual(self.pending_maps(m.check(args)),{('b','src-0001',3,4)})
        self.bind('b',3,4)
        self.assertTrue(m.check(args)['passed'])
        self.assertFalse(m.check(args)['legacyUnboundMappings'])

    def test_legacy_preflight_does_not_prove_legacy_maps_are_current(self):
        self.reviewed();self.mapped()
        record=self.w/'写前核准.md'
        record.write_text(record.read_text().replace(m.BOUND_FACTS,'').split('## 来源版本')[0])
        maps=self.w/'来源映射.md'
        maps.write_text(m.table(m.MAP_HEADERS[:9],[m.rows(maps)[0][:9]]))
        args=A(work=self.w,package=self.p)
        self.assertEqual(m.check(args)['legacyUnboundMappings'],['method'])
        with self.assertRaises(ValueError): self.mapped()
        self.preflight()
        self.assertFalse(m.check(args)['passed'])
        self.mapped();self.assertTrue(m.check(args)['passed'])

    def test_package_check_catches_stale_mapping_and_missing_binding(self):
        self.reviewed();self.mapped()
        self.facts.write_text(self.facts.read_text().replace('定义与条件','更正事实'))
        self.preflight()
        obj=dict(directory=str(self.p),id='data-package.fixture.course',version='0.1.0',status='active')
        args=A(work=self.w,ksf_root=self.root,ref='data-package.fixture.course@0.1.0',allow_draft=False)
        with patch.object(m,'native_package',return_value=obj):
            self.assertFalse(m.package_check(args)['passed'])
            self.assertIn('复核正文',(self.w/'标准数据包检查.md').read_text())
            self.mapped()
            self.assertTrue(m.package_check(args)['passed'])
            maps=self.w/'来源映射.md'
            row=m.rows(maps)[0]
            for size in (9,10,4):
                maps.write_text(m.table(m.MAP_HEADERS[:size],[row[:size]]))
                self.assertFalse(m.package_check(args)['passed'])

    def test_external_preflight_conflicts_are_not_hidden_by_local_record(self):
        self.reviewed(); self.mapped()
        local=self.w/'写前核准.md'; original=local.read_bytes()
        args=A(work=self.w,input=self.facts,report_dir=self.root/'外检',ksf_root=self.root,
               ref='data-package.fixture.course@0.1.0',allow_draft=False)
        obj=dict(directory=str(self.p),id='data-package.fixture.course',version='0.1.0',status='active')
        with patch.object(m,'native_package',return_value=obj):
            m.preflight(args)
            self.assertTrue(m.package_check(args)['passed'])
            self.facts.write_text(self.facts.read_text().replace('定义与条件','更正事实'))
            self.assertTrue(self.pending_maps(m.preflight(args)))
            report=m.package_check(args)
            self.assertFalse(report['passed'])
            self.assertIn('conflict',' '.join(report['errors']))
            self.assertEqual(local.read_bytes(),original)
            self.preflight()
            self.assertFalse(m.package_check(args)['passed'])
            self.mapped()
            self.assertTrue(m.package_check(args)['passed'])
            (args.report_dir/'写前核准.md').write_text('bad record')
            self.assertFalse(m.package_check(args)['passed'])

    def test_compact_indented_mapping_never_disappears_on_remap(self):
        self.reviewed();self.bind('a',1,1);self.bind('b',2,2);self.bind('c',4,4)
        maps=self.w/'来源映射.md'
        maps.write_text(maps.read_text().replace('| a |','|a |').replace('| b |','  | b |'))
        self.bind('c',4,4)
        self.assertEqual([r[0] for r in m.rows(maps)],['a','b','c'])
        self.facts.write_text(self.facts.read_text().replace('定义与条件','新事实'))
        self.assertEqual(self.pending_maps(self.preflight()),{('a','src-0001',1,1),('b','src-0001',2,2)})

    def test_compact_fact_table_and_invalid_rows(self):
        one=m.rows(self.facts)[0]
        two=['src-0001',4,4,'-','另一项','甲|乙','仅本课','核准']
        table=m.table(m.FACT_HEADERS,[one,two])
        compact='\n'.join('  '+s.strip('|').strip().replace(' | ','|') for s in table.splitlines())
        self.facts.write_text(compact)
        self.assertEqual(self.preflight()['facts'],2)
        self.assertEqual(m.rows(self.w/'写前核准.md')[1][5],'甲|乙')
        before=(self.w/'写前核准.md').read_bytes()
        self.facts.write_text(table+'  |broken|\n')
        with self.assertRaises(ValueError): self.preflight()
        self.assertEqual((self.w/'写前核准.md').read_bytes(),before)

    def test_malformed_mapping_refuses_lossy_rewrite(self):
        self.mapped()
        maps=self.w/'来源映射.md'; old=maps.read_text()
        for bad in (old+'   |malformed|\n',old+'no separators\n',
                    old.replace('---','wrong',1),old+old.splitlines()[-1]+'\n'):
            maps.write_text(bad)
            with self.assertRaises(ValueError):self.mapped()
            self.assertEqual(maps.read_text(),bad)
            self.assertFalse(m.check(A(work=self.w,package=self.p))['passed'])

    def test_report_files_do_not_overwrite_any_registered_source(self):
        srcs=[self.c/name for name in ('写前核准.md','文件检查.md','标准数据包检查.md')]
        for p in srcs:p.write_text('原件')
        self.w=self.root/'多源'
        m.prepare(A(course=self.c,source=[self.src,*srcs],work=self.w,refresh=False))
        self.preflight(); self.mapped(); self.reviewed()
        args=A(work=self.w,input=self.facts,report_dir=self.c,package=self.p)
        with self.assertRaises(ValueError):m.preflight(args)
        with self.assertRaises(ValueError):m.check(args)
        obj=dict(directory=str(self.p),id='data-package.fixture.course',version='0.1.0',status='active')
        with patch.object(m,'native_package',return_value=obj):
            with self.assertRaisesRegex(ValueError,'标准数据包检查'):
                m.package_check(A(work=self.w,report_dir=self.c,ksf_root=self.root,
                                  ref='data-package.fixture.course@0.1.0',allow_draft=False))
        self.assertEqual([p.read_text() for p in srcs],['原件']*3)

    def test_input_cannot_be_the_generated_record_or_its_alias(self):
        self.mapped()
        record=self.w/'写前核准.md'; old=record.read_bytes()
        alias=self.root/'alias.md';alias.symlink_to(record)
        for p in (record,alias):
            with self.assertRaises(ValueError):m.preflight(A(work=self.w,input=p,report_dir=None))
        self.assertEqual(record.read_bytes(),old)
        self.facts.write_text(self.facts.read_text().replace('定义与条件','更正事实'))
        record.write_text(self.facts.read_text())
        with self.assertRaises(ValueError):m.preflight(A(work=self.w,input=record,report_dir=None))
        with self.assertRaises(ValueError):self.mapped()

    def test_damaged_historical_binding_blocks_even_an_unaffected_remap(self):
        self.reviewed();self.bind('a',1,1);self.bind('b',4,4)
        current=self.w/'写前核准.md'; old=current.read_bytes()
        archive=self.w/'核准历史'/(m.digest(current)+'.md')
        self.facts.write_text(self.facts.read_text().replace('定义与条件','更正事实'))
        self.preflight();self.bind('a',1,1)
        args=A(work=self.w,package=self.p)
        self.assertTrue(m.check(args)['passed'])
        before=(self.w/'来源映射.md').read_bytes()
        archive.unlink()
        for tamper in (None,b'corrupt'):
            if tamper: archive.write_bytes(tamper)
            report=m.check(args)
            self.assertFalse(report['passed'])
            self.assertEqual(self.pending_maps(report),{('b','src-0001',4,4)})
            with self.assertRaises(ValueError):self.bind('b',4,4)
            self.assertEqual((self.w/'来源映射.md').read_bytes(),before)
        archive.write_bytes(old)
        self.assertTrue(m.check(args)['passed'])

    def test_placeholder_record_hash_is_not_a_historical_reference(self):
        self.reviewed();self.mapped()
        maps=self.w/'来源映射.md'
        maps.write_text(maps.read_text().replace(m.digest(self.w/'写前核准.md'),'f'*64))
        self.assertFalse(m.check(A(work=self.w,package=self.p))['passed'])
        with self.assertRaises(ValueError):self.mapped()

    def test_target_sha_still_protects_all_headings_in_the_same_file(self):
        self.reviewed()
        self.target.write_text('# 方法\n## 条件\n原文\n## 另一节\n独立内容\n')
        self.bind('a',1,1)
        other=A(work=self.w,id='b',source='src-0001',start=4,end=4,target=self.target,
                heading='另一节',note='独立段落')
        m.add_map(other)
        self.target.write_text(self.target.read_text().replace('原文','改文'))
        self.bind('a',1,1)
        args=A(work=self.w,package=self.p)
        report=m.check(args)
        self.assertFalse(report['passed']);self.assertFalse(self.pending_maps(report))
        self.assertIn('b: mapping target stale',report['errors'])
        m.add_map(other)
        self.assertTrue(m.check(args)['passed'])

    def test_stale_targets_group_rows_without_changing_mapping_or_baseline(self):
        self.reviewed()
        self.target.write_text(self.target.read_text()+'\n[回到入口](datapackage.md)\n')
        self.bind('a',1,1); self.bind('a',2,2); self.bind('b',3,3)
        other=self.p/'章节'/'方法.md'; other.parent.mkdir(); other.write_text('# 条件\n限首周\n')
        m.add_map(A(work=self.w,id='c',source='src-0001',start=4,end=4,target=other,heading='条件',note='独立页'))
        old=m.shutil.copytree(self.p,self.root/'核准旧包')
        before=m.snapshot(old); maps=(self.w/'来源映射.md').read_bytes()
        self.target.write_text(self.target.read_text().replace('[回到入口]', '延伸阅读　[分工](章节/方法.md) · [回到入口]'))
        other.write_text('# 条件\n限首月\n')
        reports=self.root/'外检'
        common=['--work',str(self.w),'--report-dir',str(reports)]
        args=m.parser().parse_args(['check',*common,'--package',str(self.p)])
        result=m.check(args)
        self.assertFalse(result['passed'])
        self.assertEqual(result['errors'].count('a: mapping target stale'),2)
        self.assertEqual([r['reviewHint'] for r in result['staleTargets']],['待核','待核'])
        obj=dict(directory=str(self.p),id='data-package.fixture.course',version='0.1.0',status='active')
        args=m.parser().parse_args(['package-check',*common,'--ksf-root',str(self.root),
                                    '--ref','data-package.fixture.course@0.1.0','--baseline-dir',str(old)])
        with patch.object(m,'native_package',return_value=obj):
            result=m.package_check(args)
        self.assertFalse(result['passed']); self.assertFalse(result['deliveryReady'])
        groups={r['target']:r for r in result['staleTargets']}
        group=groups[str(self.target.resolve())]
        self.assertEqual((group['mappingCount'],group['mappingIds'],group['reviewHint']),(3,['a','b'],'复核导航'))
        self.assertEqual(groups[str(other.resolve())]['reviewHint'],'先回源')
        for name in ('文件检查.md','标准数据包检查.md'):
            text=(reports/name).read_text()
            self.assertIn('复核导航',text); self.assertIn(str(other.resolve()),text)
        self.assertEqual(before,m.snapshot(old)); self.assertEqual(maps,(self.w/'来源映射.md').read_bytes())

    def test_append_separate_footer_keeps_prior_body_bytes(self):
        old=b'# User\n'
        new=old+'\n[返回入口](datapackage.md)\n'.encode()
        self.assertTrue(m.body_variants(old) & m.body_variants(new))
        self.assertFalse(m.body_variants(old) & m.body_variants(new.replace(b'User',b'Users')))
    def test_only_standalone_navigation_footer_changes_get_a_hint(self):
        self.reviewed()
        body=self.target.read_text()+'\n'
        link='[回到入口](datapackage.md)\n'
        self.target.write_text(body+link); self.mapped()
        old=m.shutil.copytree(self.p,self.root/'旧包')
        args=m.parser().parse_args(['check','--work',str(self.w),'--package',str(self.p),'--baseline-dir',str(old)])
        for content in [body,body[:-1],body+'[再读](方法.md#条件) · '+link,body+link+link]:
            self.target.write_text(content)
            report=m.check(args)
            self.assertFalse(report['passed'])
            self.assertEqual(report['staleTargets'][0]['reviewHint'],'复核导航')
        for content in [body+'须按月查看'+link,body+'[改为停止](方法.md)\n',body+link.rstrip()+'。',body+'!'+link,
                        body+'[入口](https://host/course.md)',body.rstrip()+'\n'+link,
                        body.replace('可用','不可用')+link,body.replace('\n','\r\n')+link]:
            with self.subTest(content=content):
                self.target.write_bytes(content.encode())
                self.assertEqual(m.check(args)['staleTargets'][0]['reviewHint'],'先回源')

    def test_navigation_review_requires_matching_baseline_and_protects_it(self):
        self.reviewed(); self.target.write_text(self.target.read_text()+'\n'); self.mapped()
        old=self.root/'旧包'; old.mkdir()
        saved=self.target.read_bytes(); self.target.write_bytes(saved+'[返回入口](datapackage.md)\n'.encode())
        args=A(work=self.w,package=self.p,baseline_dir=old)
        prior=old/self.target.name
        for data in [None,saved+b'[other](datapackage.md)\n',saved]:
            if data: prior.write_bytes(data)
            report=m.check(args)
            self.assertFalse(report['passed'])
            self.assertEqual(report['staleTargets'][0]['reviewHint'],'复核导航' if data==saved else '待核')
        prior.rename(self.root/'包外.md'); prior.symlink_to(self.root/'包外.md')
        self.assertEqual(m.check(args)['staleTargets'][0]['reviewHint'],'待核')
        args.report_dir=old/'报告'
        with self.assertRaisesRegex(ValueError,'baseline'):m.check(args)
        self.assertFalse(args.report_dir.exists())

    def test_frozen_package_change_cancels_effective_pass(self):
        a=self.amendment_setup();f=self.w/'测试/r1/数据包/方法.md'
        f.write_text('changed');r=m.eval_report(a)
        self.assertEqual(r['originalCounts']['通过'],1);self.assertEqual(r['counts']['通过'],0)
        self.assertEqual(r['counts']['待判定'],1);self.assertFalse(r['inputsValid'])
        with self.assertRaises(ValueError):m.eval_amend(a)

    def test_removed_package_cancels_effective_pass(self):
        a=self.amendment_setup();m.shutil.rmtree(self.w/'测试/r1/数据包')
        self.assertEqual(m.eval_report(a)['counts']['待判定'],1)

    def test_changed_questions_do_not_drop_or_pass_old_cases(self):
        a=self.amendment_setup();f=self.w/'测试/r1/题目与判据.md'
        f.write_text('## Qx 改题');r=m.eval_report(a)
        self.assertTrue(r['integrityErrors']);self.assertEqual(r['counts']['待判定'],1)
        self.assertEqual(r['effectiveResults'][0]['case'],'Q1');self.assertEqual(r['pending'],['Q2'])
        f.unlink();self.assertEqual(m.eval_report(a)['counts']['通过'],0)

    def test_shared_invalid_basis_can_be_repaired_one_case_at_a_time(self):
        a=self.amendment_setup()
        m.eval_record(A(work=self.w,run='r1',case='Q2',answer=self.root/'answer.md',verdict='通过',reason='initial',evidence='fixture',reviewer='fixture'))
        m.eval_amend(a);a.case='Q2';a.id='fix-2';m.eval_amend(a)
        pathlib.Path(a.basis).unlink();self.assertEqual(m.eval_report(a)['counts']['待判定'],2)
        new=self.root/'新依据.md';new.write_text('新依据');a.basis=new;a.supersedes='fix-2';a.id='next2'
        m.eval_amend(a);r=m.eval_report(a)
        self.assertEqual(r['counts']['待判定'],1);self.assertEqual(set(r['basisErrors']),{'Q1'})
        a.id='irrelevant';a.supersedes='next2'
        with self.assertRaises(ValueError):m.eval_amend(a)
        a.case='Q1';a.id='next1';a.supersedes='fix-1';m.eval_amend(a)
        r=m.eval_report(a);self.assertFalse(r['integrityErrors']);self.assertEqual(len(r['historyWarnings']),2)
        self.assertEqual(r['counts']['未通过'],2);self.assertEqual(r['originalCounts']['通过'],2)

    def test_moved_run_resolves_only_local_frozen_evidence(self):
        a=self.amendment_setup();m.eval_amend(a)
        dst=self.root/'迁移';dst.mkdir();self.w.rename(dst/'工作')
        (dst/'裁定.md').write_text(pathlib.Path(a.basis).read_text());a.work=dst/'工作'
        self.assertFalse(m.eval_report(a)['integrityErrors'])
        (dst/'裁定.md').write_text('changed')
        self.assertEqual(m.eval_report(a)['counts']['待判定'],1)

    def test_typed_questions_separate_handout_and_scores(self):
        q=self.root/'test.md';q.write_text('## Q1 [理解]\n题目：何时？\n判据：不能泄露\n## Q2 [迁移]\n题目：如何？\n判据：不可见\n')
        a=A(work=self.w,run='r',questions=q,package=self.p)
        with self.assertRaises(ValueError):m.eval_init(a)
        q.write_text(q.read_text()+'差异：改变限制条件\n');m.eval_init(a)
        f=self.w/'测试/r/受试题/Q1.md';self.assertEqual(f.read_text(),'何时？\n')
        m.eval_record(A(work=self.w,run='r',case='Q1',answer=self.target,verdict='通过',reason='fixture',evidence='fixture',reviewer='fixture'))
        counts=m.eval_report(a)['dimensions'];self.assertEqual(counts['理解']['通过'],1);self.assertEqual(counts['迁移']['未作答'],1)
        f.write_text('leak');self.assertEqual(m.eval_report(a)['dimensions']['理解']['待判定'],1)

    def shared(self):
        launcher=self.root/'.agents/ksf';launcher.parent.mkdir();launcher.touch()
        repo=self.root/'checkout';inst=self.root/'.agents/user-data/ability-store/packages/team/generation'
        def member(base):
            directory=base/'能力/数据包/课程';m.shutil.copytree(self.p,directory)
            return dict(id='data-package.x.topic',version='0.1.0',source='team',status='active',
                        path=str(directory/'datapackage.md'),directory=str(directory),source_root=str(base))
        item=member(repo);installed=member(inst);installed['metadata']=dict(installed)
        def call(args,**kw):
            self.assertIn('--json',args)
            if args[1]=='source':data=dict(id='team',valid=True,path=str(repo),objects=[item])
            else:
                self.assertEqual(args[args.index('--source')+1],'team')
                data=dict(valid=True,object=installed)
            return A(returncode=0,stdout=m.json.dumps(dict(ok=True,data=data)))
        return call,repo,item,installed

    def test_native_shared_candidate_install_and_exact_content(self):
        call,repo,item,installed=self.shared()
        with patch.object(m.subprocess,'run',side_effect=call) as run:
            args=(self.root,'data-package.x.topic@0.1.0','team',repo)
            self.assertFalse(m.native_package(*args,True)['installedVerified']);self.assertEqual(run.call_count,1)
            (pathlib.Path(item['directory'])/'.DS_Store').write_text('finder')
            self.assertEqual(m.native_package(*args)['identicalFiles'],2)
            self.assertEqual(m.native_package(*args[:3])['directory'],str(pathlib.Path(installed['directory']).resolve()))
            (pathlib.Path(installed['directory'])/'方法.md').write_text('drift')
            with self.assertRaises(ValueError):m.native_package(*args)

    def test_native_shared_wrong_source_version_or_install_location_rejected(self):
        call,repo,item,installed=self.shared()
        with patch.object(m.subprocess,'run',side_effect=call):
            ref='data-package.x.topic@0.1.0'
            for src in ['wrong','effective','user']:
                with self.assertRaises(ValueError):m.native_package(self.root,ref,src,repo)
            with self.assertRaises(ValueError):m.native_package(self.root,ref[:-1]+'2','team',repo)
            installed.update(item)
            with self.assertRaises(ValueError):m.native_package(self.root,ref,'team',repo)

    def test_native_default_preserves_user_identity(self):
        launcher=self.root/'.agents/ksf';launcher.parent.mkdir();launcher.touch()
        mid='data-package.x.topic';p=self.root/'能力/数据包'/mid/'datapackage.md';p.parent.mkdir(parents=True);p.touch()
        obj=dict(path=str(p),source='user',metadata=dict(id=mid,version='0.1.0',status='active'))
        def call(args,**kw):
            self.assertEqual(args[args.index('--source')+1],'user')
            return A(returncode=0,stdout=m.json.dumps(dict(ok=True,data=dict(valid=True,object=obj))))
        with patch.object(m.subprocess,'run',side_effect=call):
            self.assertEqual(m.native_package(self.root,mid+'@0.1.0')['source'],'user')
            obj['source']='another'
            with self.assertRaises(ValueError):m.native_package(self.root,mid+'@0.1.0')

    def test_initial_evidence_change_is_local_and_repairable(self):
        self.eval_setup();basis=self.root/'读图 记录.md';basis.write_text('已核准')
        a=A(work=self.w,run='r1',case='Q1',answer=self.target,verdict='通过',reason='符合',evidence=str(basis),reviewer='fixture')
        m.eval_record(a);a.case='Q2';a.evidence='方法.md / 条件节，详见实际读取记录。'*40;m.eval_record(a)
        r=m.eval_report(a);self.assertFalse(r['integrityErrors'])
        self.assertEqual(r['effectiveResults'][0]['basisSha256'],m.digest(basis))
        self.assertEqual(r['effectiveResults'][1]['evidence'],a.evidence)
        basis.write_text('改判');r=m.eval_report(a)
        self.assertEqual(set(r['basisErrors']),{'Q1'});self.assertEqual(r['originalCounts']['通过'],2)
        self.assertEqual([s['verdict'] for s in r['effectiveResults']],['待判定','通过'])
        a.case='Q1';a.supersedes='initial';a.id='fix';a.basis=basis
        with self.assertRaises(ValueError):m.eval_amend(a)
        a.basis=self.root/'新裁定.md';a.basis.write_text('重新核准');a.verdict='未通过';m.eval_amend(a)
        r=m.eval_report(a);self.assertFalse(r['integrityErrors']);self.assertTrue(r['historyWarnings'])
        self.assertEqual(r['counts']['未通过'],1)

    def test_initial_evidence_file_required_and_checked_after_move(self):
        self.eval_setup();basis=self.root/'记录.md'
        a=m.parser().parse_args(['eval-record','--work',str(self.w),'--run','r1','--case','Q1','--answer',str(self.target),
                                 '--verdict','通过','--reason','核实','--reviewer','fixture','--evidence-file',str(basis)])
        with self.assertRaises(ValueError):m.eval_record(a)
        basis.touch()
        with self.assertRaises(ValueError):m.eval_record(a)
        basis.write_text('记录');m.eval_record(a)
        dst=self.root/'迁移';dst.mkdir();a.work=self.w.rename(dst/'工作')
        copy=dst/basis.name;copy.write_bytes(basis.read_bytes())
        self.assertFalse(m.eval_report(a)['integrityErrors'])
        copy.unlink();r=m.eval_report(a)
        self.assertEqual(r['counts']['待判定'],1);self.assertEqual(set(r['basisErrors']),{'Q1'})
        a.basis=dst/'重新核准.md';a.basis.write_text('新裁定');a.id='fix';a.supersedes='initial'
        m.eval_amend(a);self.assertFalse(m.eval_report(a)['integrityErrors'])

    def test_seven_column_initial_amendment_survives_appending_file_evidence(self):
        a=self.amendment_setup();p=self.w/'测试/r1/结果清单.md'
        old=m.rows(p)[0][:7]
        p.write_text(m.table(['题目','判断','答案SHA256','评语','证据','评判者','时间'],[old]))
        m.eval_amend(a);self.assertEqual(m.rows(p.parent/'评分勘误.md')[0][3],m.row_digest(old))
        m.eval_record(A(work=self.w,run='r1',case='Q2',answer=self.target,verdict='通过',reason='符合',evidence=str(self.facts),reviewer='fixture'))
        r=m.eval_report(a);self.assertFalse(r['integrityErrors'])
        self.assertEqual(r['counts']['未通过'],1);self.assertEqual(r['originalCounts']['通过'],2)

    def plan_inputs(self):
        self.inv=self.root/'inventory.md'
        self.inv.write_text(m.table(list('abcdefgh'),[['method','src-0001','1','4','方法','条件','保留','示范']]))
        self.q=self.root/'q.md'
        self.q.write_text(''.join(f'## Q{i} [{kind}]\n题目：如何选{i}？\n依据：method\n判据：条件和动作\n' for i,kind in enumerate(['理解','应用','迁移'],1))+'差异：原条件=不限时；新约束=限时；改选依据=工序时长\n')
        return A(work=self.w,inventory=self.inv,questions=self.q,plan='p',run='r',package=self.p,audit=self.root/'audit')
    def test_missing_source_span(self):
        a=self.plan_inputs();a.inventory.write_text(a.inventory.read_text().replace('1 | 4','1 | 3'))
        with self.assertRaisesRegex(ValueError,'Unaccounted'):m.review_freeze(a)
    def test_cannot_drop_method(self):
        a=self.plan_inputs();a.inventory.write_text(a.inventory.read_text().replace('保留','精简'))
        with self.assertRaisesRegex(ValueError,'destination'):m.review_freeze(a)
    def test_transfer_requires_change(self):
        a=self.plan_inputs();a.questions.write_text(a.questions.read_text().replace('新约束=限时','新约束=不限时'))
        with self.assertRaisesRegex(ValueError,'Unchanged'):m.review_freeze(a)
    def test_missing_basis(self):
        a=self.plan_inputs();a.questions.write_text(a.questions.read_text().replace('method','absent'))
        with self.assertRaisesRegex(ValueError,'cite retained'):m.review_freeze(a)
    def test_full_review_blocks_missing_grades_audit_and_drift(self):
        a=self.plan_inputs();self.reviewed();self.mapped()
        m.review_freeze(a);m.eval_init(a)
        a.audit.write_text('阻断项：有')
        self.assertFalse(m.review_check(a)['passed'])
        for i in range(1,4):m.eval_record(A(work=self.w,run='r',case='Q'+str(i),answer=self.target,verdict='通过',reason='条件',evidence='样例',reviewer='fixture'))
        a.audit.write_text(''.join(k+'：样例\n' for k in ('原件反查','案例与工具','图片取舍','组合路径','增量与退化','独立性与限制'))+'阻断项：无\n')
        result=m.review_check(a);self.assertTrue(result['passed'],result)
        self.target.write_text('altered')
        with self.assertRaisesRegex(ValueError,'tested package'):m.review_check(a)

if __name__=='__main__':unittest.main()
