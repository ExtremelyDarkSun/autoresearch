import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

try:
    import zstandard
except ImportError:
    raise unittest.SkipTest('requires zstandard')

spec = importlib.util.spec_from_file_location('session_token_report', Path(__file__).resolve().parents[1]/'skills/session-token-report/report.py')
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)


def event(seq, amount):
    return dict(type='assistant/message', seq=seq, time=seq*1000,
                data=dict(turn=1, step=1, usage=dict(inputTokens=amount, outputTokens=2, cacheReadTokens=3, cacheWriteTokens=1)))


class Usage(unittest.TestCase):
    def test_retry_and_stream(self):
        retry = dict(type='llm/retry-started', data=dict(turn=1, step=1))
        attempt = dict(type='assistant/attempt', time=4000, seq=4, data=dict(turn=1, step=1,
                       stream=[dict(chunk=dict(type='usage', usage=dict(inputTokens=7, outputTokens=1))) ]))
        rows, missing = r.samples([event(1, 19), event(2, 4), retry, attempt])
        self.assertEqual(rows, [(2000,2,(4,2,3,1)), (4000,4,(7,1,0,0))])
        self.assertEqual(missing, 0)

    def test_tree(self):
        with tempfile.TemporaryDirectory() as temp:
            home = Path(temp).resolve()
            def add(n, parent=None, seq=1):
                name = 'session-00000000-0000-0000-0000-'+str(n).zfill(12)
                folder = home/'sessions'/'ws'/name
                folder.mkdir(parents=True)
                rows = [dict(id=name, parentSession=parent, createdAt=0), event(seq,4)]
                (folder/r.NAME).write_bytes(zstandard.ZstdCompressor().compress(b''.join((json.dumps(x)+'\n').encode() for x in rows)))
                return name
            root = add(1)
            add(3, add(2,root), 2)
            add(4)
            d = r.report(home,root,0,2000)
            self.assertEqual(d['totalTokens'],20)
            self.assertEqual(d['tokensPerHour'],36000)
            self.assertEqual([a['sharePct'] for a in d['agents']],[50,50,0])
            self.assertEqual(r.report(home,root,2000)['totalTokens'],10)
            self.assertIsNone(r.report(home,root,3000)['totalTokens'])
            with self.assertRaises(ValueError): r.report(home,'../*')

if __name__ == '__main__':
    unittest.main()
