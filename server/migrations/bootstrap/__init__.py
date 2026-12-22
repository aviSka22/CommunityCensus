"""The one step that needs the database's admin account: roles, PostGIS and default rights."""

from migrations.bootstrap.run import bootstrap

__all__ = ["bootstrap"]
