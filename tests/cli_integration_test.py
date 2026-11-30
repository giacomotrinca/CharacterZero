#!/usr/bin/env python3
"""Black-box CRUD tests for the standalone cz CLI."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


class CliIntegrationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.executable = Path(sys.argv[1]).resolve()
        if not cls.executable.is_file():
            raise RuntimeError(f"CLI executable not found: {cls.executable}")

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory(prefix="characterzero-cli-")
        self.addCleanup(self.temp_dir.cleanup)
        self.root = Path(self.temp_dir.name)
        self.db_path = self.root / "characterzero.db"

    def run_cli(self, *args, succeeds=True):
        result = subprocess.run(
            [str(self.executable), "--db", str(self.db_path), *map(str, args)],
            capture_output=True,
            text=True,
            check=False,
        )
        if succeeds:
            self.assertEqual(result.returncode, 0, result.stderr)
        else:
            self.assertNotEqual(result.returncode, 0, result.stdout)
        return result

    def test_help_is_available_without_database(self):
        result = subprocess.run(
            [str(self.executable), "help"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("validate", result.stdout)
        self.assertIn("session start", result.stdout)

    def test_seeded_random_character_is_reproducible_and_persisted(self):
        first_preview = json.loads(
            self.run_cli("random", "--seed", "4242", "--level", "1", "--preview").stdout
        )
        second_preview = json.loads(
            self.run_cli("random", "--seed", "4242", "--level", "1", "--preview").stdout
        )
        self.assertEqual(first_preview, second_preview)

        generated = first_preview["sheet"]
        self.assertEqual(generated["kind"], "character")
        self.assertEqual(generated["subtype"], "human")
        self.assertEqual(generated["data"]["level"], 1)
        self.assertEqual(len(generated["data"]["classes"]), 1)
        self.assertEqual(
            set(generated["data"]["stats"]),
            {"str", "dex", "con", "int", "wis", "cha"},
        )
        self.assertTrue(generated["data"]["skills"])
        self.assertEqual(generated["data"]["generation"]["seed"], 4242)

        created = json.loads(
            self.run_cli("random", "--seed", "4242", "--level", "1").stdout
        )
        stored = json.loads(self.run_cli("show", created["id"]).stdout)
        self.assertEqual(stored["data"], generated["data"])
        validation = json.loads(self.run_cli("validate", created["id"]).stdout)
        self.assertTrue(validation["valid"])

    def test_random_level_five_includes_subclass_asi_and_spell_choices(self):
        preview = json.loads(
            self.run_cli("random", "--seed", "0", "--level", "5", "--preview").stdout
        )["sheet"]
        data = preview["data"]
        self.assertEqual(data["level"], 5)
        self.assertEqual(data["classes"][0]["levels"], 5)
        self.assertTrue(data["classes"][0]["subclass"])
        self.assertGreaterEqual(len(data["classes"][0]["asi_choices"]), 1)
        self.assertTrue(data.get("spells"))

    def test_random_asi_never_pushes_a_stat_above_twenty(self):
        sheet = json.loads(
            self.run_cli("random", "--seed", "5", "--level", "20", "--preview").stdout
        )["sheet"]
        data = sheet["data"]
        dnd_path = Path(__file__).resolve().parents[1] / "web" / "data" / "dnd5e.json"
        dnd = json.loads(dnd_path.read_text(encoding="utf-8"))
        race = next(entry for entry in dnd["races"] if entry["name"] == data["race"])
        feats = {entry["name"]: entry for entry in dnd["feats"]}

        final_scores = dict(data["stats"])
        if race.get("variant_human"):
            for ability in data.get("variant_bonuses", []):
                final_scores[ability] += 1
            feat = feats.get(data.get("variant_feat", ""), {})
            if data.get("variant_feat_stat"):
                final_scores[data["variant_feat_stat"]] += feat.get("stat_bonus_value", 0)
        elif race.get("half_elf_special"):
            final_scores["cha"] += 2
            for ability in data.get("variant_bonuses", []):
                final_scores[ability] += 1
        else:
            for ability, bonus in race.get("stat_bonuses", {}).items():
                final_scores[ability] += bonus

        for class_entry in data["classes"]:
            for choice in class_entry.get("asi_choices", []):
                for ability, bonus in choice.get("plus", {}).items():
                    final_scores[ability] += bonus

        self.assertLessEqual(max(final_scores.values()), 20, final_scores)

    def test_create_read_update_validate_export_import_delete(self):
        self.assertEqual(json.loads(self.run_cli("list").stdout), [])

        source = self.root / "hero.json"
        source.write_text(json.dumps({
            "kind": "character",
            "subtype": "human",
            "name": "Eowyn",
            "data": {"level": 1, "race": "Umano"},
        }), encoding="utf-8")

        created_id = json.loads(self.run_cli("create", source).stdout)["id"]
        sheet = json.loads(self.run_cli("show", created_id).stdout)
        self.assertEqual(sheet["name"], "Eowyn")
        self.assertEqual(sheet["data"]["race"], "Umano")

        patch = self.root / "patch.json"
        patch.write_text(json.dumps({
            "name": "Eowyn di Rohan",
            "data": {"level": 2, "race": "Umano"},
        }), encoding="utf-8")
        self.run_cli("update", created_id, patch)
        updated = json.loads(self.run_cli("show", created_id).stdout)
        self.assertEqual(updated["name"], "Eowyn di Rohan")
        self.assertEqual(updated["data"]["level"], 2)
        self.assertTrue(json.loads(self.run_cli("validate", created_id).stdout)["valid"])

        exported = self.root / "export.json"
        self.run_cli("export", created_id, exported)
        imported_id = json.loads(self.run_cli("import", exported).stdout)["id"]
        self.assertNotEqual(imported_id, created_id)

        self.run_cli("delete", created_id, succeeds=False)
        self.assertEqual(
            json.loads(self.run_cli("show", created_id).stdout)["name"],
            "Eowyn di Rohan",
        )
        self.run_cli("delete", created_id, "--yes")
        self.run_cli("delete", imported_id, "--yes")
        self.assertEqual(json.loads(self.run_cli("list").stdout), [])

    def test_play_sessions_persist_runtime_state_separately_and_carry_it_forward(self):
        source = self.root / "character.json"
        source.write_text(json.dumps({
            "kind": "character",
            "subtype": "human",
            "name": "Eowyn",
            "data": {"race": "Umano", "level": 3},
        }), encoding="utf-8")
        sheet_id = json.loads(self.run_cli("create", source).stdout)["id"]

        first = json.loads(self.run_cli(
            "session", "start", sheet_id, "La cripta",
        ).stdout)
        first_id = first["id"]
        self.assertEqual(first["state"]["hp_current"], 0)
        self.assertIsNone(first["ended_at"])

        invalid_patch = self.root / "invalid-session-patch.json"
        invalid_patch.write_text(json.dumps({
            "state": {
                "hp_current": 13,
                "hp_max": 12,
                "temp_hp": 0,
                "exhaustion": 0,
                "inspiration": False,
                "conditions": [],
                "notes": "",
            },
        }), encoding="utf-8")
        self.run_cli("session", "update", first_id, invalid_patch, succeeds=False)

        state = {
            "hp_current": 9,
            "hp_max": 12,
            "temp_hp": 3,
            "exhaustion": 1,
            "inspiration": True,
            "conditions": ["frightened"],
            "notes": "Ferita al braccio",
        }
        patch = self.root / "session-patch.json"
        patch.write_text(json.dumps({"state": state}), encoding="utf-8")
        self.run_cli("session", "update", first_id, patch)
        saved = json.loads(self.run_cli("session", "show", first_id).stdout)
        self.assertEqual(saved["state"], state)

        self.run_cli("session", "end", first_id)
        second = json.loads(self.run_cli(
            "session", "start", sheet_id, "La cripta — continuazione",
        ).stdout)
        self.assertEqual(second["state"], {**state, "roll_log": [], "combat": None})

        listed = json.loads(self.run_cli("session", "list", sheet_id).stdout)
        self.assertEqual(len(listed), 2)
        self.assertIsNone(listed[0]["ended_at"])
        self.assertIsNotNone(listed[1]["ended_at"])

        sheet = json.loads(self.run_cli("show", sheet_id).stdout)
        self.assertEqual(sheet["data"], {"race": "Umano", "level": 3})


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]], verbosity=2)
