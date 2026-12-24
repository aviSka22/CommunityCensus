"""The report itself: the server keeps the latest of each file, and no row for a contact (PA-32)."""

import json

from pydantic import BaseModel, Field
from sqlalchemy import text

from app.core.errors import ApiError, ErrorField
from app.modules.sync.checkin.part import CheckIn, Part

# Only a higher counter replaces a report, and nobody replaces that of another member.
_REPLACE = text("""
    INSERT INTO device_report
        (file_id, file_no, member_id, device_id, report_counter, received_at, counts, auth_mode,
         phone_time, app_version, app_build, platform, os_version, model, cipher_version,
         schema_version, byte_format, form_version_in_use, rooted, highest_receipt_epoch,
         highest_receipt_no, free_space_mb, declined, markers_in)
    VALUES
        (:file_id, :file_no, :member_id, :device_id, :report_counter, now(),
         CAST(:counts AS jsonb), :auth_mode, :phone_time, :app_version, :app_build, :platform,
         :os_version, :model, :cipher_version, :schema_version, :byte_format,
         :form_version_in_use, :rooted, :highest_receipt_epoch, :highest_receipt_no,
         :free_space_mb, CAST(:declined AS jsonb), CAST(:markers_in AS jsonb))
    ON CONFLICT (file_id, file_no) DO UPDATE SET
        device_id = excluded.device_id, report_counter = excluded.report_counter,
        received_at = excluded.received_at, counts = excluded.counts,
        auth_mode = excluded.auth_mode, phone_time = excluded.phone_time,
        app_version = excluded.app_version, app_build = excluded.app_build,
        platform = excluded.platform, os_version = excluded.os_version, model = excluded.model,
        cipher_version = excluded.cipher_version, schema_version = excluded.schema_version,
        byte_format = excluded.byte_format, form_version_in_use = excluded.form_version_in_use,
        rooted = excluded.rooted, highest_receipt_epoch = excluded.highest_receipt_epoch,
        highest_receipt_no = excluded.highest_receipt_no, free_space_mb = excluded.free_space_mb,
        declined = excluded.declined, markers_in = excluded.markers_in
    WHERE device_report.report_counter < excluded.report_counter
        AND device_report.member_id = excluded.member_id
    RETURNING report_counter
""")
_KEPT_COUNTER = text("""
    SELECT report_counter FROM device_report
    WHERE file_id = :file_id AND file_no = :file_no AND member_id = :member_id
""")
# A file that was set aside does not report by itself. What it said last stays, but for the number
# of its households that wait (PA-47).
_COUNT_KEPT_FILES = text("""
    INSERT INTO device_report
        (file_id, file_no, member_id, device_id, report_counter, received_at, counts)
    SELECT :file_id, kept.file_no, :member_id, :device_id, :report_counter, now(),
        jsonb_build_object('saved', kept.unsent)
    FROM unnest(CAST(:file_nos AS integer[]), CAST(:unsent AS integer[])) AS kept (file_no, unsent)
    ON CONFLICT (file_id, file_no) DO UPDATE SET
        report_counter = excluded.report_counter, received_at = excluded.received_at,
        counts = device_report.counts || excluded.counts
    WHERE device_report.report_counter < excluded.report_counter
        AND device_report.member_id = excluded.member_id
""")


class Reported(BaseModel):
    report_counter: int = Field(
        description="Of the report that the server keeps of this file: higher than the one sent, "
        "when a newer report came first"
    )


def _settle(check_in: CheckIn) -> Reported:
    report = check_in.report
    whose = {
        "file_id": report.file_id,
        "member_id": check_in.uploader.member_id,
        "device_id": check_in.uploader.device_id,
        "report_counter": report.report_counter,
    }
    highest = report.highest_receipt
    counter: int | None = check_in.db.execute(
        _REPLACE,
        report.model_dump(
            include={
                "app_version", "app_build", "platform", "os_version", "model", "schema_version",
                "byte_format", "form_version_in_use", "cipher_version", "rooted", "file_no",
                "free_space_mb", "phone_time",
            }
        )
        | whose
        | {
            "auth_mode": check_in.uploader.auth_mode,
            "counts": report.counts.model_dump_json(),
            "highest_receipt_epoch": None if highest is None else highest.epoch,
            "highest_receipt_no": None if highest is None else highest.ledger_no,
            "declined": json.dumps({str(one.village_id): one.count for one in report.declined}),
            "markers_in": report.markers.model_dump_json(),
        },
    ).scalar_one_or_none()  # fmt: skip
    if counter is None:
        counter = check_in.db.execute(
            _KEPT_COUNTER, whose | {"file_no": report.file_no}
        ).scalar_one_or_none()
        if counter is None:
            # It is there, and of another member. A file never changes hands.
            raise ApiError(
                "invalid_request", fields=[ErrorField(path="body.file_id", reason="not_yours")]
            )
    if report.kept_files:
        check_in.db.execute(
            _COUNT_KEPT_FILES,
            whose
            | {
                "file_nos": [kept.file_no for kept in report.kept_files],
                "unsent": [kept.unsent for kept in report.kept_files],
            },
        )
    return Reported(report_counter=counter)


PART = Part(Reported, _settle, on_credential=True)
