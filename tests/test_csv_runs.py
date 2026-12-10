import io

import pytest

from app import app
from csv_runs import parse_csv


HEADER = 'técnica;ID;Data;Resultado;Unidade;Erro ABS;Erro REL %;Média;Desvio padrão;ranger\n'
ROW = 'Ácido úrico;1;05/02/2025 14:18;5,91;mg/dL;;;5,37;0,27;4,56-6,18\n'
SECOND = ';2;04/02/2025 09:03;4,56;mg/dL;;;;;\n'


def test_csv_register_action_is_rejected():
    client = app.test_client()
    with client.session_transaction() as session:
        session['usuario'] = {'id': 1}
    response = client.post('/api/corridas/csv', data={
        'arquivo': (io.BytesIO((HEADER + ROW).encode()), 'corridas.csv'), 'acao': 'registrar'})
    assert response.status_code == 400 and 'temporária' in response.json['error']


@pytest.mark.parametrize('encoding', ['utf-8-sig', 'cp1252'])
def test_preview(encoding):
    client = app.test_client()
    with client.session_transaction() as session:
        session['usuario'] = {'id': 1}
    content = (HEADER + ROW + SECOND).encode(encoding)
    response = client.post('/api/corridas/csv', data={'arquivo': (io.BytesIO(content), 'exemplo.csv')})
    assert response.status_code == 200
    series = response.json
    assert series['alvo'] == 5.37 and series['desvio'] == .27
    assert series['estatisticas']['n'] == 2 and len(series['limites']) == 7
    first, second = series['corridas']
    assert first['criado_em'] == '2025-02-04T12:03:00+00:00'
    assert first['regras'] == ['1_2s'] and not first['fora_bula']
    assert second['z'] == 2 and second['regras'] == []


@pytest.mark.parametrize('content,message', [
    (HEADER, 'não contém resultados'),
    (HEADER + ROW.replace('0,27', '0,28'), 'diverge'),
    (HEADER + ROW + SECOND.replace('4,56', 'inválido'), 'linha 3'),
    (HEADER + ROW + SECOND.replace('mg/dL', 'g/L'), 'unidade mudou'),
    (HEADER + ROW.replace('4,56-6,18', '4,56-6,10'), 'ponto médio'),
    (HEADER + ROW.replace('05/02/2025', '31/02/2025'), 'Data inválida'),
])
def test_invalid_csv(content, message):
    with pytest.raises(ValueError, match=message):
        parse_csv(content.encode())


def test_repeating_reference_dp_at_three_sigma():
    from collections import deque
    from quality import classify
    assert classify(deque(maxlen=9), 2, 1, 1/3, 0, 2)['regras'] == ['1_2s']
