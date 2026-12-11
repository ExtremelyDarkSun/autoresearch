# GENERATED-BY: r322 static-link regression tests
# LAST-EDIT: 2026-12-11
# PURPOSE: Lock Markdown link extraction so fenced/inline code samples do not count as links, while real broken links and fenced private material still fail.
# ORIGIN: tools.check_repository markdown scanner false positive on docs/CREDENTIALS.md fenced PowerShell [bool](Get-Item ...)
# CUMULATIVE-DELTA: Cover fenced, inline, fence-then-prose, existing target, and fenced private-key behavior.
from pathlib import Path
import tempfile
import unittest
from tools.check_repository import inspect


class RepositoryLinkTests(unittest.TestCase):
    def test_fenced_powershell_sample_link_is_not_a_link(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'sample.md').write_text(
                '```powershell\n$n = "AUTODL_TOKEN"\n'
                "'{0,-32} {1}' -f $n, [bool](Get-Item \"env:$n\" -ErrorAction SilentlyContinue).Value\n"
                '```\n', encoding='utf-8')
            result = inspect(folder)
            self.assertTrue(result['ok'], result['errors'])

    def test_inline_code_sample_link_is_not_a_link(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'inline.md').write_text(
                'Use `[not-a-link](missing.md)` as a sample.\n', encoding='utf-8')
            self.assertTrue(inspect(folder)['ok'])

    def test_real_missing_link_is_reported(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'broken.md').write_text(
                'See [missing](missing.md).\n', encoding='utf-8')
            result = inspect(folder)
            self.assertFalse(result['ok'])
            self.assertTrue(any('broken link: missing.md' in error for error in result['errors']))

    def test_existing_link_passes(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'target.md').write_text('# target\n', encoding='utf-8')
            Path(folder, 'source.md').write_text(
                'See [target](target.md#target).\n', encoding='utf-8')
            self.assertTrue(inspect(folder)['ok'])

    def test_missing_link_after_fence_is_still_reported(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'after-fence.md').write_text(
                '```powershell\n[bool](Get-Item "env:$n")\n```\n\n'
                '[still missing](missing.md)\n', encoding='utf-8')
            result = inspect(folder)
            self.assertFalse(result['ok'])
            self.assertTrue(any('broken link: missing.md' in error for error in result['errors']))
            self.assertFalse(any('Get-Item' in error for error in result['errors']))

    def test_fenced_private_key_is_still_reported(self):
        header = '-----BEGIN ' + 'PRIVATE KEY-----'
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'key.md').write_text(
                '```text\n' + header + '\nAAAA\n-----END PRIVATE KEY-----\n```\n', encoding='utf-8')
            result = inspect(folder)
            self.assertFalse(result['ok'])
            self.assertTrue(any('private key' in error for error in result['errors']))


if __name__ == '__main__':
    unittest.main()
