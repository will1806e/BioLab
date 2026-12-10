"""Parâmetros de gravação de corridas manuais."""
import json


INSERT_RUN = ('INSERT INTO corridas (serie_id, usuario_id, criado_em, resultado, z, status, regras, fora_bula) '
              'VALUES (%s,%s,%s,%s,%s,%s,%s,%s)')


def run_params(identifier, user_id, instant, value, result):
    return (identifier, user_id, instant, value, result['z'], result['status'],
            json.dumps(result['regras']), result['fora_bula'])
