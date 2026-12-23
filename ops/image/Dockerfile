# syntax=docker/dockerfile:1
# The one image of the server: the API, the worker, the migration and the operator's commands.
# Everything outside the repository is pinned by its content. No setting has a value here.
# Build it with ops/image/build.

FROM postgres:18.6-trixie@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42 AS postgres
RUN <<'SH'
set -eu
mkdir -p /out/bin /out/lib
cp /usr/lib/postgresql/18/bin/pg_dump /usr/lib/postgresql/18/bin/pg_restore /out/bin/
ldd /out/bin/* | awk '$2 == "=>" {print $3}' | sort -u | xargs cp -L -t /out/lib/
SH

FROM python:3.13.18-slim-trixie@sha256:608ead88b4be5e5f73e861b3fc7cc07076c9565a907051140a252e4d7be36534 AS python

FROM python AS programs
ADD --checksum=sha256:63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd \
    https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-linux-amd64.tar.gz /tmp/age.tgz
COPY --from=postgres /out /tmp/postgres
RUN <<'SH'
set -eu
mkdir -p /out/bin /out/lib
tar -xzf /tmp/age.tgz -C /out/bin --strip-components=1 --no-same-owner age/age age/age-keygen
mv /tmp/postgres/bin/* /out/bin/
# Only the libraries that this system does not have. The rest stay under its own updates.
for library in /tmp/postgres/lib/*; do
  ldconfig -p | grep -qF "${library##*/} " || mv "$library" /out/lib/
done
SH

FROM python AS packages
COPY --from=astral/uv:0.11.32@sha256:df4cae8f3a96d175e2e5f992e597550000edbe78fdc2594d5cd8de1a217f504c /uv /usr/local/bin/uv
WORKDIR /srv/server
COPY server/pyproject.toml server/uv.lock ./
# Behind a proxy with its own certificate, ops/image/build passes that certificate for this step.
RUN --mount=type=secret,id=ca <<'SH'
set -eu
if [ -f /run/secrets/ca ]; then export SSL_CERT_FILE=/run/secrets/ca; fi
uv sync --locked --no-dev --no-cache --compile-bytecode --python /usr/local/bin/python
SH

FROM python
ENV PATH=/srv/server/.venv/bin:/usr/local/bin:/usr/bin:/bin \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
COPY --from=programs /out/bin/ /usr/local/bin/
COPY --from=programs /out/lib/ /usr/local/lib/
WORKDIR /srv/server
COPY --from=packages /srv/server/.venv .venv
COPY ops/image/entry /usr/local/bin/entry
COPY server/app app
COPY server/migrations migrations
# The published keys with which the server does not start on live. It looks for them here.
COPY data/reference/receipt/test-public-keys.json /srv/data/reference/receipt/
# The versions of the form, which of their words a native speaker and the lawyer have read, and
# where phones look for their location.
COPY data/reference/forms/form-v*.json data/reference/forms/legal-review.json \
    data/reference/forms/location-rules.json /srv/data/reference/forms/
COPY apps/mobile/src/i18n/review.json /srv/apps/mobile/src/i18n/
# The places. The official lists only: Dockerfile.dockerignore keeps a made-up one out.
COPY data/reference/places/ /srv/data/reference/places/
RUN /usr/sbin/ldconfig && python -m compileall -q app migrations \
    && pg_dump --version && pg_restore --version && age --version
# The one folder that the server writes to: where the nightly copy is made. A volume goes here.
RUN install --directory --owner 10001 --group 10001 --mode 700 /scratch
# A number, so that a host can see that it is not root without reading the image.
USER 10001:10001
ENTRYPOINT ["entry"]
