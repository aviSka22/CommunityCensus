"""One test for each rule of a form file, and the committed files."""

import json

import pytest

from app.modules.forms.models import Form, Words
from app.modules.forms.validate import (
    LONGEST_FILE,
    RULES,
    CheckedForm,
    RefusedFormError,
    check_file,
)
from tests.forms.samples import (
    FOLDER,
    VERSION_1,
    VERSION_2,
    Change,
    Content,
    added,
    changed,
    form_of,
    next_after,
    option,
    question,
)

ONE, TWO = form_of(VERSION_1), form_of(VERSION_2)
NOTICES = {1: ONE.consent.text}


def check(file: bytes, before: Form | None = ONE) -> CheckedForm:
    return check_file(file, before, NOTICES)


def broken_rules(file: bytes, before: Form | None = ONE) -> list[str]:
    try:
        check(file, before)
    except RefusedFormError as refused:
        return [finding.code for finding in refused.findings]
    return []


def drop(form: Content, code: str) -> None:
    form["questions"].remove(question(form, code))


def make(which: str, **parts: object) -> Change:
    """Give a question other parts. ``None`` takes a part away."""

    def change(form: Content) -> None:
        asked = question(form, which)
        for name, value in parts.items():
            if value is None:
                del asked[name]
            else:
                asked[name] = value

    return change


def condition(named: str, when: str, chosen: str) -> Content:
    return {"question": named, "when": when, "option": chosen}


def move_to_the_end(form: Content, code: str) -> None:
    asked = question(form, code)
    form["questions"].remove(asked)
    form["questions"].append(asked)


def each_option(form: Content, asked: str, **parts: object) -> None:
    for one in question(form, asked)["options"]:
        one.update(parts)


# What is wrong whatever the version before was. Each is a change of the second version.
BY_ITSELF: list[tuple[str, Change]] = [
    ("wrong_format", lambda form: form.update(format=2)),
    ("wrong_format", lambda form: form.update(format=True)),
    ("wrong_format", lambda form: form.pop("format")),
    ("unknown_field", lambda form: question(form, "q001").update(hint="…")),
    ("unknown_field", lambda form: form.update(locations=[])),
    ("bad_shape", lambda form: question(form, "q001").pop("mandatory")),
    ("bad_shape", lambda form: form.update(version_no="2")),
    ("bad_shape", make("q003", type="place")),
    ("bad_shape", lambda form: question(form, "q001").update(condition=None)),
    ("bad_shape", lambda form: option(form, "q002", "light").update(retired=False)),
    ("bad_shape", lambda form: form["consent"].pop("text")),
    ("bad_code", lambda form: option(form, "q002", "light").update(code="Light")),
    ("code_twice", lambda form: form["questions"].append(question(form, "q003"))),
    ("code_twice", lambda form: question(form, "q002")["options"].append(
        option(form, "q002", "light"))),
    ("code_twice", lambda form: form["lists"]["sub_community"].append(
        option(form, "sub_community", "sc02"))),
    ("label_missing", lambda form: question(form, "q001")["label"].pop("kn")),
    ("label_missing", lambda form: question(form, "q001")["label"].pop("en")),
    ("label_missing", lambda form: option(form, "q002", "light").pop("kn")),
    ("label_missing", lambda form: option(form, "sub_community", "sc02").update(en=" ")),
    ("label_missing", lambda form: option(form, "sub_community", "sc02").update(en="\ufeff ")),
    ("no_kannada_letter", lambda form: question(form, "q001")["label"].update(kn="Electricity?")),
    ("options_missing", make("q002", options=None)),
    ("options_missing", make("q002", options=[])),
    ("options_not_allowed", make("q001", options=[{"code": "yes", "kn": "ಹೌದು", "en": "Yes"}])),
    ("no_option_in_use", lambda form: each_option(form, "q002", retired=True)),
    ("wrong_other_text", lambda form: option(form, "sub_community", "sc02").update(
        other_text=True)),
    ("wrong_other_text", lambda form: option(form, "sub_community", "other").pop("other_text")),
    ("step_not_allowed", make("q003", step="household")),
    ("step_not_allowed", make("q002", step="members")),
    ("steps_out_of_order", lambda form: move_to_the_end(form, "consent_contact")),
    ("ask_age_not_allowed", make("q003", ask_age={"min": 18})),
    ("ask_age_not_allowed", make("head_name", ask_age={"min": 18})),
    ("bad_ages", make("marital_status", ask_age={"min": 30, "max": 20})),
    ("bad_ages", make("marital_status", ask_age={})),
    ("type_not_allowed", make("q003", type="name")),
    ("two_conditions", make("q003", condition=[condition("work", "has", "other")] * 2)),
    ("condition_unknown_question", make("q003", condition=condition("q009", "has", "yes"))),
    ("condition_wrong_scope", make("q001", condition=condition("gender", "has", "male"))),
    ("condition_on_later_question", make("q001", condition=condition("q002", "has", "light"))),
    ("condition_on_later_question", make("q002", condition=condition("q002", "has", "light"))),
    # Mandatory questions are asked first, wherever they stand in the file.
    ("condition_on_later_question", make("q002", mandatory=True)),
    # This household question comes after the people.
    ("condition_on_later_question", make("q003", condition=condition("respondent", "has", "x"))),
    ("condition_not_a_choice", make("q003", condition=condition("birth", "has", "yes"))),
    ("condition_unknown_option", make("q003", condition=condition("work", "has", "teacher"))),
    ("condition_unknown_option", make("q003", condition=condition("q001", "has", "maybe"))),
]  # fmt: skip

