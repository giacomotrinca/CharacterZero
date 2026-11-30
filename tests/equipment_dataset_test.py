import json
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "web/data/equipment.json").read_text(encoding="utf-8"))


class EquipmentDatasetTest(unittest.TestCase):
    def test_weapon_catalog_matches_the_source_table(self):
        weapons = DATA["weapons"]
        self.assertEqual(len(weapons), 36)
        self.assertEqual(len({weapon["id"] for weapon in weapons}), len(weapons))
        self.assertEqual(
            {category: sum(w["category"] == category for w in weapons)
             for category in ("simple_melee", "simple_ranged", "martial_melee", "martial_ranged")},
            {
                "simple_melee": 10,
                "simple_ranged": 4,
                "martial_melee": 17,
                "martial_ranged": 5,
            },
        )

    def test_weapon_properties_are_defined_and_cited(self):
        property_ids = {prop["id"] for prop in DATA["weapon_properties"]}
        self.assertEqual(len(property_ids), 10)
        for record in [
            *DATA["weapon_properties"],
            *DATA["weapons"],
            *DATA["armor_rules"],
            *DATA["armors"],
        ]:
            self.assertEqual(record["source"], "d_d_5th_manuale_del_giocatore")
            self.assertIsInstance(record["page"], int)
            self.assertGreater(record["page"], 0)
        for weapon in DATA["weapons"]:
            self.assertTrue(set(weapon["properties"]) <= property_ids)
            if weapon["id"] == "rete":
                self.assertIsNone(weapon["damage_dice"])
                self.assertIsNone(weapon["damage_type"])
            else:
                self.assertTrue(weapon["damage_dice"])
                self.assertIn(
                    weapon["damage_type"],
                    {"taglienti", "contundenti", "perforanti"},
                )

    def test_special_weapon_rules_and_parameterized_properties_are_preserved(self):
        weapons = {weapon["id"]: weapon for weapon in DATA["weapons"]}

        dagger = weapons["pugnale"]
        self.assertEqual(set(dagger["properties"]), {"accurata", "lancio", "leggera"})
        self.assertEqual(dagger["range_m"], {"normal": 6, "long": 18})

        net = weapons["rete"]
        self.assertIn("speciale", net["properties"])
        self.assertIn("trattenuta", net["special_rules"]["description"])

        lance = weapons["lancia_da_cavaliere"]
        self.assertIn("speciale", lance["properties"])
        self.assertIn("1,5 m", lance["special_rules"]["description"])

    def test_weapon_damage_dice_and_types_are_catalogued(self):
        weapons = {weapon["id"]: weapon for weapon in DATA["weapons"]}

        self.assertEqual(weapons["pugnale"]["damage_dice"], "1d4")
        self.assertEqual(weapons["pugnale"]["damage_type"], "perforanti")
        self.assertEqual(weapons["spadone"]["damage_dice"], "2d6")
        self.assertEqual(weapons["spadone"]["damage_type"], "taglienti")
        self.assertEqual(weapons["cerbottana"]["damage_dice"], "1")
        self.assertIsNone(weapons["rete"]["damage_dice"])
        self.assertIsNone(weapons["rete"]["damage_type"])

    def test_armor_catalog_preserves_class_and_armor_properties(self):
        armors = {armor["id"]: armor for armor in DATA["armors"]}
        self.assertEqual(len(armors), 13)
        self.assertEqual(len({armor["id"] for armor in DATA["armors"]}), 13)
        self.assertEqual(
            sum(armor["category"] == "light" for armor in armors.values()),
            3,
        )
        self.assertEqual(
            sum(armor["category"] == "medium" for armor in armors.values()),
            5,
        )
        self.assertEqual(
            sum(armor["category"] == "heavy" for armor in armors.values()),
            4,
        )

        padded = armors["imbottita"]
        self.assertEqual(padded["dexterity_bonus"], "full")
        self.assertTrue(padded["stealth_disadvantage"])

        chain_mail = armors["cotta_di_maglia"]
        self.assertEqual(chain_mail["strength_min"], 13)
        self.assertEqual(chain_mail["dexterity_bonus"], "none")

        shield = armors["scudo"]
        self.assertEqual(shield["ac_bonus"], 2)
        rule_ids = {rule["id"] for rule in DATA["armor_rules"]}
        for armor in DATA["armors"]:
            self.assertTrue(set(armor["properties"]) <= rule_ids)


if __name__ == "__main__":
    unittest.main()
