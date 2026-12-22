"""The steps that need the database's admin account: roles, PostGIS, default rights, a restore."""

from migrations.bootstrap.run import around_a_restore, bootstrap

__all__ = ["around_a_restore", "bootstrap"]
