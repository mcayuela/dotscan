import pytest

from lines import Cell, cells_to_lines, group_hypotheses, mask_from_class_name


def cell(mask, x, y, w=20, h=40, conf=0.9):
    return Cell(mask, x, y, x + w, y + h, conf)


def test_nom_de_classe_a_mascara_unicode():
    assert chr(0x2800 + mask_from_class_name("100000")) == "⠁"
    assert chr(0x2800 + mask_from_class_name("110000")) == "⠃"
    assert chr(0x2800 + mask_from_class_name("010000")) == "⠂"
    assert chr(0x2800 + mask_from_class_name("000001")) == "⠠"
    assert chr(0x2800 + mask_from_class_name("001111")) == "⠼"
    assert chr(0x2800 + mask_from_class_name("111111")) == "⠿"
    with pytest.raises(ValueError):
        mask_from_class_name("1020")


def test_linies_ordre_i_percentatges():
    # dues línies de 3 cel·les amb pas de 30 px; el bloc és a (10,20)-(100,200) d'una imatge 200x400
    cells = [cell(1, 10 + 30 * i, 20) for i in range(3)] + [cell(2, 10 + 30 * i, 160) for i in range(3)]
    res = cells_to_lines(list(reversed(cells)), 200, 400)
    assert [r["brailleUnicode"] for r in res] == ["⠁⠁⠁", "⠂⠂⠂"]
    assert [r["lineIndex"] for r in res] == [0, 1]
    assert res[0]["boundingBoxPercent"] == {"top": 5.0, "left": 5.0, "width": 40.0, "height": 10.0}


def test_espais_entre_paraules():
    # pas 30; la 3a cel·la comença 2 passos després (un espai buit entre mig)
    xs = [0, 30, 90, 120]
    res = cells_to_lines([cell(1, x, 0) for x in xs], 400, 100)
    assert res[0]["brailleUnicode"] == "⠁⠁⠀⠁⠁"


def test_caixes_ajustades_als_punts_son_una_sola_linia():
    # cel·la completa (40 px d'alt) i cels amb un sol punt a dalt, al mig o a baix
    cells = [
        cell(7, 0, 100),
        cell(1, 30, 100, h=10),
        cell(2, 60, 115, h=10),
        cell(4, 90, 130, h=10),  # punt 3: només a baix
        cell(7, 120, 100),
    ]
    res = cells_to_lines(cells, 400, 300)
    assert len(res) == 1
    assert res[0]["brailleUnicode"] == "⠇⠁⠂⠄⠇"


def test_duplicats_i_buit():
    a = Cell(1, 0, 0, 20, 40, 0.9)
    b = Cell(5, 1, 1, 21, 41, 0.5)  # mateixa cel·la amb una altra classe
    res = cells_to_lines([a, b], 100, 100)
    assert res[0]["brailleUnicode"] == "⠁"
    assert cells_to_lines([], 100, 100) == []


def test_mida_invalida():
    with pytest.raises(ValueError):
        cells_to_lines([cell(1, 0, 0)], 0, 10)


def test_alternatives_per_cella():
    a = Cell(0b010010, 0, 0, 20, 40, 0.9)   # ⠊ (punts 2,4)
    b = Cell(0b010001, 1, 1, 21, 41, 0.4)   # ⠑ (punts 1,5): imatge especular
    c = Cell(0b000001, 100, 0, 120, 40, 0.1)  # feble i lluny: es descarta
    g = group_hypotheses([c, b, a], min_conf=0.15)
    assert len(g) == 1 and g[0].mask == a.mask
    assert g[0].alts == ((b.mask, 0.4),)
    res = cells_to_lines(g, 200, 100)
    assert res[0]["cells"][0]["alts"] == [[b.mask, 0.4]]
