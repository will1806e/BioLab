"""Confirma que as consultas e gravações usam a conta autenticada."""

import pytest

import app as app_module
from app import app


@pytest.fixture
def client():
    app.config.update(TESTING=True)
    with app.test_client() as test_client:
        with test_client.session_transaction() as session:
            session['usuario'] = {'id': 42, 'nome': 'Conta A', 'cargo': 'Biomédico'}
        yield test_client


@pytest.mark.parametrize('path', ['/api/equipamentos', '/api/series', '/api/corridas',
                                   '/api/historico-legado', '/api/resumo'])
def test_private_lists_apply_user_filter(client, monkeypatch, path):
    executed = []

    def query(sql, args=()):
        executed.append((sql, args))
        return [{'n': 0}] if 'COUNT(*) AS n' in sql else []

    monkeypatch.setattr(app_module, 'query', query)
    assert client.get(path).status_code == 200
    assert executed
    assert all('usuario_id=%s' in sql or 'id_usuario=%s' in sql for sql, _ in executed)
    assert all(42 in args for _, args in executed)


def test_other_accounts_chart_is_not_available(client, monkeypatch):
    def query(sql, args=()):
        assert 'e.usuario_id=%s' in sql
        assert args == (9, 42)
        return []

    monkeypatch.setattr(app_module, 'query', query)
    assert client.get('/api/series/9').status_code == 404


def test_run_cannot_use_another_accounts_equipment(client, monkeypatch):
    class Cursor:
        def __enter__(self): return self
        def __exit__(self, *_): return False
        def execute(self, sql, args):
            assert 'usuario_id=%s' in sql
            assert args == (9, 42)
        def fetchone(self): return None

    class Connection:
        def cursor(self): return Cursor()
        def rollback(self): pass

    monkeypatch.setattr(app_module, 'get_db', lambda: Connection())
    response = client.post('/api/corridas', json={
        'equipamento_id': 9, 'analito': 'Glicose', 'lote': 'L1', 'controle': 'Nível 2',
        'unidade': 'mg/dL', 'alvo': 100, 'resultado': 100, 'limite_min': 94, 'limite_max': 106,
    })
    assert response.status_code == 400
    assert 'Equipamento não encontrado' in response.json['error']
