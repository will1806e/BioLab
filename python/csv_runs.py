"""Leitura do CSV de controle exportado pelo laboratório."""
import csv
import io
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP

from quality import bula_sd, number


def normalized(value):
    return ''.join(c for c in unicodedata.normalize('NFKD', value.strip().casefold())
                   if not unicodedata.combining(c))


FIELDS = {'tecnica', 'data', 'resultado', 'unidade', 'media', 'desvio padrao', 'ranger'}
DECIMAL = r'[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)'


def parse_csv(content):
    try:
        source = content.decode('utf-8-sig')
    except UnicodeDecodeError:
        source = content.decode('cp1252', errors='strict')
    reader = csv.reader(io.StringIO(source, newline=''), delimiter=';', strict=True)
    try:
        header = [normalized(cell) for cell in next(reader, [])]
        missing = FIELDS.difference(header)
        if missing:
            raise ValueError('Faltam colunas no CSV separado por ponto e vírgula: ' + ', '.join(sorted(missing)))
        if len(set(header)) != len(header):
            raise ValueError('Há nomes de colunas repetidos no CSV.')
        metadata = {}
        runs = []
        for cells in reader:
            if not any(cell.strip() for cell in cells):
                continue
            if len(cells) != len(header):
                raise ValueError('Quantidade de colunas diferente do cabeçalho.')
            row = dict(zip(header, (c.strip() for c in cells)))
            for key in ('tecnica', 'unidade', 'media', 'desvio padrao', 'ranger'):
                if row[key]:
                    if key in metadata and row[key] != metadata[key]:
                        raise ValueError(f'O campo {key} mudou dentro da série.')
                    metadata[key] = row[key]
            try:
                local = datetime.strptime(row['data'], '%d/%m/%Y %H:%M')
            except ValueError:
                raise ValueError('Data inválida. Use DD/MM/AAAA HH:MM.') from None
            instant = local.replace(tzinfo=timezone(timedelta(hours=-3))).astimezone(timezone.utc)
            runs.append((instant.replace(tzinfo=None), number(row['resultado'], 'Resultado')))
    except (csv.Error, ValueError) as exc:
        raise ValueError(f'CSV, linha {reader.line_num}: {exc}') from None
    if not runs:
        raise ValueError('O CSV não contém resultados.')
    for key in ('tecnica', 'unidade', 'media', 'ranger', 'desvio padrao'):
        if key not in metadata:
            raise ValueError(f'O campo {key} está vazio no CSV.')
    bounds = re.fullmatch(rf'({DECIMAL})\s*[-–]\s*({DECIMAL})', metadata['ranger'])
    if not bounds:
        raise ValueError('ranger inválido. Informe mínimo e máximo, por exemplo 4,56-6,18.')
    low, high = (number(s, 'ranger') for s in bounds.groups())
    target = number(metadata['media'], 'Média')
    sd = bula_sd(low, target, high)
    supplied = metadata['desvio padrao'].replace(',', '.')
    if not re.fullmatch(DECIMAL, supplied) or number(supplied, 'Desvio padrão') <= 0:
        raise ValueError('Desvio padrão inválido no CSV.')
    # Compara na precisão declarada pelo equipamento, mantendo o DP calculado para as regras.
    precision = Decimal(1).scaleb(Decimal(supplied).as_tuple().exponent)
    calculated = Decimal(str(sd))
    if precision.as_tuple().exponent > calculated.as_tuple().exponent:
        calculated = calculated.quantize(precision, rounding=ROUND_HALF_UP)
    if calculated != Decimal(supplied):
        raise ValueError(f'O DP informado ({supplied}) diverge do DP calculado pelo ranger ({sd:g}).')
    return dict(analito=metadata['tecnica'], unidade=metadata['unidade'], alvo=target,
                limite_min=low, limite_max=high, desvio=sd), sorted(runs, key=lambda item: item[0])
