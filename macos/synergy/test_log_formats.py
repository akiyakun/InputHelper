"""Regression checks for Synergy logs and startup checks (no Karabiner writes)."""
import contextlib
import io
import json
import logging
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from bridge_karabiner import Bridge, find_cli, main
from watch_screens import default_log, describe, log_message


class LogFormatsTest(unittest.TestCase):
    def test_bridge_transitions_and_resets_in_both_formats(self):
        messages = [
            ('switch from "mac" to "win"', True),
            ('jump from "win" to "mac"', False),
            ('switch from "mac" to "win"', True),
            ('client "win" has disconnected', False),
            ('switch from "mac" to "win"', True),
            ('stopping core process', False),
            ('entering screen', False),
            ('suspend', False),
        ]
        for structured in (False, True):
            bridge = Bridge('win', Path('unused'))
            with patch.object(bridge, 'set_active') as setter:
                for message, expected in messages:
                    line = '[2026-09-27T07:00:00] INFO: ' + message
                    if structured:
                        line = json.dumps({'source': 'core', 'msg': line})
                    bridge.handle_line(line)
                    self.assertEqual(setter.call_args.args, (expected,))
                self.assertEqual(setter.call_count, len(messages))

    def test_structured_description_and_invalid_records(self):
        line = '[2026-09-27T07:00:00] INFO: switch from "mac" to "win"'
        self.assertEqual(describe(line), describe(json.dumps({'msg': line})))
        for record in ('{broken', '{}', '{"msg":null}', '{"msg":42}'):
            self.assertEqual(log_message(record), '')
            self.assertIsNone(describe(record))

    def test_default_prefers_jsonl_over_stale_legacy_log(self):
        with tempfile.TemporaryDirectory() as folder:
            home = Path(folder)
            directory = home / 'Library/Logs/Synergy'
            directory.mkdir(parents=True)
            with patch.object(Path, 'home', return_value=home):
                self.assertEqual(default_log(), directory / 'synergy.log')
                (directory / 'synergy.log').touch()
                (directory / 'synergy.jsonl').touch()
                self.assertEqual(default_log(), directory / 'synergy.jsonl')

    def test_finds_cli_in_new_or_old_karabiner_location(self):
        with tempfile.TemporaryDirectory() as folder:
            new, old = Path(folder) / 'new', Path(folder) / 'old'
            with self.assertRaisesRegex(RuntimeError, 'Karabiner CLI'):
                find_cli((new, old))
            old.touch()
            self.assertEqual(find_cli((new, old)), old)
            new.touch()
            self.assertEqual(find_cli((new, old)), new)

    def test_missing_target_is_written_to_service_log(self):
        with tempfile.TemporaryDirectory() as folder:
            log = Path(folder) / 'service.log'
            root = logging.getLogger()
            self.addCleanup(root.setLevel, root.level)
            # Fail instead of starting the real monitor if the check is broken.
            with patch('bridge_karabiner.find_cli', side_effect=AssertionError('reached the CLI')), \
                    patch.object(root, 'handlers', []), \
                    patch('sys.argv', ['bridge', '--service-log', str(log)]), \
                    contextlib.redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit):
                    main()
                for handler in root.handlers:
                    handler.close()
            self.assertIn('--target', log.read_text(encoding='utf-8'))


if __name__ == '__main__':
    unittest.main()
