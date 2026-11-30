#!/usr/bin/env python3
"""Build the versioned equipment reference dataset."""

import json
from pathlib import Path

from equipment_data import ARMORS, ARMOR_RULES, WEAPON_PROPERTIES, WEAPONS

ROOT = Path(__file__).parent.parent
OUTPUT = ROOT / "web/data/equipment.json"
DATASET_VERSION = 3


def main():
    dataset = {
        "__v": DATASET_VERSION,
        "sources": [
            {
                "id": "d_d_5th_manuale_del_giocatore",
                "label": "Manuale del Giocatore",
            }
        ],
        "armor_rules": ARMOR_RULES,
        "armors": ARMORS,
        "weapon_properties": WEAPON_PROPERTIES,
        "weapons": WEAPONS,
    }
    OUTPUT.write_text(
        json.dumps(dataset, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUTPUT.relative_to(ROOT)} (v{DATASET_VERSION})")


if __name__ == "__main__":
    main()
