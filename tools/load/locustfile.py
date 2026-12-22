"""The smoke load: 50 phones send batches of 20 households, and the rate rises step by step.

``tools/load/smoke`` starts it, with a server, and with phones that are signed in in the file that
LOAD_PHONES names.
"""

import os
import sys
import time
from pathlib import Path
from queue import Queue
from threading import Thread

from locust import FastHttpUser, events, task
from locust.env import Environment

from tools.load.phone import SignedInPhone, body_of
from tools.load.steps import BATCH, HIGHER, REQUIRED, Result, Step, fault_of, report

# Long enough for every phone to make its first batch.
_BEFORE_A_STEP = 2.0
_OK = 200

_signed_in = Path(os.environ["LOAD_PHONES"]).read_text("utf-8").splitlines()
_batches: Queue[tuple[Step, float]] = Queue()


class SyntheticPhone(FastHttpUser):
    """Takes the next batch, makes its households, and sends them when the batch is due."""

    network_timeout = 30.0
    connection_timeout = 30.0

    def on_start(self) -> None:
        self.phone = SignedInPhone(_signed_in.pop(), seed=len(_signed_in))

    @task
    def send(self) -> None:
        step, due = _batches.get()
        try:
            records = self.phone.next_records(BATCH)
            body = body_of(records)
            time.sleep(max(0.0, due - time.perf_counter()))
            with self.client.post(
                "/v1/sync/batch",
                data=body,
                headers=self.phone.headers,
                name=step.name,
                catch_response=True,
            ) as answer:
                answer.request_meta["response_time"] = (time.perf_counter() - due) * 1000
                if answer.status_code != _OK:
                    answer.failure(f"status {answer.status_code}")
                elif fault := fault_of(records, answer.json()):
                    answer.failure(fault)
        finally:
            _batches.task_done()


def _all_steps(environment: Environment) -> None:
    """One step after another, until one does not hold."""
    results = [_one_step(environment, REQUIRED)]
    for step in HIGHER:
        if results[-1].held:
            results.append(_one_step(environment, step))
    sys.stdout.write(report(results))
    environment.process_exit_code = 0 if results[0].held else 1
    if environment.runner:
        environment.runner.quit()


def _one_step(environment: Environment, step: Step) -> Result:
    begun = time.perf_counter() + _BEFORE_A_STEP
    for due in step.due():
        _batches.put((step, begun + due))
    _batches.join()
    numbers = environment.stats.get(step.name, "POST")
    return Result(
        step,
        answers=numbers.num_requests,
        errors=numbers.num_failures,
        median_ms=numbers.median_response_time,
        p95_ms=numbers.get_response_time_percentile(0.95),
        slowest_ms=numbers.max_response_time,
        seconds=time.perf_counter() - begun,
    )


def _begin(environment: Environment, **_given: object) -> None:
    # Beside the phones and not as one of them: a user of Locust cannot end the run it is part of.
    Thread(target=_all_steps, args=[environment]).start()


events.test_start.add_listener(_begin)
