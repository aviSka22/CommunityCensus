"""From which network address a request comes.

It is the connection's own. Only when the connection comes from a balancer that the setting
``TRUSTED_BALANCERS`` names is the address that this balancer passed on used. A header that a
client sends of itself is never read: anyone could write another address into it.
"""

from ipaddress import IPv4Address, IPv4Network, IPv6Address, IPv6Network, ip_address, ip_network

from fastapi import Request

type Address = IPv4Address | IPv6Address
type Network = IPv4Network | IPv6Network

_PASSED_ON = "X-Forwarded-For"
# A subscriber gets a whole network of this size, so one phone has any number of addresses in it.
_ONE_SUBSCRIBER = 64


def network_address(request: Request) -> str:
    """As one text, with an IPv6 address grouped by its /64."""
    peer = request.client.host if request.client else ""
    own = _parsed(peer)
    if own is None:
        return peer  # Not a network connection: a test, or a socket of this machine.
    trusted: tuple[Network, ...] = request.app.state.settings.trusted_balancers
    return _grouped(_passed_on(request, own, trusted) if _within(own, trusted) else own)


def _passed_on(request: Request, balancer: Address, trusted: tuple[Network, ...]) -> Address:
    """From the end, because each balancer adds at the end what it saw. The rest is the client's."""
    listed = ",".join(request.headers.getlist(_PASSED_ON)).split(",")
    for entry in reversed(listed):
        address = _parsed(entry.strip())
        if address is None:
            break
        if not _within(address, trusted):
            return address
    return balancer


def _parsed(text: str) -> Address | None:
    try:
        address = ip_address(text)
    except ValueError:
        return None
    return getattr(address, "ipv4_mapped", None) or address


def _within(address: Address, networks: tuple[Network, ...]) -> bool:
    return any(address in network for network in networks)


def _grouped(address: Address) -> str:
    if isinstance(address, IPv6Address):
        return str(ip_network((address, _ONE_SUBSCRIBER), strict=False))
    return str(address)
