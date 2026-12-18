"""NHB post-harvest guidance. Do not restart a harvest clock at retail."""
import json
from pathlib import Path

DATA = json.loads((Path(__file__).resolve().parents[1]/'database/reference/indian_food_data.json').read_text(encoding='utf8'))
ALIASES = {alias: key for key, names in DATA['aliases'].items() for alias in names}


def canonical(name):
    key = name.strip().casefold()
    return ALIASES.get(key, key)


def local_rule(name, category, storage, opened, condition, temp, humidity):
    rule = DATA['nhb'].get(name)
    if not rule or category.lower() != 'fruits' or opened:
        return None
    if 'temp' in rule:
        if storage.lower() == 'freezer' or temp is None or humidity is None:
            return None
        if not (10 <= temp <= 13 and 85 <= humidity <= 90):
            return None
    elif storage.lower() not in ('room temperature', 'pantry'):
        return None
    if 'condition' in rule and rule['condition'].lower() != condition:
        return None
    return rule
