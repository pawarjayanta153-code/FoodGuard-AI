from __future__ import annotations

import ssl

from backend.config import _database_engine_options


def test_mysql_tls_is_verified_in_production(monkeypatch):
    monkeypatch.delenv("FOODGUARD_DB_SSL_CA", raising=False)
    monkeypatch.delenv("FOODGUARD_DB_SSL", raising=False)
    options = _database_engine_options("mysql+pymysql://user:secret@db.example/foodguard", production=True)
    context = options["connect_args"]["ssl"]
    assert isinstance(context, ssl.SSLContext)
    assert context.check_hostname is True
    assert context.verify_mode == ssl.CERT_REQUIRED


def test_local_mysql_tls_is_opt_in_but_sqlite_is_unchanged(monkeypatch):
    monkeypatch.delenv("FOODGUARD_DB_SSL_CA", raising=False)
    monkeypatch.setenv("FOODGUARD_DB_SSL", "false")
    local = _database_engine_options("mysql+pymysql://root@127.0.0.1/foodguard", production=False)
    sqlite = _database_engine_options("sqlite:///:memory:", production=True)
    assert "connect_args" not in local
    assert "connect_args" not in sqlite


def test_local_mysql_can_use_verified_system_ca_tls(monkeypatch):
    monkeypatch.delenv("FOODGUARD_DB_SSL_CA", raising=False)
    monkeypatch.setenv("FOODGUARD_DB_SSL", "true")
    context = _database_engine_options("mysql+pymysql://root@127.0.0.1/foodguard", production=False)["connect_args"]["ssl"]
    assert context.check_hostname is True
    assert context.verify_mode == ssl.CERT_REQUIRED
