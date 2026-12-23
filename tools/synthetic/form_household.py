"""One family's answers to every question of a form version, as a draft on the phone holds them.

Every question is answered, also one that a person's age or another answer hides: the form
engine has to leave those out of the record (S11).
"""

from typing import Any

from tools.synthetic.generator import households

_RELATIONS = {
    "male": ("son", "father", "brother", "son_in_law", "grandson", "not_related"),
    "female": ("spouse", "daughter", "mother", "sister", "daughter_in_law", "granddaughter"),
}
_THIS_YEAR = 2027


def _choices(form: dict[str, Any], question: dict[str, Any]) -> list[str]:
    if question["type"] == "yes_no":
        return ["yes", "no"]
    if question["type"] == "sub_community":
        return [option["code"] for option in form["lists"]["sub_community"]]
    return [option["code"] for option in question.get("options", [])]


def make_given(form: dict[str, Any], seed: int, size: int) -> dict[str, Any]:
    """The people of several made-up households, taken together as one family of this size."""
    made = list(households(seed, size))
    people = [member for household in made for member in household.members][:size]

    def answers(scope: str, number: int) -> dict[str, Any]:
        """Person ``number`` takes the choice of that number, so all choices come up."""
        person = people[number]
        by_type: dict[str, Any] = {
            "name": person.name_kn,
            "short_text": person.name_kn,
            "mobile": made[number].mobile,
            "member_ref": person.person_id,
            "number": number + 1,
            "date": f"20{number + 10}-01-31",
            "birth_or_age": {"birth_date": f"{_THIS_YEAR - 1 - person.age}-0{number % 9 + 1}-15"}
            if number % 2
            else {"age": person.age},
        }
        given = {}
        for question in form["questions"]:
            if question["scope"] == scope:
                offered = _choices(form, question)
                chosen = offered[number % len(offered)] if offered else by_type[question["type"]]
                several = question["type"] == "multi_choice"
                given[question["code"]] = [chosen] if several else chosen
        return given

    def of_person(number: int) -> dict[str, Any]:
        person = people[number]
        fitting = _RELATIONS[person.gender]
        relation = fitting[number % len(fitting)] if number else "head"
        known = {"relation": relation, "gender": person.gender, "lives_where": "here"}
        return {**answers("member", number), **known}

    persons = [{"id": people[one].person_id, "answers": of_person(one)} for one in range(size)]
    return {"answers": answers("household", 0), "persons": persons}