# What a next version may not do to the one before it.
AGAINST_THE_LAST: list[tuple[str, Change]] = [
    ("wrong_version_no", lambda form: form.update(version_no=3)),
    ("wrong_version_no", lambda form: form.update(version_no=1)),
    ("wrong_based_on", lambda form: form.update(based_on=2)),
    ("wrong_based_on", lambda form: form.update(based_on=None)),
    ("question_removed", lambda form: drop(form, "own_mobile")),
    ("scope_changed", make("respondent", scope="member", step=None)),
    ("type_changed", make("own_mobile", type="short_text")),
    ("type_changed", make("work", type="multi_choice")),
    ("core_changed", make("own_mobile", core=False)),
    ("core_question_added", lambda form: form["questions"].append(
        {**added(1), "code": "religion", "core": True})),
    ("wrong_added_code", make("q003", code="q004")),
    ("wrong_added_code", make("q003", code="which_work")),
    ("option_removed", lambda form: question(form, "ration_card")["options"].pop()),
    ("option_removed", lambda form: form["lists"]["sub_community"].pop(3)),
    ("placeholder_again", lambda form: option(form, "ration_card", "apl").update(
        placeholder=True)),
    ("notice_text_changed", lambda form: form["consent"]["text"].update(en="We ask you.")),
    ("notice_text_changed", lambda form: form["consent"]["text"].update(kn="ಕೇಳುತ್ತೇವೆ.")),
    ("wrong_notice_version", lambda form: form["consent"].update(notice_version=3)),
    ("wrong_consent_question", lambda form: form["consent"].update(
        contact_question="consent_count")),
    ("wrong_other_text", lambda form: (
        option(form, "sub_community", "other").pop("other_text"),
        option(form, "sub_community", "sc02").update(other_text=True))),
]  # fmt: skip


@pytest.mark.parametrize(("rule", "change"), [*BY_ITSELF, *AGAINST_THE_LAST])
def test_each_fault_is_refused_under_its_own_name(rule: str, change: Change) -> None:
    assert broken_rules(changed(VERSION_2, change)) == [rule]


def test_a_retired_option_is_never_used_again() -> None:
    again = next_after(VERSION_2, lambda form: option(form, "house_type", "kutcha").pop("retired"))
    assert broken_rules(again, TWO) == ["retired_option_used_again"]


@pytest.mark.parametrize(
    ("rule", "change"),
    [
        ("question_removed", lambda form: drop(form, "q003")),
        ("scope_changed", make("q002", scope="member")),
        ("type_changed", make("q003", type="number")),
        ("option_removed", lambda form: question(form, "q002")["options"].pop()),
    ],
)
def test_an_added_question_is_kept_like_a_core_question(rule: str, change: Change) -> None:
    """Answers were collected under its code too, and mean what it asked then."""
    assert broken_rules(next_after(VERSION_2, change), TWO) == [rule]


def test_a_consent_question_is_a_yes_or_no_of_the_first_step() -> None:
    wrong = changed(VERSION_1, lambda form: form["consent"].update(count_question="q001"))
    assert broken_rules(wrong, None) == ["wrong_consent_question"]


