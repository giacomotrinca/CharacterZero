"""Canonical weapon properties and weapons transcribed from the PHB tables."""

SOURCE = "d_d_5th_manuale_del_giocatore"

WEAPON_PROPERTIES = [
    {
        "id": "accurata",
        "name": "Accurata",
        "description": (
            "Per attacco e danni si può usare Forza oppure Destrezza, "
            "scegliendo la stessa caratteristica per entrambi i tiri."
        ),
        "source": SOURCE,
        "page": 146,
    },
    {
        "id": "due_mani",
        "name": "Due Mani",
        "description": "L'arma richiede entrambe le mani quando viene usata per attaccare.",
        "source": SOURCE,
        "page": 146,
    },
    {
        "id": "lancio",
        "name": "Da Lancio",
        "description": (
            "L'arma può essere lanciata per un attacco a distanza. "
            "Per un'arma da mischia si usa lo stesso modificatore di "
            "caratteristica previsto per l'attacco in mischia."
        ),
        "source": SOURCE,
        "page": 147,
    },
    {
        "id": "leggera",
        "name": "Leggera",
        "description": "Arma adatta alle regole del combattimento con due armi.",
        "source": SOURCE,
        "page": 147,
    },
    {
        "id": "munizioni",
        "name": "Munizioni",
        "description": (
            "Per gli attacchi a distanza serve una munizione compatibile. "
            "Caricare un'arma a una mano richiede una mano libera; a fine "
            "battaglia si può recuperare metà delle munizioni usate."
        ),
        "source": SOURCE,
        "page": 147,
    },
    {
        "id": "pesante",
        "name": "Pesante",
        "description": "Le creature Piccole hanno svantaggio ai tiri per colpire con quest'arma.",
        "source": SOURCE,
        "page": 147,
    },
    {
        "id": "portata",
        "name": "Portata",
        "description": (
            "Aumenta di 1,5 m la portata dell'arma per gli attacchi "
            "e per determinare la portata degli attacchi di opportunità."
        ),
        "source": SOURCE,
        "page": 147,
    },
    {
        "id": "ricarica",
        "name": "Ricarica",
        "description": (
            "Quando si usa un'azione, un'azione bonus o una reazione per "
            "fare fuoco, si può scagliare una sola munizione, a prescindere "
            "dal numero di attacchi normalmente disponibili."
        ),
        "source": SOURCE,
        "page": 147,
    },
    {
        "id": "speciale",
        "name": "Speciale",
        "description": "L'arma ha regole particolari riportate nella sua voce.",
        "source": SOURCE,
        "page": 147,
    },
    {
        "id": "versatile",
        "name": "Versatile",
        "description": (
            "L'arma può essere usata a una o due mani; tra parentesi è "
            "indicato il dado danno quando viene impugnata a due mani."
        ),
        "source": SOURCE,
        "page": 147,
    },
]

ARMOR_RULES = [
    {
        "id": "armatura_leggera",
        "name": "Armatura leggera",
        "description": "Aggiunge il modificatore completo di Destrezza alla CA.",
        "source": SOURCE,
        "page": 144,
    },
    {
        "id": "armatura_media",
        "name": "Armatura media",
        "description": "Aggiunge alla CA il modificatore di Destrezza, fino a un massimo di +2.",
        "source": SOURCE,
        "page": 144,
    },
    {
        "id": "armatura_pesante",
        "name": "Armatura pesante",
        "description": "Non aggiunge il modificatore di Destrezza alla CA.",
        "source": SOURCE,
        "page": 144,
    },
    {
        "id": "requisito_forza",
        "name": "Requisito di Forza",
        "description": "Se non soddisfatto, riduce di 3 m la velocità sul terreno.",
        "source": SOURCE,
        "page": 144,
    },
    {
        "id": "svantaggio_furtivita",
        "name": "Svantaggio alle prove di Furtività",
        "description": "Chi indossa l'armatura ha svantaggio alle prove di Destrezza (Furtività).",
        "source": SOURCE,
        "page": 144,
    },
    {
        "id": "scudo",
        "name": "Scudo",
        "description": "Uno scudo impugnato aumenta di 2 la CA; si beneficia di un solo scudo.",
        "source": SOURCE,
        "page": 144,
    },
]


