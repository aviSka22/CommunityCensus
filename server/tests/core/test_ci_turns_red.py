"""Fails on purpose, for one run: S01 asks for the proof that a failing test turns CI red."""


def test_a_failing_test_turns_the_run_red() -> None:
    assert False, "deliberate (S01, activity 17); the next commit takes this file away"  # noqa: B011, PT015