@pytest.mark.parametrize(
    ("rule", "file"),
    [
        ("not_utf8", VERSION_2.replace(b"Own house", b"Own h\xffuse")),
        ("not_utf8", b"\xef\xbb\xbf" + VERSION_2),
        ("not_json", VERSION_2[:-3]),
        ("not_json", b""),
        ("not_json", VERSION_2.replace(b'"version_no": 2', b'"version_no": NaN')),
        ("not_json", b"[" * 100_000),
        ("wrong_format", b"[]"),
        ("key_twice", VERSION_2.replace(b'"format": 1,', b'"format": 1, "format": 1,')),
        ("two_conditions", VERSION_2.replace(
            b'"condition": {"question": "work"',
            b'"condition": {"question": "gender", "when": "has", "option": "male"},'
            b' "condition": {"question": "work"')),
        ("too_large", VERSION_2.ljust(LONGEST_FILE)),
    ],
)  # fmt: skip
def test_a_file_that_is_no_form_is_refused(rule: str, file: bytes) -> None:
    assert file != VERSION_2
    assert broken_rules(file) == [rule]


def test_the_longest_file_is_taken() -> None:
    assert broken_rules(VERSION_2.ljust(LONGEST_FILE - 1)) == []


def test_every_rule_has_its_test() -> None:
    """Those of the files above, and the ones that need a version of their own."""
    here = {rule for rule, _ in [*BY_ITSELF, *AGAINST_THE_LAST]}
    here |= {"too_large", "not_utf8", "not_json", "key_twice", "retired_option_used_again"}
    assert here == set(RULES)


def test_everything_that_is_wrong_is_said_at_once_and_where() -> None:
    wrong = changed(
        VERSION_2,
        make("own_mobile", type="short_text"),
        lambda form: question(form, "ration_card")["options"].pop(1),
    )
    with pytest.raises(RefusedFormError) as refused:
        check(wrong)
    assert str(refused.value).splitlines() == [
        f"option_removed: ration_card.options.bpl: {RULES['option_removed']}",
        f"type_changed: own_mobile: {RULES['type_changed']}",
    ]


def test_the_place_of_a_fault_is_said_in_codes() -> None:
    wrong = changed(VERSION_2, lambda form: option(form, "ration_card", "bpl").pop("kn"))
    with pytest.raises(RefusedFormError, match=r"^label_missing: questions.ration_card.options"):
        check(wrong)


def test_the_next_version_may_do_this() -> None:
    found = check(VERSION_2)
    assert (found.form.version_no, found.changes_core, found.warnings) == (2, True, ())
    assert found.text.encode("utf-8") == VERSION_2


def test_a_condition_may_name_any_earlier_question_with_options() -> None:
    allowed: list[tuple[str, Content]] = [
        ("q001", condition("sub_community", "has_not", "sc01")),
        ("q001", condition("consent_contact", "has", "no")),
        ("q003", condition("ration_card", "has", "bpl")),
        ("q003", condition("house_type", "has", "kutcha")),
        # An optional question may depend on a mandatory one that stands after it in the file.
        ("q002", condition("q001", "has_not", "yes")),
    ]
    for code, asked_when in allowed:
        assert broken_rules(changed(VERSION_2, make(code, condition=asked_when))) == []


def test_only_added_questions_do_not_change_the_core() -> None:
    more = next_after(VERSION_2, lambda form: form["questions"].append(added(4)))
    assert not check(more, TWO).changes_core
    changes: list[Change] = [
        make("head_name", mandatory=False),
        lambda form: move_to_the_end(form, "relation"),
        lambda form: option(form, "ration_card", "apl").update(retired=True),
        lambda form: option(form, "sub_community", "sc02").update(en="Example two"),
        lambda form: form["consent"].update(
            notice_version=2, text={"kn": "ಕೇಳುತ್ತೇವೆ.", "en": "We ask you."}
        ),
    ]
    for change in changes:
        assert check(next_after(VERSION_2, change), TWO).changes_core


