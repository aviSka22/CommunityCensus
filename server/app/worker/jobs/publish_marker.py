"""``sync.publish_marker``: tell the phones up to where the ledger is in the off-site copy.

While the markers are paused there is nothing to tell. Then the job sees to it that a restore cannot
make the server forget why.
"""

from app.core.config import Settings
from app.core.files import FileStoreError
from app.modules.sync.markers import NoMarkerError, publish_newest
from app.modules.sync.receipts import ReceiptSigner
from app.modules.sync.resend import keep_pause_outside
from app.worker.registry import Handler, JobError, JobRun


def handler(settings: Settings) -> Handler:
    signer = ReceiptSigner(settings.receipt_signing_key)

    def run(job: JobRun) -> None:
        try:
            publish_newest(job.engine, settings, signer)
            # A pause that this very run began makes it fail, and the next attempt comes here.
            keep_pause_outside(job.engine, settings)
        except NoMarkerError as error:
            raise JobError(error.code) from None
        except FileStoreError:
            raise JobError("store_error") from None

    return run
