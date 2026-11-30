#!/usr/bin/env python3
"""
validate_dataset.py
Validates the structural integrity of web/data JSON datasets.
Returns non-zero exit code on any issue.
"""

import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "web", "data")

ERRORS = []


def err(msg):
    ERRORS.append(msg)
    print(f"  FAIL: {msg}", file=sys.stderr)


def load_json(name):
    path = os.path.join(DATA_DIR, name)
    if not os.path.exists(path):
        err(f"{name}: file not found")
        return None
    with open(path, encoding="utf-8") as f:
        try:
            return json.load(f)
        except json.JSONDecodeError as e:
            err(f"{name}: invalid JSON — {e}")
            return None


# ── spells.json ──────────────────────────────────────────────────────────────

def validate_spells(data):
    if not isinstance(data, list):
        err("spells.json: expected array")
        return

    expected = {"name", "name_en", "classes", "level", "school", "ritual",
                "level_text", "casting_time", "range", "components", "duration",
                "description", "source", "page", "complete", "tags", "target"}

    for i, s in enumerate(data):
        if not isinstance(s, dict):
            err(f"spells[{i}]: not an object"); continue

        name = s.get("name")
        if not isinstance(name, str) or not name.strip():
            err(f"spells[{i}]: missing/empty name"); continue

        level = s.get("level")
        if level is None:
            err(f"spells[{i}] ({name}): level is null")
        elif not isinstance(level, int) or level < 0 or level > 9:
            err(f"spells[{i}] ({name}): level={level!r} out of range [0-9]")

        if not isinstance(s.get("classes"), list):
            err(f"spells[{i}] ({name}): classes is not a list")

        for field in expected:
            if field not in s:
                err(f"spells[{i}] ({name}): missing field '{field}'")


# ── dnd5e.json ──────────────────────────────────────────────────────────────

def validate_dnd5e(data):
    if not isinstance(data, dict):
        err("dnd5e.json: expected object"); return

    for section in ("manuals", "skills", "classes", "backgrounds", "races",
                    "feats", "spell_slots", "tasha_expanded"):
        if section not in data:
            err(f"dnd5e.json: missing '{section}'")

    # tasha_expanded — no spurious underscore-prefixed keys
    tasha = data.get("tasha_expanded", {})
    if isinstance(tasha, dict):
        for key in tasha:
            if key.startswith("_"):
                err(f"dnd5e.json tasha_expanded: spurious key '{key}'")

    # spell_slots — validate structure
    slots = data.get("spell_slots", {})
    for caster_type, arr in slots.items() if isinstance(slots, dict) else []:
        if not isinstance(arr, list):
            err(f"dnd5e.json spell_slots.{caster_type}: expected array")

    # classes — check each has required fields
    for cls in data.get("classes", []):
        if not cls.get("value"):
            err(f"dnd5e.json class missing 'value': {cls.get('label', '?')}")
        if not isinstance(cls.get("asi_levels"), list):
            err(f"dnd5e.json class {cls.get('value', '?')}: asi_levels not a list")
        if not isinstance(cls.get("save_profs"), list):
            err(f"dnd5e.json class {cls.get('value', '?')}: save_profs not a list")


# ── features.json ────────────────────────────────────────────────────────────

def validate_features(data):
    if not isinstance(data, dict):
        err("features.json: expected object"); return

    sections = {
        "class_features": dict,
        "subclass_features": dict,
        "race_features": dict,
        "background_features": dict,
    }
    for key, expected_type in sections.items():
        val = data.get(key)
        if val is None:
            err(f"features.json: missing '{key}'")
        elif not isinstance(val, expected_type):
            err(f"features.json.{key}: expected {expected_type.__name__}, "
                f"got {type(val).__name__}")

    # spot-check: each feature entry has name, level, desc
    for section_name in sections:
        section = data.get(section_name, {})
        if not isinstance(section, dict):
            continue
        for entity_key, features in section.items():
            if not isinstance(features, list):
                err(f"features.json.{section_name}.{entity_key}: not a list")
                continue
            for i, feat in enumerate(features):
                if not isinstance(feat, dict):
                    err(f"features.json.{section_name}.{entity_key}[{i}]: "
                        f"not an object"); continue
                if not feat.get("name"):
                    err(f"features.json.{section_name}.{entity_key}[{i}]: "
                        f"missing name")
                if "level" not in feat:
                    err(f"features.json.{section_name}.{entity_key}[{i}]: "
                        f"missing level")
                if not feat.get("desc"):
                    err(f"features.json.{section_name}.{entity_key}[{i}]: "
                        f"missing desc")

    aliases = data.get("aliases", {})
    if not isinstance(aliases, dict):
        err("features.json.aliases: expected object")
        return
    for section_name, section_aliases in aliases.items():
        if section_name not in ("race_features", "background_features"):
            err(f"features.json.aliases: unsupported section {section_name!r}")
            continue
        if not isinstance(section_aliases, dict):
            err(f"features.json.aliases.{section_name}: expected object")
            continue
        targets = data.get(section_name, {})
        for canonical_name, feature_key in section_aliases.items():
            if not isinstance(canonical_name, str) or not canonical_name.strip():
                err(f"features.json.aliases.{section_name}: empty canonical name")
            if not isinstance(feature_key, str) or feature_key not in targets:
                err(
                    f"features.json.aliases.{section_name}.{canonical_name}: "
                    f"unknown feature key {feature_key!r}"
                )