ARMORS = [
    {
        "id": "imbottita",
        "name": "Imbottita",
        "category": "light",
        "ac_base": 11,
        "dexterity_bonus": "full",
        "stealth_disadvantage": True,
    },
    {
        "id": "cuoio",
        "name": "Cuoio",
        "category": "light",
        "ac_base": 11,
        "dexterity_bonus": "full",
        "stealth_disadvantage": False,
    },
    {
        "id": "cuoio_borchiato",
        "name": "Cuoio Borchiato",
        "category": "light",
        "ac_base": 12,
        "dexterity_bonus": "full",
        "stealth_disadvantage": False,
    },
    {
        "id": "pelle",
        "name": "Pelle",
        "category": "medium",
        "ac_base": 12,
        "dexterity_bonus": "max_2",
        "stealth_disadvantage": False,
    },
    {
        "id": "giaco_di_maglia",
        "name": "Giaco di Maglia",
        "category": "medium",
        "ac_base": 13,
        "dexterity_bonus": "max_2",
        "stealth_disadvantage": False,
    },
    {
        "id": "corazza_di_scaglie",
        "name": "Corazza di Scaglie",
        "category": "medium",
        "ac_base": 14,
        "dexterity_bonus": "max_2",
        "stealth_disadvantage": True,
    },
    {
        "id": "corazza_di_piastra",
        "name": "Corazza di Piastre",
        "category": "medium",
        "ac_base": 14,
        "dexterity_bonus": "max_2",
        "stealth_disadvantage": False,
    },
    {
        "id": "mezza_armatura",
        "name": "Mezza Armatura",
        "category": "medium",
        "ac_base": 15,
        "dexterity_bonus": "max_2",
        "stealth_disadvantage": True,
    },
    {
        "id": "corazza_ad_anelli",
        "name": "Corazza ad Anelli",
        "category": "heavy",
        "ac_base": 14,
        "dexterity_bonus": "none",
        "stealth_disadvantage": True,
    },
    {
        "id": "cotta_di_maglia",
        "name": "Cotta di Maglia",
        "category": "heavy",
        "ac_base": 16,
        "dexterity_bonus": "none",
        "strength_min": 13,
        "stealth_disadvantage": True,
    },
    {
        "id": "corazza_a_strisce",
        "name": "Corazza a Strisce",
        "category": "heavy",
        "ac_base": 17,
        "dexterity_bonus": "none",
        "strength_min": 15,
        "stealth_disadvantage": True,
    },
    {
        "id": "armatura_completa",
        "name": "Armatura Completa",
        "category": "heavy",
        "ac_base": 18,
        "dexterity_bonus": "none",
        "strength_min": 15,
        "stealth_disadvantage": True,
    },
    {
        "id": "scudo",
        "name": "Scudo",
        "category": "shield",
        "ac_bonus": 2,
        "stealth_disadvantage": False,
    },
]

for armor in ARMORS:
    armor["source"] = SOURCE
    armor["page"] = 144
    category_rule = {
        "light": "armatura_leggera",
        "medium": "armatura_media",
        "heavy": "armatura_pesante",
        "shield": "scudo",
    }[armor["category"]]
    armor["properties"] = [category_rule]
    if armor.get("stealth_disadvantage"):
        armor["properties"].append("svantaggio_furtivita")
    if armor.get("strength_min"):
        armor["properties"].append("requisito_forza")


def _weapon(
    weapon_id,
    name,
    category,
    properties=(),
    *,
    range_m=None,
    versatile_damage=None,
    special_rules=None,
    special_page=148,
):
    row = {
        "id": weapon_id,
        "name": name,
        "category": category,
        "properties": list(properties),
        "source": SOURCE,
        "page": 149,
    }
    if range_m is not None:
        row["range_m"] = {"normal": range_m[0], "long": range_m[1]}
    if versatile_damage is not None:
        row["versatile_damage"] = versatile_damage
    if special_rules is not None:
        row["special_rules"] = {
            "description": special_rules,
            "source": SOURCE,
            "page": special_page,
        }
    return row


