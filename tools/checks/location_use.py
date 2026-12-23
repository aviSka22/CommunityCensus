"""Whether a built app can learn where the phone is while nobody looks at the app (S15)."""

from collections.abc import Callable, Iterator, Mapping

from tools.checks.built_android import elements

WHILE_IN_USE = {
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_FINE_LOCATION",
}
# What a service of Android has among its types when it goes on reading the location.
SERVICE_FOR_LOCATION = 0x8
WHY_WHILE_IN_USE = "NSLocationWhenInUseUsageDescription"


def on_android(dump: Callable[..., str]) -> Iterator[str]:
    """What is wrong. `dump` runs `aapt2 dump` on the built app and gives what it prints."""
    asked = set()
    for names, says in elements(dump("xmltree", "--file", "AndroidManifest.xml")):
        # Also the one for some versions of Android only, `uses-permission-sdk-23`.
        if names[-1].startswith("uses-permission"):
            asked.add(says.get("name", ""))
        types = int(says.get("foregroundServiceType", "0"), 0)
        if names[-1] == "service" and types & SERVICE_FOR_LOCATION:
            yield f"the service {says.get('name')} goes on reading the location"
    for permission in sorted(asked - WHILE_IN_USE):
        if "LOCATION" in permission:
            yield f"asks for {permission}"
    for permission in sorted(WHILE_IN_USE - asked):
        yield f"does not ask for {permission}"


def on_iphone(info: Mapping[str, object]) -> Iterator[str]:
    """What is wrong with the `Info.plist` of the built app."""
    said = {key for key in info if key.startswith("NSLocation")}
    for key in sorted(said - {WHY_WHILE_IN_USE}):
        yield f"asks for more than it needs: {key}"
    if WHY_WHILE_IN_USE not in said:
        yield "does not say why it asks for the location"
    modes = info.get("UIBackgroundModes", [])
    if isinstance(modes, list) and "location" in modes:
        yield "goes on reading the location in the background"
