import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import os
import version
import release


class DeliveryTests(unittest.TestCase):
    def test_increment(self):
        self.assertEqual(version.resolve('1.2.0','v1.1.0'),'1.2.0')
        self.assertEqual(version.resolve('1.2.0','v1.2.9'),'1.2.10')
        self.assertEqual(version.resolve('1.2.0','v1.9.999'),'1.10.0')
        with self.assertRaises(ValueError):
            version.resolve('1.2.0','v1.2.0-pre.1')

    def test_incomplete_release_stops_before_network(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(ValueError):
                release.verify(Path(d),'1.2.0','a'*40)

    def test_changed_head_keeps_stable(self):
        with patch.dict(os.environ,GITHUB_REF='refs/heads/main',GITHUB_EVENT_NAME='push',
                        GITHUB_SHA='a'*40,GITHUB_REPOSITORY='test/repo'), \
             patch.object(release,'verify'), patch.object(release,'gh',return_value={'sha':'b'*40}) as api:
            release.publish('1.2.0','v1.1.0')
            api.assert_called_once_with('api','repos/test/repo/commits/main')

    def test_reject_non_main(self):
        with patch.dict(os.environ,GITHUB_SHA='a'*40,GITHUB_REPOSITORY='test/repo',GITHUB_REF='refs/heads/other'):
            with self.assertRaises(ValueError):
                release.publish('1.2.0','v1.1.0')


if __name__=='__main__':
    unittest.main()