WEAPONS = [
    # Armi semplici da mischia
    _weapon("ascia", "Ascia", "simple_melee", ("lancio", "leggera"), range_m=(6, 18)),
    _weapon("bastone_ferrato", "Bastone Ferrato", "simple_melee", ("versatile",), versatile_damage="1d8"),
    _weapon("falcetto", "Falcetto", "simple_melee", ("leggera",)),
    _weapon("giavellotto", "Giavellotto", "simple_melee", ("lancio",), range_m=(9, 36)),
    _weapon("lancia", "Lancia", "simple_melee", ("lancio", "versatile"), range_m=(6, 18), versatile_damage="1d8"),
    _weapon("martello_leggero", "Martello Leggero", "simple_melee", ("lancio", "leggera"), range_m=(6, 18)),
    _weapon("mazza", "Mazza", "simple_melee"),
    _weapon("pugnale", "Pugnale", "simple_melee", ("accurata", "lancio", "leggera"), range_m=(6, 18)),
    _weapon("randello", "Randello", "simple_melee", ("leggera",)),
    _weapon("randello_pesante", "Randello Pesante", "simple_melee", ("due_mani",)),
    # Armi semplici a distanza
    _weapon("arco_corto", "Arco Corto", "simple_ranged", ("due_mani", "munizioni"), range_m=(24, 96)),
    _weapon("balestra_leggera", "Balestra Leggera", "simple_ranged", ("due_mani", "munizioni", "ricarica"), range_m=(24, 96)),
    _weapon("dardo", "Dardo", "simple_ranged", ("accurata", "lancio"), range_m=(6, 18)),
    _weapon("fionda", "Fionda", "simple_ranged", ("munizioni",), range_m=(9, 36)),
    # Armi da guerra da mischia
    _weapon("alabarda", "Alabarda", "martial_melee", ("due_mani", "pesante", "portata")),
    _weapon("ascia_bipenne", "Ascia Bipenne", "martial_melee", ("due_mani", "pesante")),
    _weapon("ascia_da_battaglia", "Ascia da Battaglia", "martial_melee", ("versatile",), versatile_damage="1d10"),
    _weapon("frusta", "Frusta", "martial_melee", ("accurata", "portata")),
    _weapon(
        "lancia_da_cavaliere",
        "Lancia da Cavaliere",
        "martial_melee",
        ("portata", "speciale"),
        special_rules=(
            "Il portatore ha svantaggio agli attacchi contro bersagli entro 1,5 m. "
            "Se non è in sella, deve impugnarla a due mani."
        ),
    ),
    _weapon("maglio", "Maglio", "martial_melee", ("due_mani", "pesante")),
    _weapon("martello_da_guerra", "Martello da Guerra", "martial_melee", ("versatile",), versatile_damage="1d10"),
    _weapon("mazzafrusto", "Mazzafrusto", "martial_melee"),
    _weapon("morning_star", "Morning Star", "martial_melee"),
    _weapon("picca", "Picca", "martial_melee", ("due_mani", "pesante", "portata")),
    _weapon("piccone_da_guerra", "Piccone da Guerra", "martial_melee"),
    _weapon("scimitarra", "Scimitarra", "martial_melee", ("accurata", "leggera")),
    _weapon("spada_corta", "Spada Corta", "martial_melee", ("accurata", "leggera")),
    _weapon("spada_lunga", "Spada Lunga", "martial_melee", ("versatile",), versatile_damage="1d10"),
    _weapon("spadone", "Spadone", "martial_melee", ("due_mani", "pesante")),
    _weapon("stocco", "Stocco", "martial_melee", ("accurata",)),
    _weapon("tridente", "Tridente", "martial_melee", ("lancio", "versatile"), range_m=(6, 18), versatile_damage="1d8"),
    # Armi da guerra a distanza
    _weapon("arco_lungo", "Arco Lungo", "martial_ranged", ("due_mani", "munizioni", "pesante"), range_m=(45, 180)),
    _weapon("balestra_a_mano", "Balestra a Mano", "martial_ranged", ("leggera", "munizioni", "ricarica"), range_m=(9, 36)),
    _weapon("balestra_pesante", "Balestra Pesante", "martial_ranged", ("due_mani", "munizioni", "pesante", "ricarica"), range_m=(30, 120)),
    _weapon("cerbottana", "Cerbottana", "martial_ranged", ("munizioni", "ricarica"), range_m=(7.5, 30)),
    _weapon(
        "rete",
        "Rete",
        "martial_ranged",
        ("lancio", "speciale"),
        range_m=(1.5, 4.5),
        special_rules=(
            "Una creatura Grande o più piccola colpita è trattenuta. "
            "Può liberarsi con un'azione e una prova di Forza CD 10, "
            "oppure subendo 5 danni taglienti (CA 10) alla rete. "
            "Un attacco con la rete consente un solo attacco."
        ),
    ),
]

# Dado e tipo danno dalla tabella "Armi" del Manuale del Giocatore, pag. 149.
WEAPON_DAMAGE = {
    "ascia": ("1d6", "taglienti"),
    "bastone_ferrato": ("1d6", "contundenti"),
    "falcetto": ("1d4", "taglienti"),
    "giavellotto": ("1d6", "perforanti"),
    "lancia": ("1d6", "perforanti"),
    "martello_leggero": ("1d4", "contundenti"),
    "mazza": ("1d6", "contundenti"),
    "pugnale": ("1d4", "perforanti"),
    "randello": ("1d4", "contundenti"),
    "randello_pesante": ("1d8", "contundenti"),
    "arco_corto": ("1d6", "perforanti"),
    "balestra_leggera": ("1d8", "perforanti"),
    "dardo": ("1d4", "perforanti"),
    "fionda": ("1d4", "contundenti"),
    "alabarda": ("1d10", "taglienti"),
    "ascia_bipenne": ("1d12", "taglienti"),
    "ascia_da_battaglia": ("1d8", "taglienti"),
    "frusta": ("1d4", "taglienti"),
    "lancia_da_cavaliere": ("1d12", "perforanti"),
    "maglio": ("2d6", "contundenti"),
    "martello_da_guerra": ("1d8", "contundenti"),
    "mazzafrusto": ("1d8", "contundenti"),
    "morning_star": ("1d8", "perforanti"),
    "picca": ("1d10", "perforanti"),
    "piccone_da_guerra": ("1d8", "perforanti"),
    "scimitarra": ("1d6", "taglienti"),
    "spada_corta": ("1d6", "perforanti"),
    "spada_lunga": ("1d8", "taglienti"),
    "spadone": ("2d6", "taglienti"),
    "stocco": ("1d8", "perforanti"),
    "tridente": ("1d6", "perforanti"),
    "arco_lungo": ("1d8", "perforanti"),
    "balestra_a_mano": ("1d6", "perforanti"),
    "balestra_pesante": ("1d10", "perforanti"),
    "cerbottana": ("1", "perforanti"),
    "rete": (None, None),
}

for weapon in WEAPONS:
    weapon["damage_dice"], weapon["damage_type"] = WEAPON_DAMAGE[weapon["id"]]
