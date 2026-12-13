"""Exercise the packaged host against synthetic SQLite files, never the installed service."""
from contextlib import closing
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile


def snapshot(path):
    """Compare all rows and binary payloads. VACUUM may change physical page layout."""
    with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True)) as db:
        assert db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
        assert not db.execute("PRAGMA foreign_key_check").fetchall()
        names = db.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = {name: db.execute(f'SELECT * FROM "{name}" ORDER BY rowid').fetchall()
                  for name, in names}
        version = db.execute("PRAGMA user_version").fetchone()[0]
        return version, tables


def run(package, suite):
    host = suite / '服务程序'
    host.mkdir()
    for part in package.iterdir():
        if part.is_file():
            shutil.copyfile(part, host / part.name)
    data = suite / '用户数据'
    source = data / 'trailpack.sqlite'
    env = dict(os.environ, TRAILPACK_DATA=str(data), NGROK_AUTHTOKEN='',
               TRAILPACK_PUBLIC_ORIGIN='https://trails.test')

    def invoke(*args, expected=0):
        result = subprocess.run([host / 'Trailpack.exe', *args], cwd=suite, env=env,
                                capture_output=True, text=True, encoding='utf-8',
                                timeout=45)
        assert result.returncode == expected, (args, result.returncode, result.stderr)

    def prepare(expected=0):
        invoke('prepare', suite, expected=expected)

    prepare()
    assert snapshot(source)[0] == 4
    # Reconstruct the former v2 layout, including data in every user table.
    with closing(sqlite3.connect(source)) as db:
        db.executescript("""
        DROP VIEW summit_visible_topics;
        ALTER TABLE summit_topics DROP COLUMN deleted;
        ALTER TABLE summit_profiles DROP COLUMN avatar;
        ALTER TABLE summit_profiles DROP COLUMN avatar_key;
        PRAGMA user_version=2;
        INSERT INTO users(id,name,salt,hash) VALUES (1,'山友甲','s','h'),(2,'山友乙','s2','h2');
        INSERT INTO sessions VALUES ('test',1,2000000000000);
        INSERT INTO posts(id,uid,kind,title,track,gear,photo,status)
            VALUES(7,1,'路线','保留轨迹','{"meters":123}','{"mass":410}',X'000102FE','private');
        INSERT INTO invites(sender,recipient,note) VALUES(1,2,'约伴');
        INSERT INTO registrations(uid,place_key,profile,end_day) VALUES(1,'test','{}','2030-08-09');
        INSERT INTO saved_plans VALUES(1,'a','行囊','{"items":[{"mass":410}]}',1,1,'2026-12-13');
        INSERT INTO book_state VALUES(1,'a',1);
        INSERT INTO expeditions VALUES(1,1,'{"day":2}');
        INSERT INTO summit_profiles VALUES(1,'步道','green');
        INSERT INTO summit_topics(id,uid,circle,kind,title,body,photo)
            VALUES(3,1,'山野闲谈','讨论','周末','徒步',X'FF00AABC');
        INSERT INTO summit_replies(pid,uid,body) VALUES(3,2,'回复');
        INSERT INTO summit_likes VALUES(3,2);
        INSERT INTO summit_follows VALUES(2,1);
        INSERT INTO summit_messages(sender,recipient,body,client_key) VALUES(1,2,'消息','test1');
        """)
    before = snapshot(source)
    # A real DDL error at the last step must undo every earlier step.
    with closing(sqlite3.connect(source)) as db:
        db.execute("CREATE VIEW summit_visible_topics AS SELECT * FROM summit_topics")
    prepare(expected=2)
    assert snapshot(source) == before
    assert len(list((data / '升级备份').glob('*.sqlite'))) == 1
    with closing(sqlite3.connect(source)) as db:
        db.execute('DROP VIEW summit_visible_topics')
    prepare()
    prepare()  # no-op after an already successful migration
    backups = list((data / '升级备份').glob('*.sqlite'))
    assert len(backups) == 2 and all(snapshot(p) == before for p in backups)
    version, upgraded = snapshot(source)
    assert version == 4
    assert upgraded['summit_profiles'][0][-2:] == (None, None)
    assert upgraded['summit_topics'][0][-1] == 0
    upgraded['summit_profiles'] = [r[:-2] for r in upgraded['summit_profiles']]
    upgraded['summit_topics'] = [r[:-1] for r in upgraded['summit_topics']]
    assert upgraded == before[1], "User rows changed during migration"
    print('PASS schema 2 -> 4, automatic backups, failed migration rollback, idempotence')

    # Keep WAL frames live while the real maintenance utility snapshots the database.
    with closing(sqlite3.connect(source)) as db:
        db.execute("PRAGMA wal_autocheckpoint=0")
        db.execute("UPDATE summit_profiles SET avatar=X'FF0001AA', avatar_key='test'")
        db.commit()
        db.execute("UPDATE summit_messages SET body='uncommitted'")
        invoke('data', 'backup')
        db.rollback()
    invoke('data', 'check')
    backup, = (data / '备份').glob('*.sqlite')
    stable = snapshot(source)
    assert snapshot(backup) == stable
    assert not list(data.rglob('*.partial'))
    # Restore into a fresh destination via the existing legacy importer.
    data = suite / 'restored'
    env['TRAILPACK_DATA'] = str(data)
    legacy = suite / 'data-internet'
    legacy.mkdir()
    shutil.copyfile(backup, legacy / source.name)
    restored = data / source.name
    prepare()
    assert snapshot(restored) == stable
    print('PASS WAL snapshot with active writer, avatar, uploads, private messages, restore')

    with closing(sqlite3.connect(restored)) as db:
        db.execute("PRAGMA user_version=999")
    prepare(expected=2)
    assert snapshot(restored) == (999, stable[1])
    with closing(sqlite3.connect(restored)) as db:
        db.execute("PRAGMA user_version=4")
        db.execute("UPDATE summit_messages SET sender=999")
        db.commit()
    invoke('data', 'check', expected=2)
    invoke('data', 'backup', expected=2)
    assert not list((data / '备份').glob('*.sqlite'))
    with closing(sqlite3.connect(restored)) as db:
        db.execute("DROP TABLE summit_messages")
        db.commit()
    invoke('data', 'check', expected=2)
    prepare(expected=2)
    print('PASS incompatible downgrade, orphaned backup and missing table rejected')


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError('Enable Python assertions for this test')
    with tempfile.TemporaryDirectory(prefix='ridgefold-db-') as tmp:
        run(Path(sys.argv[1]).resolve(strict=True), Path(tmp))
