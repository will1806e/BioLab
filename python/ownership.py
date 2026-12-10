"""Atualiza cadastros antigos para separar os dados por conta, sem apagá-los."""


def ensure_owner_columns(connection, postgres):
    """Associa registros antigos ao autor da primeira corrida e prepara novos donos."""
    resources = (('equipamentos', 'nome_equipamento', 'equipamento_id'),
                 ('lotes', 'codigo', 'id_lote'), ('analitos', 'nome', 'id_analito'))
    with connection.cursor() as cursor:
        for table, _, _ in resources:
            if postgres:
                cursor.execute(f'ALTER TABLE {table} ADD COLUMN IF NOT EXISTS usuario_id BIGINT REFERENCES usuarios(id)')
            else:
                cursor.execute('SELECT COLUMN_TYPE FROM information_schema.COLUMNS '
                               'WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s AND COLUMN_NAME=%s',
                               (table, 'usuario_id'))
                if not cursor.fetchone():
                    cursor.execute(f'ALTER TABLE `{table}` ADD COLUMN usuario_id BIGINT NULL')

        for table, _, relation in resources:
            cursor.execute(f'UPDATE {table} SET usuario_id=(SELECT c.usuario_id FROM corridas c '
                           f'JOIN series s ON s.id=c.serie_id WHERE s.{relation}={table}.id '
                           'ORDER BY c.criado_em,c.id LIMIT 1) WHERE usuario_id IS NULL')

        for table, name, _ in resources:
            if postgres:
                cursor.execute(f'ALTER TABLE {table} DROP CONSTRAINT IF EXISTS {table}_{name}_key')
                cursor.execute(f'CREATE UNIQUE INDEX IF NOT EXISTS uq_{table}_usuario_nome '
                               f'ON {table} (usuario_id,{name})')
            else:
                cursor.execute(f'SHOW INDEX FROM `{table}`')
                indexes = {}
                for row in cursor.fetchall():
                    indexes.setdefault(row['Key_name'], []).append(row)
                for key, parts in indexes.items():
                    if key != 'PRIMARY' and all(part['Non_unique'] == 0 for part in parts) and len(parts) == 1 and parts[0]['Column_name'] == name:
                        cursor.execute(f'ALTER TABLE `{table}` DROP INDEX `{key}`')
                if f'uq_{table}_usuario_nome' not in indexes:
                    cursor.execute(f'ALTER TABLE `{table}` ADD UNIQUE KEY uq_{table}_usuario_nome (usuario_id,{name})')
    connection.commit()