# ── equipment.json ────────────────────────────────────────────────────────────

def validate_equipment(data):
    if not isinstance(data, dict):
        err("equipment.json: expected object")
        return

    sources = data.get("sources")
    if not isinstance(sources, list):
        err("equipment.json.sources: expected array")
        sources = []
    source_ids = {
        source.get("id")
        for source in sources
        if isinstance(source, dict) and isinstance(source.get("id"), str)
    }
    if not source_ids:
        err("equipment.json.sources: no valid source identifiers")

    def check_citation(record, context):
        if record.get("source") not in source_ids:
            err(f"{context}: unknown or missing source")
        page = record.get("page")
        if not isinstance(page, int) or page < 1:
            err(f"{context}: page must be a positive integer")

    armor_rules = data.get("armor_rules")
    if not isinstance(armor_rules, list):
        err("equipment.json.armor_rules: expected array")
        armor_rules = []
    armor_rule_ids = set()
    for index, rule in enumerate(armor_rules):
        context = f"equipment.json.armor_rules[{index}]"
        if not isinstance(rule, dict):
            err(f"{context}: expected object")
            continue
        rule_id = rule.get("id")
        if not isinstance(rule_id, str) or not rule_id.strip():
            err(f"{context}: missing id")
        elif rule_id in armor_rule_ids:
            err(f"{context}: duplicate id {rule_id!r}")
        else:
            armor_rule_ids.add(rule_id)
        if not rule.get("name") or not rule.get("description"):
            err(f"{context}: name and description are required")
        check_citation(rule, context)

    armors = data.get("armors")
    if not isinstance(armors, list):
        err("equipment.json.armors: expected array")
        armors = []
    armor_categories = {"light", "medium", "heavy", "shield"}
    armor_ids = set()
    for index, armor in enumerate(armors):
        context = f"equipment.json.armors[{index}]"
        if not isinstance(armor, dict):
            err(f"{context}: expected object")
            continue
        armor_id = armor.get("id")
        if not isinstance(armor_id, str) or not armor_id.strip():
            err(f"{context}: missing id")
        elif armor_id in armor_ids:
            err(f"{context}: duplicate id {armor_id!r}")
        else:
            armor_ids.add(armor_id)
        if not armor.get("name"):
            err(f"{context}: missing name")
        category = armor.get("category")
        if category not in armor_categories:
            err(f"{context}: invalid category {category!r}")
        if category == "shield":
            if not isinstance(armor.get("ac_bonus"), int) or armor["ac_bonus"] <= 0:
                err(f"{context}: shield requires a positive ac_bonus")
        else:
            if not isinstance(armor.get("ac_base"), int) or armor["ac_base"] <= 0:
                err(f"{context}: armor requires a positive ac_base")
            if armor.get("dexterity_bonus") not in {"full", "max_2", "none"}:
                err(f"{context}: invalid dexterity_bonus")
            if not isinstance(armor.get("stealth_disadvantage"), bool):
                err(f"{context}: stealth_disadvantage must be boolean")
        if "strength_min" in armor:
            if not isinstance(armor["strength_min"], int) or armor["strength_min"] <= 0:
                err(f"{context}: strength_min must be a positive integer")
        properties = armor.get("properties")
        if not isinstance(properties, list):
            err(f"{context}: properties must be an array")
        else:
            for rule_id in properties:
                if rule_id not in armor_rule_ids:
                    err(f"{context}: unknown armor rule {rule_id!r}")
        check_citation(armor, context)

    properties = data.get("weapon_properties")
    if not isinstance(properties, list):
        err("equipment.json.weapon_properties: expected array")
        properties = []
    property_ids = set()
    for index, prop in enumerate(properties):
        context = f"equipment.json.weapon_properties[{index}]"
        if not isinstance(prop, dict):
            err(f"{context}: expected object")
            continue
        prop_id = prop.get("id")
        if not isinstance(prop_id, str) or not prop_id.strip():
            err(f"{context}: missing id")
        elif prop_id in property_ids:
            err(f"{context}: duplicate id {prop_id!r}")
        else:
            property_ids.add(prop_id)
        if not prop.get("name") or not prop.get("description"):
            err(f"{context}: name and description are required")
        check_citation(prop, context)

    valid_categories = {
        "simple_melee", "simple_ranged", "martial_melee", "martial_ranged",
    }
    weapons = data.get("weapons")
    if not isinstance(weapons, list):
        err("equipment.json.weapons: expected array")
        weapons = []
    weapon_ids = set()
    for index, weapon in enumerate(weapons):
        context = f"equipment.json.weapons[{index}]"
        if not isinstance(weapon, dict):
            err(f"{context}: expected object")
            continue
        weapon_id = weapon.get("id")
        if not isinstance(weapon_id, str) or not weapon_id.strip():
            err(f"{context}: missing id")
        elif weapon_id in weapon_ids:
            err(f"{context}: duplicate id {weapon_id!r}")
        else:
            weapon_ids.add(weapon_id)
        if not weapon.get("name"):
            err(f"{context}: missing name")
        if weapon.get("category") not in valid_categories:
            err(f"{context}: invalid category {weapon.get('category')!r}")
        weapon_properties = weapon.get("properties")
        if not isinstance(weapon_properties, list):
            err(f"{context}: properties must be an array")
        else:
            for prop_id in weapon_properties:
                if prop_id not in property_ids:
                    err(f"{context}: unknown property {prop_id!r}")
        check_citation(weapon, context)

        range_data = weapon.get("range_m")
        if range_data is not None:
            if (
                not isinstance(range_data, dict)
                or not isinstance(range_data.get("normal"), (int, float))
                or not isinstance(range_data.get("long"), (int, float))
                or range_data.get("normal", 0) <= 0
                or range_data.get("long", 0) < range_data.get("normal", 0)
            ):
                err(f"{context}: invalid range_m")
        if (
            isinstance(weapon_properties, list)
            and "versatile" in weapon_properties
            and not weapon.get("versatile_damage")
        ):
            err(f"{context}: versatile_damage is required for versatile weapons")
        damage_dice = weapon.get("damage_dice")
        damage_type = weapon.get("damage_type")
        if weapon_id == "rete":
            if damage_dice is not None or damage_type is not None:
                err(f"{context}: a net should not deal weapon damage")
        else:
            if (
                not isinstance(damage_dice, str)
                or not re.fullmatch(r"(?:[1-9]\d*)?d(?:[1-9]\d*)|[1-9]\d*", damage_dice)
            ):
                err(f"{context}: invalid or missing damage_dice")
            if damage_type not in {"taglienti", "contundenti", "perforanti"}:
                err(f"{context}: invalid or missing damage_type")
        special_rules = weapon.get("special_rules")
        if special_rules is not None:
            if not isinstance(special_rules, dict) or not special_rules.get("description"):
                err(f"{context}: special_rules needs a description")
            else:
                check_citation(special_rules, f"{context}.special_rules")


