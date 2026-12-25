"""Which versions of the form and of the places there are. The phone fetches what it lacks."""

from pydantic import BaseModel, Field

from app.core.areas import list_version
from app.modules.forms.versions import newest_change
from app.modules.sync.checkin.part import CheckIn, Part


class PlacesVersion(BaseModel):
    list_id: str
    version: int


class ReferenceVersions(BaseModel):
    """A phone fetches the form when the marker is not its own, and the places when the version is
    higher than its own: a restored server can name a lower one until its list is loaded again.
    """

    forms_marker: int = Field(
        description="As `marker` in GET /v1/reference/forms, and the phone's own when nothing is "
        "new for this member. Who enters or leaves the test group fetches too"
    )
    places: PlacesVersion = Field(description="As in GET /v1/reference/places")


class Reference(BaseModel):
    form_test_group: bool | None = Field(
        default=None,
        description="Whether this member tries out versions before they are published",
    )
    reference: ReferenceVersions | None = None


def _settle(check_in: CheckIn) -> Reference:
    forms = newest_change(check_in.db, check_in.uploader.member_id, check_in.report.markers.forms)
    places = list_version(check_in.db)
    return Reference(
        form_test_group=forms.in_group,
        reference=ReferenceVersions(
            forms_marker=forms.marker,
            places=PlacesVersion(list_id=places.list_id, version=places.version),
        ),
    )


PART = Part(Reference, _settle)
