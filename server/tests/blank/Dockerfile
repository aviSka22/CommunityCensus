# A blank Ubuntu LTS server for the tests: what a provider hands over, and nothing of ours.
FROM ubuntu:26.04@sha256:a8417def3fc37c2d8cf513fe69ef871d415a45a27847779fae461c5047710edd
RUN apt-get update -qq \
    && DEBIAN_FRONTEND=noninteractive apt-get install -qqy systemd systemd-sysv ca-certificates > /dev/null \
    && rm -rf /var/lib/apt/lists/* /usr/sbin/policy-rc.d
# Where this machine still has the older control groups, the server gets the newer ones it expects.
RUN printf '%s\n' '#!/bin/sh' \
    'if [ "$(stat -fc %T /sys/fs/cgroup)" != cgroup2fs ]; then' \
    '  umount --recursive /sys/fs/cgroup; mount -t cgroup2 none /sys/fs/cgroup' \
    'fi' 'exec /sbin/init' > /start && chmod +x /start
# Docker keeps its files here, and cannot do so inside a layer of another Docker.
VOLUME ["/var/lib/docker", "/var/lib/containerd"]
STOPSIGNAL SIGRTMIN+3
CMD ["/start"]
