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
    def tearDown(self):self.tmp.cleanup()
    def prep(self,refresh=False):return m.prepare(A(course=str(self.c),source=[self.src.name],work=str(self.w),refresh=refresh))
    def mapped(self):return m.add_map(A(work=str(self.w),id='method',source='src-0001',start=1,end=4,target=str(self.target),heading='条件',note='fixture对应，仅机械验证'))
    def reviewed(self):
        f=self.root/'识别.md';f.write_text('\n'.join('## '+h+'\n实际记录或不适用\n' for h in m.IMAGE_SECTIONS));return m.image_save(A(work=str(self.w),id='img-0001',input=str(f),status='已核验',tool='fixture declaration; no actual vision'))
    def test_prepare_stable_ids_and_context(self):
        self.assertEqual(self.prep()['images'],1);r=m.rows(self.w/'图片识别/图片清单.md')[0];self.assertEqual(r[0],'img-0001');self.assertEqual(r[2],'3')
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

if __name__=='__main__':unittest.main()
