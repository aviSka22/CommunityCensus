"""``sync.publish_marker``: tell the phones up to where the ledger is in the off-site copy."""

from app.core.config import Settings
from app.core.files import FileStoreError
from app.modules.sync.markers import NoMarkerError, publish_newest
from app.modules.sync.receipts import ReceiptSigner
from app.worker.registry import Handler, JobError, JobRun


def handler(settings: Settings) -> Handler:
    signer = ReceiptSigner(settings.receipt_signing_key)

    def run(job: JobRun) -> None:
        try:
            publish_newest(job.engine, settings, signer)
        except NoMarkerError as error:
            raise JobError(error.code) from None
        except FileStoreError:
            raise JobError("store_error") from None

    return run