def test_more_than_eight_added_questions_and_a_changed_wording_are_only_told() -> None:
    def add_up_to(count: int) -> Change:
        return lambda form: form["questions"].extend(added(n) for n in range(4, count + 1))

    assert check(next_after(VERSION_2, add_up_to(8)), TWO).warnings == ()
    nine = check(next_after(VERSION_2, add_up_to(9)), TWO)
    assert [warning.code for warning in nine.warnings] == ["many_added_questions"]

    def reword(form: Content) -> None:
        for one in (
            question(form, "own_mobile")["label"],
            option(form, "ration_card", "apl"),
            option(form, "sub_community", "sc01"),
            option(form, "sub_community", "sc02"),
        ):
            one["en"] += "!"

    told = check(next_after(VERSION_2, reword), TWO).warnings
    assert [str(warning).split(": ")[:2] for warning in told] == [
        ["label_changed", "ration_card.options.apl"],
        ["label_changed", "own_mobile"],
        ["label_changed", "lists.sub_community.sc01"],
    ]


def test_every_committed_file_may_follow_the_one_before_it() -> None:
    paths = sorted(FOLDER.glob("form-v*.json"))
    before: Form | None = None
    notices: dict[int, Words] = {}
    for number, path in enumerate(paths, start=1):
        form = check_file(path.read_bytes(), before, notices).form
        assert path.name == f"form-v{number:04}.json"
        assert form.version_no == number
        before = form
        notices[form.consent.notice_version] = form.consent.text
    assert before is not None


def test_version_1_is_the_form_of_the_plan() -> None:
    """The codes are those that both sides have used since S06."""
    codes: list[Content] = json.loads((FOLDER / "core-codes-v1.json").read_text("utf-8"))[
        "questions"
    ]
    names = [name.code for name in ONE.lists.sub_community]
    assert [
        {
            "code": asked.code,
            "scope": asked.scope,
            "type": asked.type,
            "options": names
            if asked.type == "sub_community"
            else [one.code for one in asked.options or ()],
            "asked_with": asked.condition
            and {"question": asked.condition.question, "option": asked.condition.option},
        }
        for asked in ONE.questions
    ] == [
        {
            "code": code["code"],
            "scope": code["scope"],
            "type": code["type"],
            "options": code.get("options", []),
            "asked_with": code.get("asked_with"),
        }
        for code in codes
    ]
    assert ONE.added == []
    made_up = [name.code for name in ONE.lists.sub_community if name.placeholder]
    assert made_up == [f"sc{number:02}" for number in range(1, 27)]
    assert [name.code for name in ONE.lists.sub_community if not name.placeholder] == ["other"]
    assert {
        code["code"]
        for code in codes
        if code.get("placeholder") and code["code"] != "sub_community"
    } == {
        asked.code for asked in ONE.questions if any(one.placeholder for one in asked.options or ())
    }
    assert (ONE.consent.notice_version, len(ONE.consent.text.en.splitlines())) == (1, 6)
    assert len(ONE.consent.text.kn.splitlines()) == 6


def parts_of(schema: Content) -> dict[str, tuple[set[str], set[str]]]:
    """The names in each kind of object, and those that must be there."""

    def fields(of: Content) -> tuple[set[str], set[str]]:
        return set(of["properties"]), set(of.get("required", ()))

    return {name: fields(part) for name, part in schema["$defs"].items() if "properties" in part}


def test_the_schema_and_the_server_mean_the_same_format() -> None:
    schema: Content = json.loads((FOLDER / "format-1.schema.json").read_text("utf-8"))
    built: Content = Form.model_json_schema()
    ours, theirs = parts_of(built), parts_of(schema)
    for name, in_schema in (
        ("Question", "question"), ("Option", "option"), ("Name", "name"),
        ("Condition", "condition"), ("Ages", "ages"),
    ):  # fmt: skip
        assert ours[name] == theirs[in_schema], name
    consent = schema["properties"]["consent"]
    assert ours["Consent"] == (set(consent["properties"]), set(consent["required"]))
    assert (set(built["properties"]), set(built["required"])) == (
        set(schema["properties"]),
        set(schema["required"]),
    )

    def values(part: Content) -> set[str]:
        if "$ref" in part:
            part = built["$defs"][part["$ref"].rsplit("/", 1)[1]]
        for choice in part.get("anyOf", ()):
            if choice.get("type") != "null":
                return values(choice)
        return set(part["enum"])

    ours_of = built["$defs"]["Question"]["properties"]
    theirs_of = schema["$defs"]["question"]["properties"]
    for name in ("scope", "step", "type"):
        assert values(ours_of[name]) == set(theirs_of[name]["enum"]), name
    when = built["$defs"]["Condition"]["properties"]["when"]
    assert values(when) == set(schema["$defs"]["condition"]["properties"]["when"]["enum"])
