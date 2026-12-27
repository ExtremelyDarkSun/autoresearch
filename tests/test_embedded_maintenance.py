# GENERATED-BY: embedded maintenance migration
# LAST-EDIT: 2026-12-24
# PURPOSE: regression for explicitly registered direct source root only
# ORIGIN: maintenance_session and upgrade_workspace
# CUMULATIVE-DELTA: cover valid, unrelated, malformed and unsafe source paths
import json
from pathlib import Path
import pytest
from kernel.autoresearch import maintenance as m, maintenance_session as ms
from tools.upgrade_workspace import inside

def test_direct_child_only(tmp_path, monkeypatch):
    ws=tmp_path.resolve(); src=ws/'framework';src.mkdir();(src/'research.py').touch()
    state=ws/'.autoresearch';state.mkdir();manifest=state/'layout-manifest.json'
    monkeypatch.setattr(ms,'ROOT',src);monkeypatch.chdir(ws)
    for content in ['{}','broken',json.dumps({'format':1,'profile':'agent-harness','framework_root':str(ws),'files':[]})]:
        manifest.write_text(content)
        assert not m.embedded_framework(ws,src)
        with pytest.raises(ms.MaintenanceSessionError):ms._require_source_root()
    manifest.write_text(json.dumps({'format':1,'profile':'agent-harness','framework_root':str(src),'files':[]}))
    assert ms._require_source_root()==src
    assert ms._validated_workspace('.',src)==ws
    for wrong in (src,ws.parent,src/'nested'):
        with pytest.raises(ms.MaintenanceSessionError):ms._validated_workspace(str(wrong),src)
    with pytest.raises(ValueError):inside(ws,'framework/research.py')
    assert inside(ws,'AGENTS.md')==ws/'AGENTS.md'


def test_embedded_maintenance_checks_current_session(tmp_path, monkeypatch, capsys):
    import sqlite3
    from contextlib import closing
    from kernel.autoresearch import work_round
    from kernel.autoresearch.runtime.topics import _SCHEMA

    ws = tmp_path.resolve()
    src = ws / 'framework'
    src.mkdir()
    (src / 'research.py').touch()
    db = ws / ms.DATABASE_REL
    db.parent.mkdir()
    (db.parent / 'layout-manifest.json').write_text(json.dumps({
        'format': 1, 'profile': 'agent-harness', 'framework_root': str(src), 'files': [],
    }), encoding='utf-8')
    monkeypatch.setattr(ms, 'ROOT', src)
    monkeypatch.chdir(ws)
    owner = 'abcde123-1234-4567-89ab-123456789abc'
    other = 'abcde123-1234-4567-89ab-123456789abd'
    with closing(sqlite3.connect(db)) as conn, conn:
        for statement in _SCHEMA:
            conn.execute(statement)
        work_round._create_round_schema(conn)
        conn.execute("INSERT INTO topics(id,title,status,created_at,updated_at,updated_by,"
                     "generation,leader_generation,leader_session_id) VALUES "
                     "('t1','fixture','active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,'fixture',1,1,?)",
                     (owner,))
        conn.execute("INSERT INTO topic_sessions(topic_id,session_id,generation,status,opened_at,actor) "
                     "VALUES ('t1',?,1,'open',CURRENT_TIMESTAMP,'fixture')", (owner,))

    # 同一目录、同一库，仅切换测试进程中的合成身份，避免把他人的绑定算到当前会话。
    before = db.read_bytes()
    for session, bound in [('session-' + owner.upper(), True), (other, False)]:
        monkeypatch.setenv('DSH_SESSION_ID', session)
        rc = ms.main(['--workspace', '.'])
        result = json.loads(capsys.readouterr().out)
        assert rc == (2 if bound else 0), result
        assert result['ok'] is not bound
        binding = result['binding']
        assert binding['scope'] == 'target_workspace_only'
        assert binding['verified'] is True
        assert binding['conflict'] is bound
        assert binding['topic_ids'] == (['t1'] if bound else [])
        entry = result['maintenance_entry']
        assert entry['identity']['source'] == 'DSH_SESSION_ID'
        assert entry['available'] is not bound
        assert entry['read_only'] is True
        assert entry['real_write'] is False
        assert entry['deployment_authorized'] is False
        assert result['deployment_authorized'] is False
        assert db.read_bytes() == before
        if bound:
            assert result['code'] == 'role_conflict'
            assert 'database_preview' not in result
        else:
            assert binding['state'] == 'clear'
            assert result['workspace']['embedded_framework'] is True
            assert result['database_preview']['executed'] is False
