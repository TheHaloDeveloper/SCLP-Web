import os
import psycopg2
import psycopg2.extras
import psycopg2.pool

pool = psycopg2.pool.ThreadedConnectionPool(1, 5, os.environ["DATABASE_URL"])

def query(sql, params=None):
    conn = pool.getconn()
    try:
        with conn:
            with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
                cur.execute(sql, params)
                return [dict(row) for row in cur.fetchall()] if cur.description else None
    finally:
        pool.putconn(conn)