def validate_weapon_proficiencies(dnd5e, equipment):
    if not isinstance(dnd5e, dict) or not isinstance(equipment, dict):
        return
    weapon_ids = {
        weapon.get("id")
        for weapon in equipment.get("weapons", [])
        if isinstance(weapon, dict) and isinstance(weapon.get("id"), str)
    }
    valid_categories = {"simple", "martial"}
    for section_name in ("classes", "races"):
        entries = dnd5e.get(section_name, [])
        if not isinstance(entries, list):
            continue
        for entry in entries:
            if not isinstance(entry, dict):
                continue
            entry_name = entry.get("value", entry.get("name", "?"))
            profile_fields = ["weapon_proficiencies"]
            if section_name == "classes":
                profile_fields.append("multiclass_weapon_proficiencies")
            for profile_field in profile_fields:
                proficiencies = entry.get(profile_field)
                if proficiencies is None:
                    if section_name == "classes":
                        err(f"dnd5e.json.{section_name}.{entry_name}: "
                            f"missing {profile_field}")
                    continue
                context = f"dnd5e.json.{section_name}.{entry_name}.{profile_field}"
                if not isinstance(proficiencies, dict):
                    err(f"{context}: expected object")
                    continue
                categories = proficiencies.get("categories")
                weapons = proficiencies.get("weapons")
                if not isinstance(categories, list) or any(
                    category not in valid_categories for category in categories
                ):
                    err(f"{context}.categories: invalid list")
                if not isinstance(weapons, list):
                    err(f"{context}.weapons: expected array")
                    continue
                for weapon_id in weapons:
                    if not isinstance(weapon_id, str) or weapon_id not in weapon_ids:
                        err(f"{context}: unknown weapon {weapon_id!r}")


# ── main ─────────────────────────────────────────────────────────────────────

def main():
    datasets = [
        ("spells.json", validate_spells),
        ("dnd5e.json", validate_dnd5e),
        ("features.json", validate_features),
        ("equipment.json", validate_equipment),
    ]

    loaded_datasets = {}
    for fname, validator in datasets:
        print(f"Validating {fname}...")
        data = load_json(fname)
        if data is not None:
            loaded_datasets[fname] = data
            validator(data)

    validate_weapon_proficiencies(
        loaded_datasets.get("dnd5e.json"),
        loaded_datasets.get("equipment.json"),
    )

    if ERRORS:
        print(f"\n{len(ERRORS)} error(s) found.", file=sys.stderr)
        sys.exit(1)
    print("All datasets OK.")


if __name__ == "__main__":
    main()
