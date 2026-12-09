from types import SimpleNamespace as NS

from lines import build_lines


def ch(label, box, spaces=0):
    return NS(label=label, refined_box=box, spaces_before=spaces)


def test_converteix_etiquetes_a_unicode_i_caixes_a_percentatge():
    # label 1 = punt 1 (⠁), label 3 = punts 1,2 (⠃), label 63 = ⠿
    ln = NS(chars=[ch(1, [10, 20, 30, 60]), ch(3, [40, 20, 60, 60]), ch(63, [100, 22, 120, 62], spaces=1)])
    res = build_lines([ln], 200, 100)
    assert res == [
        {
            "lineIndex": 0,
            "brailleUnicode": "⠁⠃⠀⠿",
            "boundingBoxPercent": {"top": 20.0, "left": 5.0, "width": 55.0, "height": 42.0},
        }
    ]


def test_ordena_de_dalt_a_baix_i_ignora_linies_buides():
    a = NS(chars=[ch(1, [0, 80, 10, 90])])
    b = NS(chars=[ch(2, [0, 10, 10, 20])])
    res = build_lines([a, NS(chars=[]), b], 100, 100)
    assert [r["brailleUnicode"] for r in res] == ["⠂", "⠁"]
    assert [r["lineIndex"] for r in res] == [0, 1]


def test_limita_a_0_100():
    res = build_lines([NS(chars=[ch(1, [-5, -5, 120, 130])])], 100, 100)
    bb = res[0]["boundingBoxPercent"]
    assert bb == {"top": 0.0, "left": 0.0, "width": 100.0, "height": 100.0}


def test_etiqueta_invalida():
    import pytest

    with pytest.raises(ValueError):
        build_lines([NS(chars=[ch(64, [0, 0, 1, 1])])], 10, 10)
