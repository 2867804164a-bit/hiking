import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import os
import version
import release


class DeliveryTests(unittest.TestCase):
    def test_initial_navigation_keeps_session(self):
        # The first navigation must see the same gateway as script and API requests.
        root = version.ROOT
        android = (root/'android/app/src/main/java/com/ridgefold/hiking/MainActivity.java').read_text('utf-8')
        ios = (root/'ios/Ridgefold/AppDelegate.swift').read_text('utf-8')
        self.assertNotIn('ngrok-skip-browser-warning', android.split('private void home()')[1].split('private void failed()')[0])
        self.assertNotIn('ngrok-skip-browser-warning', ios.split('private func openHome()')[1].split('private func trusted')[0])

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
